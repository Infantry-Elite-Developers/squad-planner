import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Db, User } from "./db.ts";
import { isStaff } from "./report.ts";
import { isTranslator } from "./uk.ts";

const API = "https://discord.com/api/v10";
const WEEK = 7 * 24 * 3600;
const STATE_TTL = 600;
const CODE_TRIES = 5;
const PENDING_MAX = 1000;
const ROLE_TTL = 60 * 1000;
const ROLE_MAX = 10 * 60 * 1000;
type RoleCheck = User | null | "unavailable";
const SLOW_MAX = 10 * 60 * 1000;
const slowUntil = new WeakMap<Db, number>();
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
export type Seen = Map<string, { at: number; v: Promise<Face> }>;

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
const WATCH = "1501203782116315197,1482479278909161523";
const canWatch = (roles: string[]) =>
  list(env.DISCORD_WATCH || WATCH).some((r) => roles.includes(r));
const site = () => env.PUBLIC_URL ?? "http://localhost:5173";
const back = () => `${site()}/api/auth/callback`;
const cookie = (path: string, maxAge: number) => ({
  path,
  maxAge,
  httpOnly: true,
  sameSite: "lax" as const,
  secure: site().startsWith("https:"),
});

type Who = {
  user: Omit<User, "admin" | "clan" | "watch">;
  admin: boolean;
  clan: boolean;
  watch: boolean;
  token: string;
};
type Pending = { until: number; tries: number; code?: string; who?: Who };

const authorizeQuery = (state: string, prompt: string) =>
  new URLSearchParams({
    client_id: env.DISCORD_ID!,
    redirect_uri: back(),
    response_type: "code",
    scope: "identify guilds.members.read",
    prompt,
    state,
  });

async function identify(code: string): Promise<Who | null> {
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
  if (!tok.ok) return null;
  const { access_token } = (await tok.json()) as { access_token: string };
  const headers = { authorization: `Bearer ${access_token}` };
  const meRes = await fetch(`${API}/users/@me`, { headers });
  if (!meRes.ok) return null;
  const u = (await meRes.json()) as DiscordUser;

  let nick: string | null = null;
  let admin = list(env.DISCORD_ADMINS).includes(u.id);
  let clan = false;
  let watch = false;
  const res = await fetch(`${API}/users/@me/guilds/${env.DISCORD_GUILD}/member`, { headers });
  if (res.ok) {
    const m = (await res.json()) as Member;
    nick = m.nick;
    const roles = m.roles.map((r) => r.toLowerCase());
    if (list(env.DISCORD_ADMIN).some((r) => roles.includes(r))) admin = true;
    clan = inClan(roles);
    watch = canWatch(roles);
  } else if (res.status !== 404) {
    return null;
  }
  return {
    user: { id: u.id, name: nick ?? u.global_name ?? u.username, avatar: u.avatar },
    admin,
    clan,
    watch,
    token: access_token,
  };
}

