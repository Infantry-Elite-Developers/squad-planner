import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Db, User } from "./db.ts";
import { isStaff } from "./report.ts";

const API = "https://discord.com/api/v10";
const WEEK = 7 * 24 * 3600;
const ROLE_TTL = 60 * 1000;
const ROLE_MAX = 10 * 60 * 1000;
type RoleCheck = User | null | "unavailable";
const roleChecks = new Map<string, Promise<RoleCheck>>();

type DiscordUser = {
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
};

type Member = {
  nick: string | null;
  avatar?: string | null;
  roles: string[];
  user: DiscordUser;
};

export type Face = { name: string | null; avatar: string | null };
export type Seen = Map<string, { at: number; v: Face }>;

const CDN = "https://cdn.discordapp.com";
const FACE_TTL = 10 * 60 * 1000;
const ext = (hash: string) => (hash.startsWith("a_") ? "gif" : "png");
const shown = (m: Member) => m.nick ?? m.user.global_name ?? m.user.username;

const env = process.env;
const list = (v?: string) =>
  (v ?? "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
const inClan = (roles: string[]) => {
  const need = list(env.DISCORD_ROLE);
  return need.some((r) => roles.includes(r));
};
const site = () => env.PUBLIC_URL ?? "http://localhost:5173";
const back = () => `${site()}/api/auth/callback`;
const cookie = (path: string, maxAge: number) => ({
  path,
  maxAge,
  httpOnly: true,
  sameSite: "lax" as const,
  secure: site().startsWith("https:"),
});

export function auth(app: FastifyInstance, db: Db) {
  const configured = () => env.DISCORD_ID && env.DISCORD_SECRET && env.DISCORD_GUILD?.trim();
  const names = list(env.DISCORD_ADMINS).filter((a) => !/^\d+$/.test(a));
  if (names.length)
    app.log.warn(
      { names },
      "DISCORD_ADMINS takes only Discord user IDs, these entries are ignored",
    );
  app.get("/api/auth/login", async (_req, reply) => {
    if (!configured())
      return reply.code(503).send({ error: "login is not configured" });
    const state = randomBytes(16).toString("base64url");
    reply.setCookie("state", state, cookie("/api/auth", 600));
    const q = new URLSearchParams({
      client_id: env.DISCORD_ID!,
      redirect_uri: back(),
      response_type: "code",
      scope: "identify guilds.members.read",
      prompt: "none",
      state,
    });
    return reply.redirect(`https://discord.com/oauth2/authorize?${q}`);
  });

  app.get<{ Querystring: { code?: string; state?: string } }>(
    "/api/auth/callback",
    async (req, reply) => {
      if (!configured())
        return reply.code(503).send({ error: "login is not configured" });
      const { code, state } = req.query;
      reply.clearCookie("state", { path: "/api/auth" });
      if (!code || !state || state !== req.cookies.state)
        return reply.redirect("/?login=failed");
      const tok = await fetch(`${API}/oauth2/token`, {
        method: "POST",
        body: new URLSearchParams({
          client_id: env.DISCORD_ID ?? "",
          client_secret: env.DISCORD_SECRET ?? "",
          grant_type: "authorization_code",
          code,
          redirect_uri: back(),
        }),
      });
      if (!tok.ok) return reply.redirect("/?login=failed");
      const { access_token } = (await tok.json()) as { access_token: string };
      const headers = { authorization: `Bearer ${access_token}` };
      const meRes = await fetch(`${API}/users/@me`, { headers });
      if (!meRes.ok) return reply.redirect("/?login=failed");
      const u = (await meRes.json()) as DiscordUser;

      let nick: string | null = null;
      let admin = list(env.DISCORD_ADMINS).includes(u.id);
      let clan = admin;
      let inGuild = admin;
      if (env.DISCORD_GUILD) {
        const res = await fetch(
          `${API}/users/@me/guilds/${env.DISCORD_GUILD}/member`,
          { headers },
        );
        if (res.ok) {
          inGuild = true;
          const m = (await res.json()) as Member;
          nick = m.nick;
          const roles = m.roles.map((r) => r.toLowerCase());
          if (list(env.DISCORD_ADMIN).some((r) => roles.includes(r)))
            admin = true;
          if (admin || inClan(roles)) clan = true;
        }
        if (!inGuild) {
          req.log.info(
            { src: "srv", ev: "login-denied", user: u.id },
            "login denied, not in guild",
          );
          return reply.redirect("/?login=denied");
        }
      }

      const sid = db.login(
        {
          id: u.id,
          name: nick ?? u.global_name ?? u.username,
          avatar: u.avatar,
        },
        admin,
        clan,
        Date.now() + WEEK * 1000,
        access_token,
      );
      req.log.info({ src: "srv", ev: "login", user: u.id, admin }, "login");
      reply.setCookie("sid", sid, cookie("/", WEEK));
      return reply.redirect("/");
    },
  );

  app.get(
    "/api/me",
    async (req, reply) =>
      req.user ? { ...req.user, staff: isStaff(req.user) } : reply.code(401).send({ error: "login required" }),
  );

  app.post("/api/auth/logout", async (req, reply) => {
    if (req.cookies.sid) db.logout(req.cookies.sid);
    reply.clearCookie("sid", { path: "/" });
    return reply.code(204).send();
  });
}

export async function refreshSession(
  db: Db,
  sid: string,
  user: User,
): Promise<RoleCheck> {
  const meta = db.sessionMeta(sid);
  const now = Date.now();
  if (!meta?.token) return null;
  if (now - meta.checked < ROLE_TTL) return user;
  if (!env.DISCORD_GUILD?.trim()) return "unavailable";
  let check = roleChecks.get(sid);
  if (!check) {
    check = checkRoles(db, sid, user, meta.token)
      .catch((): RoleCheck => "unavailable")
      .finally(() => roleChecks.delete(sid));
    roleChecks.set(sid, check);
  }
  return now - meta.checked < ROLE_MAX ? user : check;
}

async function checkRoles(db: Db, sid: string, user: User, token: string): Promise<RoleCheck> {
  let admin = list(env.DISCORD_ADMINS).includes(user.id);
  let clan = admin;
  let inGuild = admin;
  if (env.DISCORD_GUILD) {
    try {
      const res = await fetch(
        `${API}/users/@me/guilds/${env.DISCORD_GUILD}/member`,
        {
          headers: { authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (res.status === 401) {
        db.logout(sid);
        return null;
      }
      if (res.ok) {
        inGuild = true;
        const m = (await res.json()) as Member;
        user = { ...user, name: shown(m), avatar: m.user.avatar };
        db.saveUser(user);
        const roles = m.roles.map((r) => r.toLowerCase());
        if (list(env.DISCORD_ADMIN).some((r) => roles.includes(r)))
          admin = true;
        if (admin || inClan(roles)) clan = true;
      } else if (res.status !== 404) {
        return "unavailable";
      }
    } catch {
      return "unavailable";
    }
  }
  if (env.DISCORD_GUILD && !inGuild) {
    db.logout(sid);
    return null;
  }
  db.setRoles(sid, admin, clan, Date.now());
  return { ...user, admin, clan };
}

async function discordFace(id: string): Promise<Face | null> {
  const headers = { authorization: `Bot ${env.DISCORD_BOT}` };
  if (env.DISCORD_GUILD) {
    const r = await fetch(`${API}/guilds/${env.DISCORD_GUILD}/members/${id}`, {
      headers,
    });
    if (r.ok) {
      const m = (await r.json()) as Member;
      const pic = m.avatar
        ? `${CDN}/guilds/${env.DISCORD_GUILD}/users/${id}/avatars/${m.avatar}.${ext(m.avatar)}`
        : m.user.avatar &&
          `${CDN}/avatars/${id}/${m.user.avatar}.${ext(m.user.avatar)}`;
      return { name: shown(m), avatar: pic || null };
    }
  }
  const r = await fetch(`${API}/users/${id}`, { headers });
  if (!r.ok) return null;
  const u = (await r.json()) as DiscordUser;
  return {
    name: u.global_name ?? u.username,
    avatar: u.avatar
      ? `${CDN}/avatars/${id}/${u.avatar}.${ext(u.avatar)}`
      : null,
  };
}

export async function faces(db: Db, ids: string[], seen: Seen) {
  const out: Record<string, Face> = {};
  for (const id of ids) {
    const u = db.person(id);
    out[id] = {
      name: u?.name ?? null,
      avatar: u?.avatar
        ? `${CDN}/avatars/${id}/${u.avatar}.${ext(u.avatar)}`
        : null,
    };
    if (!env.DISCORD_BOT) continue;
    const c = seen.get(id);
    if (c && Date.now() - c.at < FACE_TTL) {
      out[id] = c.v;
      continue;
    }
    out[id] = (await discordFace(id).catch(() => null)) ?? out[id];
    seen.set(id, { at: Date.now(), v: out[id] });
  }
  return out;
}
