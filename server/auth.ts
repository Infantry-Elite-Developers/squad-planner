import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Db } from "./db.ts";

const API = "https://discord.com/api/v10";
const WEEK = 7 * 24 * 3600;

type DiscordUser = {
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
};

type Member = {
  nick: string | null;
  roles: string[];
  user: DiscordUser;
};

const env = process.env;
const list = (v?: string) =>
  (v ?? "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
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
  app.get("/api/auth/login", async (_req, reply) => {
    if (!env.DISCORD_ID || !env.DISCORD_SECRET)
      return reply.code(503).send({ error: "login is not configured" });
    const state = randomBytes(16).toString("base64url");
    reply.setCookie("state", state, cookie("/api/auth", 600));
    const q = new URLSearchParams({
      client_id: env.DISCORD_ID,
      redirect_uri: back(),
      response_type: "code",
      scope: env.DISCORD_GUILD ? "identify guilds.members.read" : "identify",
      prompt: "none",
      state,
    });
    return reply.redirect(`https://discord.com/oauth2/authorize?${q}`);
  });

  app.get<{ Querystring: { code?: string; state?: string } }>(
    "/api/auth/callback",
    async (req, reply) => {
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
      let admin = list(env.DISCORD_ADMINS).some(
        (a) => a === u.id || a === u.username.toLowerCase(),
      );
      let clan = admin;

      if (env.DISCORD_GUILD) {
        const res = await fetch(
          `${API}/users/@me/guilds/${env.DISCORD_GUILD}/member`,
          { headers },
        );
        if (res.ok) {
          const m = (await res.json()) as Member;
          nick = m.nick;
          const roles = m.roles.map((r) => r.toLowerCase());
          if (list(env.DISCORD_ADMIN).some((r) => roles.includes(r)))
            admin = true;
          if (admin || list(env.DISCORD_ROLE).some((r) => roles.includes(r)))
            clan = true;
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
      );
      reply.setCookie("sid", sid, cookie("/", WEEK));
      return reply.redirect("/");
    },
  );

  app.get(
    "/api/me",
    async (req, reply) =>
      req.user ?? reply.code(401).send({ error: "login required" }),
  );

  app.post("/api/auth/logout", async (req, reply) => {
    if (req.cookies.sid) db.logout(req.cookies.sid);
    reply.clearCookie("sid", { path: "/" });
    return reply.code(204).send();
  });
}