export function auth(app: FastifyInstance, db: Db) {
  const configured = () => env.DISCORD_ID && env.DISCORD_SECRET && env.DISCORD_GUILD?.trim();
  const pending = new Map<string, Pending>();
  const live = (state: string | undefined) => {
    const p = state ? pending.get(state) : undefined;
    if (p && p.until > Date.now()) return p;
    if (state) pending.delete(state);
    return undefined;
  };
  const signIn = (req: FastifyRequest, reply: FastifyReply, who: Who) => {
    const sid = db.login(
      who.user,
      who.admin,
      who.clan,
      Date.now() + WEEK * 1000,
      who.token,
      who.watch,
    );
    const { admin, clan } = who;
    req.log.info({ src: "srv", ev: "login", user: who.user.id, admin, clan }, "login");
    reply.setCookie("sid", sid, cookie("/", WEEK));
  };
  const names = list(env.DISCORD_ADMINS).filter((a) => !/^\d+$/.test(a));
  if (names.length)
    app.log.warn(
      { names },
      "DISCORD_ADMINS takes only Discord user IDs, these entries are ignored",
    );
  app.get("/api/auth/login", async (_req, reply) => {
    if (!configured()) return reply.code(503).send({ error: "login is not configured" });
    const state = randomBytes(16).toString("base64url");
    reply.setCookie("state", state, cookie("/api/auth", STATE_TTL));
    return reply.redirect(`https://discord.com/oauth2/authorize?${authorizeQuery(state, "none")}`);
  });

  app.post(
    "/api/auth/app",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (_req, reply) => {
      if (!configured()) return reply.code(503).send({ error: "login is not configured" });
      const now = Date.now();
      for (const [k, p] of pending) if (p.until <= now) pending.delete(k);
      while (pending.size >= PENDING_MAX) pending.delete(pending.keys().next().value!);
      const state = randomBytes(16).toString("base64url");
      pending.set(state, { until: now + STATE_TTL * 1000, tries: 0 });
      reply.setCookie("state", state, cookie("/api/auth", STATE_TTL));
      return { query: authorizeQuery(state, "consent").toString() };
    },
  );

  app.post<{ Body: { code: string } }>(
    "/api/auth/code",
    {
      config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object",
          required: ["code"],
          additionalProperties: false,
          properties: { code: { type: "string", maxLength: 16 } },
        },
      },
    },
    async (req, reply) => {
      const state = req.cookies.state;
      const p = live(state);
      if (!p) return reply.code(410).send({ error: "login expired" });
      const { code, who } = p;
      const typed = Buffer.from(req.body.code.replace(/\D/g, ""));
      if (
        !code ||
        !who ||
        typed.length !== code.length ||
        !timingSafeEqual(typed, Buffer.from(code))
      ) {
        if (++p.tries >= CODE_TRIES) pending.delete(state!);
        return reply.code(400).send({ error: "wrong code" });
      }
      pending.delete(state!);
      reply.clearCookie("state", { path: "/api/auth" });
      signIn(req, reply, who);
      return reply.code(204).send();
    },
  );

  app.get<{ Querystring: { code?: string; state?: string } }>(
    "/api/auth/callback",
    async (req, reply) => {
      if (!configured()) return reply.code(503).send({ error: "login is not configured" });
      const { code, state } = req.query;
      const same = !!state && state === req.cookies.state;
      const handoff = same ? undefined : live(state);
      if (same) reply.clearCookie("state", { path: "/api/auth" });
      if (!code || !state || (!same && (!handoff || handoff.code)))
        return reply.redirect("/?login=failed");
      const who = await identify(code);
      if (!who) return reply.redirect("/?login=failed");
      if (handoff) {
        handoff.code = String(randomInt(0, 1_000_000)).padStart(6, "0");
        handoff.who = who;
        req.log.info({ src: "srv", ev: "login-code", user: who.user.id }, "login code");
        return reply.redirect(`/?login=code&code=${handoff.code}`);
      }
      pending.delete(state);
      signIn(req, reply, who);
      return reply.redirect("/");
    },
  );

  app.get("/api/me", async (req, reply) =>
    req.user
      ? { ...req.user, staff: isStaff(req.user), translator: isTranslator(req.user) }
      : reply.code(401).send({ error: "login required" }),
  );

  app.post("/api/auth/logout", async (req, reply) => {
    if (req.cookies.sid) db.logout(req.cookies.sid);
    reply.clearCookie("sid", { path: "/" });
    return reply.code(204).send();
  });
}

export async function refreshSession(db: Db, sid: string, user: User): Promise<RoleCheck> {
  const meta = db.sessionMeta(sid);
  const now = Date.now();
  if (!meta?.token) return null;
  if (now - meta.checked < ROLE_TTL) return user;
  if (!env.DISCORD_GUILD?.trim()) return "unavailable";
  if (now < (slowUntil.get(db) ?? 0)) return now - meta.checked < ROLE_MAX ? user : "unavailable";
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
  let clan = false;
  let watch = false;
  try {
    const res = await fetch(`${API}/users/@me/guilds/${env.DISCORD_GUILD}/member`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 401) {
      db.logout(sid);
      return null;
    }
    if (res.ok) {
      const m = (await res.json()) as Member;
      user = { ...user, name: shown(m), avatar: m.user.avatar };
      db.saveUser(user);
      const roles = m.roles.map((r) => r.toLowerCase());
      if (list(env.DISCORD_ADMIN).some((r) => roles.includes(r))) admin = true;
      clan = inClan(roles);
      watch = canWatch(roles);
    } else if (res.status !== 404) {
      const wait = Number(res.headers.get("retry-after")) * 1000;
      if (res.status === 429 && wait > 0) slowUntil.set(db, Date.now() + Math.min(SLOW_MAX, wait));
      return "unavailable";
    }
  } catch {
    return "unavailable";
  }
  db.setRoles(sid, user.id, admin, clan, watch, Date.now());
  return { ...user, admin, clan, watch };
}

