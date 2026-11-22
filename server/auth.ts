import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Db } from "./db.ts";

const API = "https://discord.com/api/v10";
const MONTH = 30 * 24 * 3600;

type Member = {
  nick: string | null;
  roles: string[];
  user: { id: string; username: string; global_name: string | null; avatar: string | null };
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
    if (!env.DISCORD_ID || !env.DISCORD_SECRET || !env.DISCORD_GUILD)
      return reply.code(503).send({ error: "login is not configured" });
    const state = randomBytes(16).toString("base64url");
    reply.setCookie("state", state, cookie("/api/auth", 600));
    const q = new URLSearchParams({
      client_id: env.DISCORD_ID,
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
      const { code, state } = req.query;
      reply.clearCookie("state", { path: "/api/auth" });
      if (!code || !state || state !== req.cookies.state) return reply.redirect("/?login=failed");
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
      const res = await fetch(`${API}/users/@me/guilds/${env.DISCORD_GUILD}/member`, {
        headers: { authorization: `Bearer ${access_token}` },
      });
      if (!res.ok) return reply.redirect("/?login=denied");
      const m = (await res.json()) as Member;
      const admin =
        (!!env.DISCORD_ADMIN && m.roles.includes(env.DISCORD_ADMIN)) ||
        list(env.DISCORD_ADMINS).some((a) => a === m.user.id || a === m.user.username);
      const need = list(env.DISCORD_ROLE);
      if (need.length && !admin && !need.some((r) => m.roles.includes(r)))
        return reply.redirect("/?login=denied");
      const sid = db.login(
        {
          id: m.user.id,
          name: m.nick ?? m.user.global_name ?? m.user.username,
          avatar: m.user.avatar,
        },
        admin,
        Date.now() + MONTH * 1000,
      );
      reply.setCookie("sid", sid, cookie("/", MONTH));
      return reply.redirect("/");
    },
  );

  app.get(
    "/api/me",
    async (req, reply) => req.user ?? reply.code(401).send({ error: "login required" }),
  );

  app.post("/api/auth/logout", async (req, reply) => {
    if (req.cookies.sid) db.logout(req.cookies.sid);
    reply.clearCookie("sid", { path: "/" });
    return reply.code(204).send();
  });
}
