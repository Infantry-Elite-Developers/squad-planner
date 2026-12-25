import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, type Limits } from "../app.ts";

Object.assign(process.env, {
  DISCORD_ID: "cid",
  DISCORD_SECRET: "secret",
  DISCORD_GUILD: "guild",
  DISCORD_ROLE: "squad-role",
  DISCORD_ADMIN: "boss-role",
  DISCORD_ADMINS: "777",
  DISCORD_TRANSLATORS: "555, 556",
});

export const H = { host: "localhost:5173", origin: "http://localhost:5173" };

export const plan = (o: object[] = [], extra = {}) => ({
  v: 1,
  m: "albasrah",
  l: "AlBasrah_AAS_v1",
  u: 0,
  p: [],
  o,
  d: [],
  ...extra,
});

export const icon = (id: string, x = 100, y = 100) => ({
  id,
  type: "map_genericinfantry",
  side: "blue",
  angle: 0,
  x,
  y,
});

let curUser: object | null = null;
let member: object | null = null;
let profile: { id: string } | null = null;
export const discord = (m: object | null) => {
  member = m;
};
export const discordProfile = (p: { id: string } | null) => {
  profile = p;
};
type Embed = {
  title?: string;
  description: string;
  color?: number;
  author?: { name: string };
  footer?: { text: string };
  fields: { name: string; value: string }[];
};
export const edits: {
  url: string;
  body: { embeds: Embed[]; components: { components: { custom_id: string }[] }[] };
}[] = [];
export const sent: {
  url: string;
  auth: string | null;
  body: {
    content?: string;
    embeds: Embed[];
    components?: { components: { custom_id: string; label: string }[] }[];
    allowed_mentions: { parse: string[]; users?: string[] };
  };
}[] = [];
const real = globalThis.fetch;
globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
  const u = String(url);
  if (/\/channels\/[^/]+$/.test(u)) return new Response(JSON.stringify({ guild_id: "guild" }));
  if (/\/channels\/[^/]+\/messages$/.test(u)) {
    sent.push({
      url: u,
      auth: new Headers(init?.headers).get("authorization"),
      body: JSON.parse(String(init?.body)),
    });
    return new Response(JSON.stringify({ id: `m${sent.length}` }));
  }
  if (/\/channels\/[^/]+\/messages\/[^/]+$/.test(u) && init?.method === "PATCH") {
    edits.push({ url: u, body: JSON.parse(String(init?.body)) });
    return new Response("{}");
  }
  if (u.endsWith("/oauth2/token")) return new Response(JSON.stringify({ access_token: "t" }));
  if (u.endsWith("/users/@me"))
    return curUser ? new Response(JSON.stringify(curUser)) : new Response("{}", { status: 401 });
  if (u.includes("/guilds/guild/member"))
    return member ? new Response(JSON.stringify(member)) : new Response("{}", { status: 404 });
  if (/\/users\/\d+$/.test(u))
    return profile && u.endsWith(`/users/${profile.id}`)
      ? new Response(JSON.stringify(profile))
      : new Response("{}", { status: 404 });
  return real(url, init);
}) as typeof fetch;

export async function server(
  opts: {
    max?: number;
    mine?: number;
    debounce?: number;
    every?: number;
    limits?: Partial<Limits>;
  } = {},
) {
  const dir = mkdtempSync(join(tmpdir(), "sqp-"));
  const file = join(dir, "test.db");
  const app = await build(file, false, opts.max, opts.mine, opts.debounce, opts.every, opts.limits);
  const back = async (
    id: string,
    username: string,
    state: string,
    cookie?: string,
    roles: string[] | null = [],
  ) => {
    curUser = { id, username, global_name: username, avatar: null };
    member = roles ? { nick: null, roles, user: curUser } : null;
    const res = await app.inject({
      url: `/api/auth/callback?code=c&state=${state}`,
      cookies: cookie ? { state: cookie } : {},
    });
    curUser = null;
    member = null;
    return res;
  };
  const login = async (id: string, username: string, roles: string[] | null = []) => {
    const start = await app.inject({ url: "/api/auth/login" });
    const state = start.cookies.find((c) => c.name === "state")!.value;
    const res = await back(id, username, state, state, roles);
    return {
      location: res.headers.location,
      sid: res.cookies.find((c) => c.name === "sid")?.value,
    };
  };
  const appStart = async () => {
    const res = await app.inject({ method: "POST", url: "/api/auth/app", headers: H });
    return { res, state: res.cookies.find((c) => c.name === "state")?.value ?? "" };
  };
  const enterCode = (code: string, state?: string) =>
    app.inject({
      method: "POST",
      url: "/api/auth/code",
      headers: H,
      payload: { code },
      cookies: state ? { state } : {},
    });
  const user = async (id: string, username: string, roles: string[] | null = ["squad-role"]) =>
    (await login(id, username, roles)).sid!;
  const call = (sid: string | null, method: string, url: string, payload?: object) =>
    app.inject({
      method: method as "GET",
      url,
      payload,
      headers: H,
      cookies: sid ? { sid } : {},
    });
  const close = async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  };
  return { app, file, back, login, appStart, enterCode, user, call, close };
}