export function clanRoster(db: Db) {
  let cached: { key: string; until: number; members: Set<string> } | undefined;
  let pending: { key: string; request: Promise<Set<string> | undefined> } | undefined;
  return async () => {
    const guild = env.DISCORD_GUILD?.trim();
    const bot = env.DISCORD_BOT;
    const roles = list(env.DISCORD_ROLE);
    if (!guild || !bot || !roles.length) return db.orgs.members("clan");

    const key = [guild, ...roles].join(",");
    if (cached?.key !== key || cached.until <= Date.now()) {
      if (pending?.key !== key) {
        const request = discordClanIds(guild, bot, roles)
          .then((members) => {
            cached = { key, until: Date.now() + ROLE_TTL, members };
            return members;
          })
          .catch(() => undefined)
          .finally(() => {
            if (pending?.request === request) pending = undefined;
          });
        pending = { key, request };
      }
      const members = await pending.request;
      if (!members) return db.orgs.members("clan");
      return db.users().filter(({ id }) => members.has(id));
    }
    const { members } = cached;
    return db.users().filter(({ id }) => members.has(id));
  };
}

async function discordClanIds(guild: string, token: string, roles: string[]) {
  const members = new Set<string>();
  const signal = AbortSignal.timeout(8000);
  let after = "0";
  for (;;) {
    const res = await fetch(API + "/guilds/" + guild + "/members?limit=1000&after=" + after, {
      headers: { authorization: "Bot " + token },
      signal,
    });
    if (!res.ok) throw new Error("Cannot list Discord members");
    const page = (await res.json()) as Member[];
    for (const member of page)
      if (roles.some((role) => member.roles.includes(role))) members.add(member.user.id);
    if (page.length < 1000) return members;
    const last = page.at(-1)!.user.id;
    if (BigInt(last) <= BigInt(after)) throw new Error("Discord member pagination stalled");
    after = last;
  }
}

async function discordFace(id: string): Promise<Face | null> {
  const headers = { authorization: `Bot ${env.DISCORD_BOT}` };
  if (env.DISCORD_GUILD) {
    const r = await fetch(`${API}/guilds/${env.DISCORD_GUILD}/members/${id}`, {
      headers,
      signal: AbortSignal.timeout(5000),
    });
    if (r.ok) {
      const m = (await r.json()) as Member;
      const pic = m.avatar
        ? `${CDN}/guilds/${env.DISCORD_GUILD}/users/${id}/avatars/${m.avatar}.${ext(m.avatar)}`
        : m.user.avatar && `${CDN}/avatars/${id}/${m.user.avatar}.${ext(m.user.avatar)}`;
      return { name: shown(m), avatar: pic || null };
    }
  }
  const r = await fetch(`${API}/users/${id}`, { headers, signal: AbortSignal.timeout(5000) });
  if (!r.ok) return null;
  const u = (await r.json()) as DiscordUser;
  return {
    name: u.global_name ?? u.username,
    avatar: u.avatar ? `${CDN}/avatars/${id}/${u.avatar}.${ext(u.avatar)}` : null,
  };
}

export async function faces(db: Db, ids: string[], seen: Seen) {
  const out: Record<string, Face> = {};
  for (const id of ids) {
    const u = db.person(id);
    out[id] = {
      name: u?.name ?? null,
      avatar: u?.avatar ? `${CDN}/avatars/${id}/${u.avatar}.${ext(u.avatar)}` : null,
    };
    if (!env.DISCORD_BOT) continue;
    const c = seen.get(id);
    if (c && Date.now() - c.at < FACE_TTL) {
      out[id] = await c.v;
      continue;
    }
    const known = out[id];
    const v = discordFace(id)
      .catch(() => null)
      .then((face) => face ?? known);
    seen.set(id, { at: Date.now(), v });
    out[id] = await v;
  }
  return out;
}
