import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { rmSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { open } from "../db.ts";
import { build } from "../app.ts";
import { browser } from "../report.ts";
import { H, discord, discordProfile, edits, icon, plan, sent, server } from "./util.ts";

test("login requires a discord guild and clan access requires a configured role", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const { DISCORD_GUILD, DISCORD_ROLE } = process.env;
  try {
    delete process.env.DISCORD_GUILD;
    assert.equal((await s.app.inject("/api/auth/login")).statusCode, 503);
    assert.equal((await s.app.inject("/api/auth/callback")).statusCode, 503);
    process.env.DISCORD_GUILD = DISCORD_GUILD!;
    process.env.DISCORD_ROLE = " , ";
    const sid = await s.user("1", "player");
    const me = await s.call(sid, "GET", "/api/me");
    assert.equal(me.statusCode, 200);
    assert.equal(me.json().clan, false);
  } finally {
    process.env.DISCORD_GUILD = DISCORD_GUILD!;
    process.env.DISCORD_ROLE = DISCORD_ROLE!;
  }
});

test("request logs record route templates without private url values", async (t) => {
  let logs = "";
  const app = await build(":memory:", {
    stream: {
      write: (line) => {
        logs += line;
      },
    },
  });
  t.after(() => app.close());
  await app.inject("/api/auth/callback?code=private-code&state=private-state");
  await app.inject("/api/links/private-invite");
  assert.match(logs, /"url":"\/api\/auth\/callback"/);
  assert.match(logs, /"url":"\/api\/links\/:token"/);
  assert.doesNotMatch(logs, /private-code|private-state|private-invite/);
});

test("anyone with discord can log in; clan role unlocks clan scope", async () => {
  const s = await server();
  const me = async (sid: string) => (await s.call(sid, "GET", "/api/me")).json();

  const outsider = await s.login("1", "outsider", null);
  assert.equal(outsider.location, "/");
  assert.ok(outsider.sid);
  const plain = await me(outsider.sid!);
  assert.equal(plain.name, "outsider");
  assert.equal(plain.clan, false);
  assert.equal(plain.admin, false);
  assert.equal((await s.call(outsider.sid!, "GET", "/api/tactics?scope=clan")).statusCode, 403);
  assert.equal(
    (
      await s.call(outsider.sid!, "POST", "/api/tactics", {
        name: "x",
        plan: plan(),
        vis: "private",
      })
    ).statusCode,
    201,
  );

  const noRole = await s.login("2", "guest", []);
  assert.equal(noRole.location, "/");
  assert.ok(noRole.sid);
  assert.equal((await me(noRole.sid!)).clan, false);
  assert.equal((await s.call(noRole.sid!, "GET", "/api/users")).statusCode, 403);
  assert.equal((await s.call(noRole.sid!, "GET", "/api/tactics?scope=clan")).statusCode, 403);
  assert.equal(
    (
      await s.call(noRole.sid!, "POST", "/api/tactics", {
        name: "x",
        plan: plan(),
        vis: "clan",
      })
    ).statusCode,
    403,
  );
  assert.equal(
    (
      await s.call(noRole.sid!, "POST", "/api/tactics", {
        name: "x",
        plan: plan(),
        vis: "private",
      })
    ).statusCode,
    201,
  );

  const member = await s.login("3", "player", ["squad-role"]);
  assert.equal(member.location, "/");
  assert.equal((await me(member.sid!)).clan, true);

  const forged = await s.app.inject({
    url: "/api/auth/callback?code=c&state=evil",
    cookies: { state: "other" },
  });
  assert.equal(forged.headers.location, "/?login=failed");
  await s.close();
});

const codeOf = (location: unknown) => {
  const u = new URL(String(location), "http://x");
  return u.pathname === "/" && u.searchParams.get("login") === "code"
    ? u.searchParams.get("code")
    : null;
};

test("the discord app on a phone gets a login address with the browser's state", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const { res, state } = await s.appStart();
  assert.equal(res.statusCode, 200);
  assert.ok(state);
  const q = new URLSearchParams(res.json().query);
  assert.equal(q.get("client_id"), "cid");
  assert.equal(q.get("redirect_uri"), "http://localhost:5173/api/auth/callback");
  assert.equal(q.get("response_type"), "code");
  assert.equal(q.get("prompt"), "consent");
  assert.equal(q.get("state"), state);
});

test("the discord app returning to the same browser logs in at once", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const { state } = await s.appStart();
  const back = await s.back("5", "phone", state, state, ["squad-role"]);
  assert.equal(back.headers.location, "/");
  const sid = back.cookies.find((c) => c.name === "sid")!.value;
  assert.equal((await s.call(sid, "GET", "/api/me")).json().id, "5");
  assert.equal((await s.enterCode("123456", state)).statusCode, 410);
});

test("the discord app returning to another browser shows a code that logs in only where the login started", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const { state } = await s.appStart();
  const elsewhere = await s.back("5", "phone", state, "stale", ["squad-role"]);
  assert.equal(
    elsewhere.cookies.find((c) => c.name === "sid"),
    undefined,
  );
  const code = codeOf(elsewhere.headers.location);
  assert.match(code ?? "", /^\d{6}$/);

  assert.equal((await s.enterCode(code!)).statusCode, 410);
  assert.equal((await s.enterCode(code!, "other")).statusCode, 410);
  const wrong = code === "000000" ? "111111" : "000000";
  const miss = await s.enterCode(wrong, state);
  assert.equal(miss.statusCode, 400);
  assert.equal(
    miss.cookies.find((c) => c.name === "sid"),
    undefined,
  );

  const ok = await s.enterCode(code!, state);
  assert.equal(ok.statusCode, 204);
  const sid = ok.cookies.find((c) => c.name === "sid")!.value;
  const me = (await s.call(sid, "GET", "/api/me")).json();
  assert.equal(me.id, "5");
  assert.equal(me.clan, true);
  assert.equal((await s.enterCode(code!, state)).statusCode, 410);
});

test("a login code stops working after five wrong tries", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const { state } = await s.appStart();
  const code = codeOf((await s.back("5", "phone", state)).headers.location)!;
  const wrong = code === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i++) assert.equal((await s.enterCode(wrong, state)).statusCode, 400);
  assert.equal((await s.enterCode(code, state)).statusCode, 410);
});

test("a login code expires ten minutes after the login started", async (t) => {
  const s = await server();
  t.after(() => s.close());
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { state } = await s.appStart();
  const code = codeOf((await s.back("5", "phone", state)).headers.location)!;
  t.mock.timers.tick(11 * 60 * 1000);
  assert.equal((await s.enterCode(code, state)).statusCode, 410);
});

test("a state that only lives in a cookie still needs that cookie", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const start = await s.app.inject({ url: "/api/auth/login" });
  const state = start.cookies.find((c) => c.name === "state")!.value;
  const back = await s.back("5", "phone", state);
  assert.equal(back.headers.location, "/?login=failed");
});

test("a discord error while reading roles fails the login instead of dropping the clan", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const fake = globalThis.fetch;
  t.mock.method(globalThis, "fetch", (url: string | URL | Request, init?: RequestInit) =>
    String(url).includes("/guilds/guild/member")
      ? Promise.resolve(new Response(null, { status: 500 }))
      : fake(url, init),
  );
  const back = await s.login("3", "player", ["squad-role"]);
  assert.equal(back.location, "/?login=failed");
  assert.equal(back.sid, undefined);
});

test("admins come from a role or an id, never a username", async () => {
  const s = await server();
  const me = async (sid: string) => (await s.call(sid, "GET", "/api/me")).json();
  assert.deepEqual(
    {
      admin: (await me(await s.user("777", "chief", []))).admin,
      clan: (await me(await s.user("777", "chief", []))).clan,
    },
    { admin: true, clan: false },
  );
  const boss = await me(await s.user("2", "someone", ["boss-role"]));
  assert.equal(boss.admin, true);
  assert.equal(boss.clan, false);
  const regular = await me(await s.user("3", "someone"));
  assert.equal(regular.admin, false);
  assert.equal((await me(await s.user("4", "777"))).admin, false);
  await s.close();
});

test("discord errors block expired roles until a successful check", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const sid = await s.user("1", "player", ["boss-role"]);
  const db = new DatabaseSync(s.file);
  db.exec("update sessions set checked = 0");
  db.close();
  const endpoint = () => s.call(sid, "GET", "/api/users");
  const mock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 429 }));
  assert.equal((await endpoint()).statusCode, 503);
  mock.mock.mockImplementation(async () => {
    throw new Error("offline");
  });
  assert.equal((await endpoint()).statusCode, 503);
  mock.mock.restore();
  discord({
    nick: null,
    roles: [],
    user: { id: "1", username: "player", global_name: "player", avatar: null },
  });
  assert.equal((await endpoint()).statusCode, 403);
  assert.equal((await s.call(sid, "GET", "/api/me")).json().admin, false);
});

test("roles checked a few minutes ago answer at once and are rechecked in the background", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const sid = await s.user("1", "player");
  const db = new DatabaseSync(s.file);
  db.prepare("update sessions set checked = ?").run(Date.now() - 2 * 60 * 1000);
  db.close();
  let answer: (r: Response) => void = () => {};
  const mock = t.mock.method(globalThis, "fetch", () => new Promise<Response>((r) => (answer = r)));
  const first = await Promise.race([
    s.call(sid, "GET", "/api/me"),
    new Promise<null>((r) => setTimeout(r, 1000, null)),
  ]);
  answer(
    Response.json({
      nick: null,
      roles: [],
      user: { id: "1", username: "player", global_name: "player", avatar: null },
    }),
  );
  assert.ok(first, "the request waited for discord");
  assert.equal(first.statusCode, 200);
  assert.equal(first.json().clan, true);
  await new Promise((r) => setTimeout(r, 50));
  mock.mock.restore();
  assert.equal((await s.call(sid, "GET", "/api/me")).json().clan, false);
});

test("losing the clan role drops clan access; leaving the guild keeps a plain login", async () => {
  const s = await server();
  const expire = () => {
    const db = new DatabaseSync(s.file);
    db.exec("update sessions set checked = 0");
    db.close();
  };
  const sid = await s.user("1", "player");
  const first = await s.call(sid, "GET", "/api/me");
  assert.equal(first.statusCode, 200);
  assert.equal(first.json().clan, true);

  discord({
    nick: null,
    roles: [],
    user: { id: "1", username: "player", global_name: "player", avatar: null },
  });
  expire();
  const stillIn = await s.call(sid, "GET", "/api/me");
  assert.equal(stillIn.statusCode, 200);
  assert.equal(stillIn.json().clan, false);

  discord(null);
  expire();
  const left = await s.call(sid, "GET", "/api/me");
  assert.equal(left.statusCode, 200);
  assert.equal(left.json().clan, false);
  assert.equal(left.json().admin, false);
  await s.close();
});

test("everything needs a session, logout ends it", async () => {
  const s = await server();
  assert.equal((await s.call(null, "GET", "/api/tactics?map=albasrah")).statusCode, 401);
  assert.equal((await s.call(null, "GET", "/api/users")).statusCode, 401);
  assert.equal((await s.call("fake", "GET", "/api/me")).statusCode, 401);
  const sid = await s.user("1", "denis");
  assert.equal((await s.call(sid, "GET", "/api/me")).statusCode, 200);
  assert.equal((await s.call(sid, "POST", "/api/auth/logout")).statusCode, 204);
  assert.equal((await s.call(sid, "GET", "/api/me")).statusCode, 401);
  await s.close();
});

test("writes from another site are refused", async () => {
  const s = await server();
  const sid = await s.user("1", "denis");
  const post = (headers: Record<string, string>) =>
    s.app.inject({
      method: "POST",
      url: "/api/tactics",
      payload: { name: "x", plan: plan() },
      headers,
      cookies: { sid },
    });
  assert.equal((await post({ host: H.host })).statusCode, 403);
  assert.equal((await post({ host: H.host, origin: "https://evil.com" })).statusCode, 403);
  assert.equal((await post(H)).statusCode, 201);
  await s.close();
});

test("an invite waits until the friend accepts it", async () => {
  const s = await server();
  const a = await s.user("1", "author");
  const f = await s.user("2", "friend");
  const x = await s.user("3", "other");
  const t = (await s.call(a, "POST", "/api/tactics", { name: "Rush", plan: plan() })).json();
  const url = `/api/tactics/${t.id}`;
  assert.deepEqual((await s.call(f, "GET", "/api/invites")).json(), []);
  assert.deepEqual((await s.call(a, "POST", `${url}/invites/2`)).json().invited, [
    { id: "2", name: "friend", avatar: null },
  ]);
  assert.equal((await s.call(f, "PATCH", url, { name: "x" })).statusCode, 403);
  const [n] = (await s.call(f, "GET", "/api/invites")).json();
  assert.equal(n.id, t.id);
  assert.equal(n.name, "Rush");
  assert.equal(n.by, "author");
  const got = (await s.call(f, "POST", `/api/invites/${t.id}/accept`)).json();
  assert.deepEqual(got.editors, [{ id: "2", name: "friend", avatar: null }]);
  assert.deepEqual(got.invited, []);
  assert.deepEqual((await s.call(f, "GET", "/api/invites")).json(), []);
  assert.equal((await s.call(f, "PATCH", url, { name: "Rush 2" })).statusCode, 200);

  await s.call(a, "POST", `${url}/invites/3`);
  assert.equal((await s.call(x, "DELETE", `/api/invites/${t.id}`)).statusCode, 200);
  assert.equal((await s.call(x, "POST", `/api/invites/${t.id}/accept`)).statusCode, 404);
  await s.call(a, "POST", `${url}/invites/3`);
  assert.deepEqual((await s.call(a, "DELETE", `${url}/invites/3`)).json().invited, []);
  assert.equal((await s.call(f, "POST", `${url}/invites/3`)).statusCode, 403);
  await s.close();
});

test("editor revocations are scoped to one player and cleared by a direct grant", () => {
  const db = open(":memory:");
  try {
    db.addEditor("tactic", "2");
    db.delEditor("tactic", "2");
    assert.equal(db.isEditor("tactic", "2"), false);
    assert.equal(db.isRevokedEditor("tactic", "2"), true);
    assert.equal(db.isRevokedEditor("tactic", "3"), false);
    db.addEditor("tactic", "2");
    assert.equal(db.isEditor("tactic", "2"), true);
    assert.equal(db.isRevokedEditor("tactic", "2"), false);
  } finally {
    db.close();
  }
});

test("an invite link lets a clan member join for a day", async () => {
  const s = await server();
  const a = await s.user("1", "author");
  const f = await s.user("2", "friend");
  const t = (await s.call(a, "POST", "/api/tactics", { name: "Rush", plan: plan() })).json();
  assert.equal((await s.call(f, "POST", `/api/tactics/${t.id}/link`)).statusCode, 403);
  const { token } = (await s.call(a, "POST", `/api/tactics/${t.id}/link`)).json();
  assert.equal((await s.call(null, "GET", `/api/links/${token}`)).statusCode, 401);
  const l = (await s.call(f, "GET", `/api/links/${token}`)).json();
  assert.equal(l.name, "Rush");
  assert.equal(l.by, "author");
  assert.deepEqual((await s.call(f, "POST", `/api/links/${token}/accept`)).json().editors, [
    { id: "2", name: "friend", avatar: null },
  ]);
  const db = new DatabaseSync(s.file);
  db.exec("update links set expires = 0");
  db.close();
  assert.equal((await s.call(f, "GET", `/api/links/${token}`)).statusCode, 404);
  await s.close();
});

test("invites reach people online at once", async () => {
  const s = await server();
  await s.app.listen({ port: 0, host: "127.0.0.1" });
  const port = (s.app.server.address() as { port: number }).port;
  const a = await s.user("1", "author");
  const f = await s.user("2", "friend");
  const t = (await s.call(a, "POST", "/api/tactics", { name: "Rush", plan: plan() })).json();
  const online = async () =>
    (await s.call(a, "GET", "/api/users")).json().find((u: { id: string }) => u.id === "2").online;
  assert.equal(await online(), false);
  let got = "";
  const req = request(
    {
      host: "127.0.0.1",
      port,
      path: "/api/events",
      headers: { cookie: `sid=${f}` },
    },
    (r) => r.on("data", (d) => (got += d)),
  );
  req.end();
  await new Promise((ok) => setTimeout(ok, 200));
  assert.equal(await online(), true);
  await s.call(a, "POST", `/api/tactics/${t.id}/invites/2`);
  await new Promise((ok) => setTimeout(ok, 200));
  assert.match(got, /event: invite/);
  req.destroy();
  await s.close();
});

test("event streams share a connection limit across sessions of one user", async () => {
  const s = await server();
  const url = await s.app.listen({ port: 0, host: "127.0.0.1" });
  const first = await s.user("1", "author");
  const second = await s.user("1", "author");
  const other = await s.user("2", "friend");
  const controller = new AbortController();
  const open = (sid: string) =>
    fetch(url + "/api/events", {
      headers: { cookie: `sid=${sid}` },
      signal: controller.signal,
    });
  try {
    for (let i = 0; i < 8; i++) assert.equal((await open(first)).status, 200);
    assert.equal((await open(second)).status, 429);
    assert.equal((await open(other)).status, 200);
  } finally {
    controller.abort();
    await s.close();
  }
});

test("authors, editors and strangers", async () => {
  const s = await server();
  const a = await s.user("1", "author");
  const f = await s.user("2", "friend");
  const x = await s.user("3", "stranger");
  const t = (await s.call(a, "POST", "/api/tactics", { name: " Rush ", plan: plan() })).json();
  assert.equal(t.name, "Rush");
  assert.equal(t.by, "author");
  const url = `/api/tactics/${t.id}`;
  assert.equal((await s.call(f, "PATCH", url, { name: "mine" })).statusCode, 403);
  assert.equal((await s.call(x, "PUT", `${url}/editors/3`)).statusCode, 403);
  assert.equal((await s.call(a, "PUT", `${url}/editors/2`)).json().editors[0].name, "friend");
  assert.equal((await s.call(a, "PUT", `${url}/editors/999`)).statusCode, 404);
  assert.equal((await s.call(f, "PATCH", url, { name: "Hold" })).json().name, "Hold");
  assert.equal((await s.call(f, "DELETE", url)).statusCode, 403);
  assert.equal((await s.call(f, "PUT", `${url}/editors/3`)).statusCode, 403);
  assert.equal((await s.call(x, "DELETE", `${url}/editors/2`)).statusCode, 403);
  assert.equal((await s.call(f, "DELETE", `${url}/editors/2`)).statusCode, 200);
  assert.equal((await s.call(f, "PATCH", url, { name: "again" })).statusCode, 403);
  assert.equal((await s.call(a, "DELETE", url)).statusCode, 204);
  assert.equal((await s.call(a, "GET", url)).statusCode, 404);
  await s.close();
});

test("admins can change any tactic", async () => {
  const s = await server();
  const a = await s.user("1", "author");
  const boss = await s.user("777", "chief");
  const t = (await s.call(a, "POST", "/api/tactics", { name: "T", plan: plan() })).json();
  assert.equal((await s.call(boss, "DELETE", `/api/tactics/${t.id}`)).statusCode, 204);
  await s.close();
});

test("bad input is rejected", async () => {
  const s = await server();
  const a = await s.user("1", "author");
  const post = (body: object) => s.call(a, "POST", "/api/tactics", body);
  assert.equal((await post({ name: "   ", plan: plan() })).statusCode, 400);
  assert.equal((await post({ name: "x", plan: { v: 2 } })).statusCode, 400);
  assert.equal((await post({ name: "x".repeat(81), plan: plan() })).statusCode, 400);
  const big = plan(Array.from({ length: 30000 }, (_, i) => icon(`id-${i}`)));
  assert.equal((await post({ name: "x", plan: big })).statusCode, 413);
  assert.equal((await s.call(a, "GET", "/api/tactics/123")).statusCode, 400);
  assert.equal((await s.call(a, "GET", "/api/tactics?map=" + "m".repeat(65))).statusCode, 400);
  await s.close();
});

test("the whole library limit comes from TACTICS_MAX", async () => {
  process.env.TACTICS_MAX = "1";
  const s = await server({ mine: 5 }).finally(() => delete process.env.TACTICS_MAX);
  try {
    const a = await s.user("1", "a");
    const post = () => s.call(a, "POST", "/api/tactics", { name: "x", plan: plan() });
    assert.equal((await post()).statusCode, 201);
    assert.equal((await post()).statusCode, 507);
  } finally {
    await s.close();
  }
});

test("library and personal limits", async () => {
  const s = await server({ max: 3, mine: 2 });
  const a = await s.user("1", "a");
  const b = await s.user("2", "b");
  const post = (sid: string) => s.call(sid, "POST", "/api/tactics", { name: "x", plan: plan() });
  assert.equal((await post(a)).statusCode, 201);
  assert.equal((await post(a)).statusCode, 201);
  assert.equal((await post(a)).statusCode, 403);
  assert.equal((await post(b)).statusCode, 201);
  assert.equal((await post(b)).statusCode, 507);
  await s.close();
});

test("players outside the clan get fewer tactics and links and half of the library", async () => {
  const s = await server({ max: 4, mine: 30, limits: { links: 1, clanLinks: 2 } });
  const clan = await s.user("1", "clan");
  const plain = await s.user("2", "plain", []);
  const post = (sid: string) => s.call(sid, "POST", "/api/tactics", { name: "x", plan: plan() });
  const share = (sid: string, id: string) =>
    s.call(sid, "POST", "/api/share", { plan: plan([icon(id)]) });

  assert.equal((await s.call(plain, "GET", "/api/usage")).json().tactics, 20);
  assert.equal((await s.call(clan, "GET", "/api/usage")).json().tactics, 30);

  const first = await share(plain, "p1");
  assert.equal(first.statusCode, 200);
  const extra = await share(plain, "p2");
  assert.equal(extra.statusCode, 403);
  assert.equal(extra.json().error, "too many links");
  assert.equal((await share(plain, "p1")).json().id, first.json().id);
  assert.equal((await share(clan, "c1")).statusCode, 200);
  assert.equal((await share(clan, "c2")).statusCode, 200);
  assert.equal((await share(clan, "c3")).statusCode, 403);

  assert.equal((await post(plain)).statusCode, 201);
  assert.equal((await post(clan)).statusCode, 201);
  const full = await post(plain);
  assert.equal(full.statusCode, 507);
  assert.equal(full.json().error, "library is full");
  assert.equal((await post(clan)).statusCode, 201);
  assert.equal((await post(clan)).statusCode, 201);
  assert.equal((await post(clan)).statusCode, 507);
  await s.close();
});

test("a plain player stops at 20 tactics", async () => {
  const s = await server({ mine: 30 });
  const plain = await s.user("2", "plain", []);
  const db = new DatabaseSync(s.file);
  const add = db.prepare(
    "insert into tactics (id, map, layer, name, plan, author, created, updated) values (?, 'albasrah', 'AlBasrah_AAS_v1', 'x', '{}', '2', 0, 0)",
  );
  for (let i = 0; i < 20; i++) add.run(`t${i}`);
  db.close();
  const r = await s.call(plain, "POST", "/api/tactics", { name: "x", plan: plan() });
  assert.equal(r.statusCode, 403);
  assert.equal(r.json().error, "too many tactics");
  await s.close();
});

test("storage quota per person: old versions go first, then saving stops", async () => {
  const one = Buffer.byteLength(JSON.stringify(plan([icon("v1")])));
  const s = await server({ limits: { user: one * 4, clan: one * 4 } });
  const a = await s.user("1", "a");
  const t = (
    await s.call(a, "POST", "/api/tactics", { name: "T", plan: plan([icon("v1")]) })
  ).json();
  const url = `/api/tactics/${t.id}`;
  for (const v of ["v2", "v3", "v4", "v5", "v6"])
    assert.equal((await s.call(a, "PATCH", url, { plan: plan([icon(v)]) })).statusCode, 200);
  const vs = (await s.call(a, "GET", `${url}/versions`)).json();
  assert.ok(vs.length >= 1 && vs.length < 5);
  const u = (await s.call(a, "GET", "/api/usage")).json();
  assert.ok(u.used > 0 && u.used <= u.quota);
  const big = plan(Array.from({ length: 10 }, (_, i) => icon(`b${i}`)));
  const r = await s.call(a, "POST", "/api/tactics", { name: "B", plan: big });
  assert.equal(r.statusCode, 403);
  assert.equal(r.json().error, "quota");
  await s.close();
});

test("a plan that does not fit anyway leaves the history alone", async () => {
  const one = Buffer.byteLength(JSON.stringify(plan([icon("v1")])));
  const s = await server({ limits: { user: one * 6, clan: one * 6 } });
  const a = await s.user("1", "a");
  const t = (
    await s.call(a, "POST", "/api/tactics", { name: "T", plan: plan([icon("v1")]) })
  ).json();
  const url = `/api/tactics/${t.id}`;
  for (const v of ["v2", "v3", "v4"]) await s.call(a, "PATCH", url, { plan: plan([icon(v)]) });
  const count = async () => (await s.call(a, "GET", `${url}/versions`)).json().length;
  assert.equal(await count(), 3);
  const big = plan(Array.from({ length: 20 }, (_, i) => icon(`b${i}`)));
  const r = await s.call(a, "POST", "/api/tactics", { name: "B", plan: big });
  assert.equal(r.json().error, "quota");
  assert.equal(await count(), 3);
  await s.close();
});

test("a clan author keeps the clan quota after logging out", async () => {
  const one = Buffer.byteLength(JSON.stringify(plan([icon("v1")])));
  const s = await server({ limits: { user: one * 2, clan: one * 50 } });
  const a = await s.user("1", "a");
  const f = await s.user("2", "f");
  const t = (
    await s.call(a, "POST", "/api/tactics", { name: "T", plan: plan([icon("v1")]) })
  ).json();
  const url = `/api/tactics/${t.id}`;
  await s.call(a, "PUT", `${url}/editors/2`);
  for (const v of ["v2", "v3", "v4"]) await s.call(a, "PATCH", url, { plan: plan([icon(v)]) });
  await s.call(a, "POST", "/api/auth/logout");
  assert.equal((await s.call(f, "PATCH", url, { plan: plan([icon("v5")]) })).statusCode, 200);
  assert.equal((await s.call(f, "GET", `${url}/versions`)).json().length, 4);
  const back = await s.user("1", "a", []);
  assert.equal((await s.call(back, "GET", "/api/usage")).json().quota, one * 2);
  await s.close();
});

test("clan gets the bigger quota, a full database takes no new tactics", async () => {
  const one = Buffer.byteLength(JSON.stringify(plan([icon("x")])));
  const s = await server({ limits: { user: one, clan: one * 50 } });
  const clan = await s.user("1", "clan");
  const guest = await s.user("2", "guest", []);
  assert.equal((await s.call(clan, "GET", "/api/usage")).json().quota, one * 50);
  assert.equal((await s.call(guest, "GET", "/api/usage")).json().quota, one);
  const big = plan([icon("x"), icon("y"), icon("z")]);
  assert.equal(
    (await s.call(clan, "POST", "/api/tactics", { name: "C", plan: big })).statusCode,
    201,
  );
  assert.equal(
    (await s.call(guest, "POST", "/api/tactics", { name: "G", plan: big })).json().error,
    "quota",
  );
  await s.close();
  const f = await server({ limits: { db: 1 } });
  const b = await f.user("1", "b");
  const r = await f.call(b, "POST", "/api/tactics", { name: "F", plan: plan() });
  assert.equal(r.statusCode, 507);
  assert.equal(r.json().error, "server full");
  await f.close();
});

test("problem reports look like alerts: numbered, by severity, they ping the developers only", async () => {
  const keep = {
    ch: process.env.REPORT_CHANNEL,
    bot: process.env.DISCORD_BOT,
    ping: process.env.REPORT_PING,
  };
  const s = await server();
  const a = await s.user("1", "a");
  delete process.env.REPORT_CHANNEL;
  delete process.env.REPORT_PING;
  assert.equal((await s.call(a, "POST", "/api/report", { text: "сломалось" })).statusCode, 503);
  process.env.REPORT_CHANNEL = "chan";
  process.env.DISCORD_BOT = "bot-token";
  sent.length = 0;
  const r = await s.call(a, "POST", "/api/report", {
    text: "@everyone точки не ставятся",
    map: "Al Basrah",
    layer: "AlBasrah_AAS_v1",
    build: "#451 · e239a41",
    share: "abcdefghij",
    diag: ["где       свой черновик, без тактики", "экран     390×844 @3 · телефон · тач"],
    trail: [
      ...Array.from(
        { length: 18 },
        (_, i) => `  -${60 - i}с  нажал «кнопка ${i}» ${"x".repeat(60)}`,
      ),
      "    -2с  нажал «Сохранить»",
      "    -1с  ✖ POST /api/tactics → 507 library is full",
    ],
    errors: ["16:01:02 TypeError: x is undefined (App.tsx:415)"],
  });
  assert.equal(r.statusCode, 201);
  assert.deepEqual(Object.keys(r.json()).sort(), ["id", "key"]);
  assert.deepEqual(
    sent[0].body.components?.[0].components.map((c) => c.custom_id),
    ["sqp:work:1", "sqp:done:1", "sqp:nobug:1"],
  );
  const m = sent[0];
  assert.match(m.url, /\/channels\/chan\/messages$/);
  assert.equal(m.auth, "Bot bot-token");
  const devs = ["317212797878403084", "1249111099333414976"];
  assert.deepEqual(m.body.allowed_mentions, { parse: [], users: devs });
  assert.equal(m.body.content, `<@${devs[0]}> <@${devs[1]}> Проблема #1 · Мешает работать`);
  const e = m.body.embeds[0];
  assert.equal(e.title, "Проблема #1");
  assert.equal(e.author?.name, "a");
  assert.equal(e.color, 0xf0a020);
  assert.equal(e.description, "@everyone точки не ставятся");
  assert.match(e.footer?.text ?? "", /ID 1 · клан/);
  const field = (n: string) => e.fields.find((f) => f.name === n)?.value;
  assert.equal(field("Статус"), "Открыта");
  assert.equal(field("Карта"), "Al Basrah · AAS v1");
  assert.equal(field("Сборка"), "#451 · e239a41");
  assert.match(field("План") ?? "", /#s=abcdefghij/);
  assert.equal(
    field("Обстановка"),
    "```\nгде       свой черновик, без тактики\nэкран     390×844 @3 · телефон · тач\n```",
  );
  const before = field("Что было до отправки") ?? "";
  assert.ok(before.length <= 1010);
  assert.match(before, /✖ POST \/api\/tactics → 507 library is full\n```$/);
  assert.doesNotMatch(before, /кнопка 0»/);
  assert.match(field("Последние ошибки") ?? "", /TypeError: x is undefined \(App\.tsx:415\)/);
  process.env.REPORT_PING = "42";
  sent.length = 0;
  assert.equal(
    (await s.call(a, "POST", "/api/report", { text: "всё упало", level: "high" })).statusCode,
    201,
  );
  assert.equal(sent[0].body.content, "<@42> Проблема #2 · Не работает");
  assert.equal(
    sent[0].body.embeds[0].fields.some((f) => f.name === "Последние ошибки"),
    false,
  );
  assert.equal(sent[0].body.embeds[0].color, 0xe5484d);
  sent.length = 0;
  assert.equal(
    (await s.call(null, "POST", "/api/report", { text: "гость пишет" })).statusCode,
    201,
  );
  assert.equal(sent[0].body.embeds[0].author?.name, "Гость");
  assert.match(sent[0].body.embeds[0].footer?.text ?? "", /гость$/);
  assert.equal((await s.call(a, "POST", "/api/report", { text: "много" })).statusCode, 429);
  for (const [k, v] of [
    ["REPORT_CHANNEL", keep.ch],
    ["DISCORD_BOT", keep.bot],
    ["REPORT_PING", keep.ping],
  ] as const)
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  await s.close();
});

test("tickets: authors follow their status, the bot moves them, guests are limited", async () => {
  const keep = {
    ch: process.env.REPORT_CHANNEL,
    bot: process.env.DISCORD_BOT,
    hook: process.env.REPORT_HOOK_KEY,
    ping: process.env.REPORT_PING,
  };
  process.env.REPORT_CHANNEL = "chan";
  process.env.DISCORD_BOT = "bot-token";
  process.env.REPORT_HOOK_KEY = "hook-secret";
  delete process.env.REPORT_PING;
  const s = await server();
  const a = await s.user("1", "a");
  sent.length = 0;
  edits.length = 0;
  const g = (await s.call(null, "POST", "/api/report", { text: "гость: пропала карта" })).json();
  const mine = (await s.call(a, "POST", "/api/report", { text: "моё: не грузится" })).json();
  const check = (sid: string | null, items: object[] = []) =>
    s.call(sid, "POST", "/api/reports/check", { items }).then((r) => r.json());
  assert.deepEqual(
    (await check(null, [g])).map((t: { id: number }) => t.id),
    [g.id],
  );
  assert.deepEqual(await check(null, [{ id: g.id, key: "wrong" }]), []);
  assert.deepEqual(await check(null, [{ id: mine.id, key: "" }]), []);
  assert.deepEqual(
    (await check(a)).map((t: { id: number; status: string }) => [t.id, t.status]),
    [[mine.id, "open"]],
  );

  const hook = (body: object, key = "hook-secret") =>
    s.app.inject({
      method: "POST",
      url: "/api/reports/hook",
      payload: body,
      headers: { "x-bot-key": key },
    });
  const dev = "317212797878403084";
  assert.equal((await hook({ id: g.id, action: "work", by: dev }, "nope")).statusCode, 401);
  delete process.env.REPORT_HOOK_KEY;
  const derived = createHmac("sha256", "bot-token")
    .update("squad-planner:report-hook")
    .digest("hex");
  assert.equal((await hook({ id: g.id, action: "work", by: dev }, "hook-secret")).statusCode, 401);
  assert.equal((await hook({ id: g.id, action: "work", by: dev }, derived)).statusCode, 200);
  process.env.REPORT_HOOK_KEY = "hook-secret";
  assert.equal((await hook({ id: g.id, action: "work", by: "1" })).statusCode, 403);
  assert.equal((await hook({ id: 999, action: "work", by: dev })).statusCode, 404);
  const twice = await hook({ id: g.id, action: "work", by: dev });
  assert.equal(twice.statusCode, 409);
  assert.equal(twice.json().status, "work");
  assert.match(twice.json().message, /уже: В работе \(mrklv_vn\)/);
  assert.equal(
    (await hook({ id: g.id, action: "done", by: dev, reply: "Исправили в #495" })).statusCode,
    200,
  );
  const last = edits[edits.length - 1];
  assert.match(last.url, /\/channels\/chan\/messages\/m1$/);
  const card = last.body.embeds[0];
  assert.equal(card.color, 0x2fbf71);
  assert.match(
    card.fields.find((f) => f.name === "Статус")?.value ?? "",
    /^Готово · <@317212797878403084>/,
  );
  assert.equal(card.fields.find((f) => f.name === "Ответ разработчика")?.value, "Исправили в #495");
  assert.deepEqual(
    last.body.components[0].components.map((c) => c.custom_id),
    [`sqp:open:${g.id}`],
  );
  const [t] = await check(null, [g]);
  assert.equal(t.status, "done");
  assert.equal(t.reply, "Исправили в #495");
  assert.deepEqual(
    t.log.map((e: { status: string; name: string | null; via: string; reply: string | null }) => [
      e.status,
      e.name,
      e.via,
      e.reply,
    ]),
    [
      ["open", null, "site", null],
      ["work", "mrklv_vn", "discord", null],
      ["done", "mrklv_vn", "discord", "Исправили в #495"],
    ],
  );
  assert.equal(t.log[0].by, undefined);

  assert.equal((await s.call(null, "POST", "/api/report", { text: "второй раз" })).statusCode, 201);
  assert.equal((await s.call(null, "POST", "/api/report", { text: "третий раз" })).statusCode, 429);
  for (const [k, v] of [
    ["REPORT_CHANNEL", keep.ch],
    ["DISCORD_BOT", keep.bot],
    ["REPORT_HOOK_KEY", keep.hook],
    ["REPORT_PING", keep.ping],
  ] as const)
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  await s.close();
});

test("ticket panel: only staff see all tickets, filter, search and move them from the site", async () => {
  const keep = {
    ch: process.env.REPORT_CHANNEL,
    bot: process.env.DISCORD_BOT,
    ping: process.env.REPORT_PING,
  };
  process.env.REPORT_CHANNEL = "chan";
  process.env.DISCORD_BOT = "bot-token";
  delete process.env.REPORT_PING;
  const s = await server();
  const dev = await s.user("317212797878403084", "mrklv");
  const a = await s.user("1", "a");
  sent.length = 0;
  edits.length = 0;
  const one = (
    await s.call(a, "POST", "/api/report", { text: "карта не грузится", diag: ["экран   390×844"] })
  ).json();
  const two = (
    await s.call(a, "POST", "/api/report", { text: "кнопка 100% съехала", level: "low" })
  ).json();
  assert.equal((await s.call(a, "GET", "/api/me")).json().staff, false);
  assert.equal((await s.call(dev, "GET", "/api/me")).json().staff, true);
  assert.equal((await s.call(a, "GET", "/api/reports")).statusCode, 403);
  assert.equal((await s.call(a, "GET", `/api/reports/${one.id}`)).statusCode, 403);
  assert.equal(
    (await s.call(a, "POST", `/api/reports/${one.id}/status`, { action: "work" })).statusCode,
    403,
  );
  const all = (await s.call(dev, "GET", "/api/reports")).json();
  assert.deepEqual(
    all.map((t: { id: number }) => t.id),
    [two.id, one.id],
  );
  assert.equal(all[0].author, "a");
  const found = (await s.call(dev, "GET", "/api/reports?q=100%25")).json();
  assert.deepEqual(
    found.map((t: { id: number }) => t.id),
    [two.id],
  );
  const full = (await s.call(dev, "GET", `/api/reports/${one.id}`)).json();
  assert.equal(full.body, "карта не грузится");
  assert.equal(full.key, undefined);
  assert.match(
    full.fields.find((f: { name: string }) => f.name === "Обстановка")?.value ?? "",
    /390×844/,
  );
  const moved = await s.call(dev, "POST", `/api/reports/${one.id}/status`, {
    action: "done",
    reply: "починили",
  });
  assert.equal(moved.statusCode, 200);
  assert.equal(edits.length, 1);
  assert.equal(edits[0].body.embeds[0].color, 0x2fbf71);
  const done = (await s.call(dev, "GET", "/api/reports?status=done")).json();
  assert.deepEqual(
    done.map((t: { id: number; byName: string; reply: string }) => [t.id, t.byName, t.reply]),
    [[one.id, "mrklv", "починили"]],
  );
  assert.equal(
    (await s.call(dev, "POST", "/api/reports/999/status", { action: "work" })).statusCode,
    404,
  );

  const stale = await s.call(dev, "POST", `/api/reports/${one.id}/status`, { action: "work" });
  assert.equal(stale.statusCode, 409);
  assert.equal(stale.json().status, "done");
  const late = await s.call(dev, "POST", `/api/reports/${two.id}/status`, {
    action: "work",
    from: "open",
  });
  assert.equal(late.statusCode, 200);
  const behind = await s.call(dev, "POST", `/api/reports/${two.id}/status`, {
    action: "nobug",
    from: "open",
  });
  assert.equal(behind.statusCode, 409);
  assert.equal(behind.json().status, "work");
  const [x, y] = await Promise.all([
    s.call(dev, "POST", `/api/reports/${two.id}/status`, { action: "done", from: "work" }),
    s.call(dev, "POST", `/api/reports/${two.id}/status`, { action: "nobug", from: "work" }),
  ]);
  assert.deepEqual([x.statusCode, y.statusCode].sort(), [200, 409]);
  const winner = x.statusCode === 200 ? "done" : "nobug";
  assert.equal((await s.call(dev, "GET", `/api/reports/${two.id}`)).json().status, winner);
  const shown = edits.filter((e) =>
    e.body.components[0].components.some((c) => c.custom_id.endsWith(`:${two.id}`)),
  );
  assert.deepEqual(
    shown[shown.length - 1].body.components[0].components.map((c) => c.custom_id),
    [`sqp:open:${two.id}`],
  );
  const reopened = await s.call(dev, "POST", `/api/reports/${one.id}/status`, {
    action: "open",
    from: "done",
  });
  assert.equal(reopened.statusCode, 200);
  const story = (await s.call(dev, "GET", `/api/reports/${one.id}`)).json().log;
  assert.deepEqual(
    story.map((e: { status: string; name: string | null; via: string }) => [
      e.status,
      e.name,
      e.via,
    ]),
    [
      ["open", "a", "site"],
      ["done", "mrklv", "site"],
      ["open", "mrklv", "site"],
    ],
  );
  for (const [k, v] of [
    ["REPORT_CHANNEL", keep.ch],
    ["DISCORD_BOT", keep.bot],
    ["REPORT_PING", keep.ping],
  ] as const)
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  await s.close();
});

test("browser names are short", () => {
  const ua = {
    chrome:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36",
    edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0",
    yandex:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 YaBrowser/25.10.0.0 Safari/537.36",
    iphone:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    android:
      "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36",
    firefox: "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0",
  };
  assert.equal(browser(ua.chrome), "Chrome 158 · Windows");
  assert.equal(browser(ua.edge), "Edge 158 · Windows");
  assert.equal(browser(ua.yandex), "Yandex 25 · Windows");
  assert.equal(browser(ua.iphone), "Safari 18 · iOS");
  assert.equal(browser(ua.android), "Chrome 158 · Android");
  assert.equal(browser(ua.firefox), "Firefox 140 · Linux");
  assert.equal(browser(""), "?");
});

test("too many writes in a minute get 429", async () => {
  const s = await server();
  const a = await s.user("1", "a");
  const codes = [];
  for (let i = 0; i < 21; i++)
    codes.push((await s.call(a, "DELETE", `/api/tactics/${crypto.randomUUID()}`)).statusCode);
  assert.equal(codes[19], 404);
  assert.equal(codes[20], 429);
  await s.close();
});

test("short links: same plan same id, unknown is 404, unused expire", async () => {
  const s = await server();
  const a = await s.user("1", "a");
  const p = plan([icon("a")]);
  const id = (await s.call(a, "POST", "/api/share", { plan: p })).json().id;
  assert.match(id, /^[\w-]{10}$/);
  assert.equal((await s.call(null, "GET", `/api/share/${id}`)).statusCode, 200);
  assert.equal((await s.call(null, "POST", "/api/share", { plan: p })).statusCode, 401);
  assert.deepEqual((await s.call(a, "GET", `/api/share/${id}`)).json().plan.o, p.o);
  assert.equal((await s.call(a, "GET", "/api/share/AAAAAAAAAA")).statusCode, 404);
  assert.equal((await s.call(null, "GET", `/api/share/${id}`)).statusCode, 200);
  assert.equal((await s.call(null, "POST", "/api/share", { plan: p })).statusCode, 401);
  const db = new DatabaseSync(s.file);
  db.prepare("update shares set used = 0").run();
  db.close();
  assert.equal((await s.call(a, "GET", `/api/share/${id}`)).statusCode, 404);
  await s.close();
});

test("a short link lives a week after the last open and a month at most", async () => {
  const s = await server();
  const a = await s.user("1", "a");
  const p = plan([icon("m")]);
  const again = async () => (await s.call(a, "POST", "/api/share", { plan: p })).json().id;
  const id = await again();
  const open = async () => (await s.call(null, "GET", `/api/share/${id}`)).statusCode;
  const pass = (days: number) => {
    const db = new DatabaseSync(s.file);
    const ms = days * 24 * 3600 * 1000;
    db.prepare("update shares set created = created - ?, used = used - ?").run(ms, ms);
    db.close();
  };
  pass(6);
  assert.equal(await open(), 200);
  pass(8);
  assert.equal(await open(), 404);
  assert.equal(await again(), id);
  for (let i = 0; i < 4; i++) {
    pass(6);
    assert.equal(await open(), 200);
  }
  assert.equal(await again(), id);
  for (let i = 0; i < 4; i++) {
    pass(6);
    assert.equal(await open(), 200);
  }
  pass(6);
  assert.equal(await open(), 404);
  await s.close();
});

test("visibility: private, clan and public", async () => {
  const s = await server();
  const a = await s.user("1", "author", ["squad-role"]);
  const f = await s.user("2", "friend");
  const mate = await s.user("3", "mate", ["squad-role"]);
  const boss = await s.user("777", "chief");
  const t = (await s.call(a, "POST", "/api/tactics", { name: "T", plan: plan() })).json();
  assert.equal(t.vis, "private");
  const url = `/api/tactics/${t.id}`;
  const names = async (sid: string | null, scope: string) =>
    (await s.call(sid, "GET", `/api/tactics?map=albasrah&scope=${scope}`))
      .json()
      .map((l: { name: string }) => l.name);

  await s.call(a, "PUT", `${url}/editors/2`);
  assert.deepEqual(await names(a, "mine"), ["T"]);
  assert.deepEqual(await names(f, "mine"), ["T"]);
  assert.deepEqual(await names(mate, "clan"), []);
  assert.equal(
    (await s.call(null, "GET", "/api/tactics?map=albasrah&scope=public")).statusCode,
    401,
  );
  assert.equal((await s.call(mate, "GET", url)).statusCode, 404);
  assert.equal((await s.call(f, "PATCH", url, { vis: "public" })).statusCode, 403);

  assert.equal((await s.call(a, "PATCH", url, { vis: "clan" })).json().vis, "clan");
  assert.deepEqual(await names(mate, "clan"), ["T"]);
  assert.equal((await s.call(mate, "GET", url)).statusCode, 200);
  assert.equal((await s.call(null, "GET", url)).statusCode, 401);

  assert.equal((await s.call(a, "PATCH", url, { vis: "public" })).json().vis, "public");
  assert.equal(
    (await s.call(null, "GET", "/api/tactics?map=albasrah&scope=public")).statusCode,
    401,
  );
  assert.equal((await s.call(null, "GET", url)).statusCode, 401);
  assert.deepEqual(await names(mate, "public"), ["T"]);
  assert.equal((await s.call(mate, "GET", url)).statusCode, 200);
  assert.equal((await s.call(mate, "PATCH", url, { name: "mine now" })).statusCode, 403);

  assert.equal((await s.call(boss, "PATCH", url, { vis: "private" })).json().vis, "private");
  assert.equal((await s.call(mate, "GET", url)).statusCode, 404);
  assert.equal((await s.call(null, "GET", url)).statusCode, 401);
  await s.close();
});

test("versions keep what was overwritten, deleted tactics go to the trash", async () => {
  const s = await server();
  const a = await s.user("1", "author");
  const x = await s.user("3", "stranger");
  const t = (
    await s.call(a, "POST", "/api/tactics", {
      name: "T",
      plan: plan([icon("v1")]),
    })
  ).json();
  const url = `/api/tactics/${t.id}`;
  await s.call(a, "PATCH", url, { plan: plan([icon("v2")]) });
  await s.call(a, "PATCH", url, { plan: plan([icon("v3")]) });
  const vs = (await s.call(a, "GET", `${url}/versions`)).json();
  assert.equal(vs.length, 2);
  assert.equal(vs[0].by, "author");
  const first = vs[vs.length - 1].id;
  assert.equal((await s.call(x, "GET", `${url}/versions`)).statusCode, 404);
  assert.equal((await s.call(x, "POST", `${url}/versions/${first}/restore`)).statusCode, 404);
  await s.call(a, "POST", `${url}/versions/${first}/restore`);
  assert.equal((await s.call(a, "GET", url)).json().plan.o[0].id, "v1");
  assert.equal((await s.call(a, "GET", `${url}/versions`)).json().length, 3);

  assert.equal((await s.call(a, "DELETE", url)).statusCode, 204);
  assert.equal((await s.call(a, "GET", url)).statusCode, 404);
  assert.equal((await s.call(a, "GET", "/api/tactics?map=albasrah")).json().length, 0);
  assert.equal((await s.call(a, "GET", "/api/trash?map=albasrah")).json()[0].name, "T");
  assert.equal((await s.call(x, "GET", "/api/trash?map=albasrah")).json().length, 0);
  assert.equal((await s.call(x, "POST", `${url}/restore`)).statusCode, 404);
  assert.equal((await s.call(a, "POST", `${url}/restore`)).json().name, "T");
  assert.equal((await s.call(a, "GET", url)).statusCode, 200);

  await s.call(a, "DELETE", url);
  const db = new DatabaseSync(s.file);
  db.prepare("update tactics set deleted = 1").run();
  db.close();
  const other = (await s.call(a, "POST", "/api/tactics", { name: "O", plan: plan() })).json();
  await s.call(a, "DELETE", `/api/tactics/${other.id}`);
  assert.equal((await s.call(a, "POST", `${url}/restore`)).statusCode, 404);
  await s.close();
});

test("without a map the list covers every map", async () => {
  const s = await server();
  const a = await s.user("1", "author");
  await s.call(a, "POST", "/api/tactics", { name: "A", plan: plan() });
  await s.call(a, "POST", "/api/tactics", {
    name: "B",
    plan: plan([], { m: "anvil" }),
  });
  assert.equal((await s.call(a, "GET", "/api/tactics?map=albasrah")).json().length, 1);
  assert.equal((await s.call(a, "GET", "/api/tactics")).json().length, 2);
  await s.close();
});

test("health answers without a session", async () => {
  const s = await server();
  const r = await s.call(null, "GET", "/api/health");
  assert.equal(r.statusCode, 200);
  const { now, ...rest } = r.json();
  assert.deepEqual(rest, { ok: true, rooms: 0, connections: 0 });
  assert.ok(Math.abs(now - Date.now()) < 5000);
  await s.close();
});

test("server errors stay in the log, the client gets no details", async () => {
  const s = await server();
  s.app.get("/api/auth/boom", async () => {
    throw new Error("SQLITE_ERROR: no such table: sessions");
  });
  const r = await s.call(null, "GET", "/api/auth/boom");
  assert.equal(r.statusCode, 500);
  assert.deepEqual(r.json(), { error: "server error" });
  await s.close();
});

test("limits count per session and me is never limited", async () => {
  const s = await server();
  const a = await s.user("1", "a");
  const b = await s.user("2", "b");
  for (let i = 0; i < 130; i++) assert.equal((await s.call(a, "GET", "/api/me")).statusCode, 200);
  const list = (sid: string) => s.call(sid, "GET", "/api/tactics?scope=mine");
  for (let i = 0; i < 120; i++) await list(a);
  assert.equal((await list(a)).statusCode, 429);
  assert.equal((await list(b)).statusCode, 200);
  await s.close();
});

test("guests get 30 requests a minute per ip, me and health count too", async () => {
  const s = await server();
  const a = await s.user("1", "a");
  const guest = (ip: string, url: string) => s.app.inject({ url, remoteAddress: ip });
  for (let i = 0; i < 30; i++) {
    const url = i % 2 ? "/api/me" : "/api/health";
    assert.notEqual((await guest("10.0.0.1", url)).statusCode, 429);
  }
  assert.equal((await guest("10.0.0.1", "/api/health")).statusCode, 429);
  assert.equal((await guest("10.0.0.1", "/api/me")).statusCode, 429);
  assert.equal((await guest("10.0.0.2", "/api/health")).statusCode, 200);
  for (let i = 0; i < 40; i++) assert.equal((await s.call(a, "GET", "/api/me")).statusCode, 200);
  assert.equal((await s.call(a, "GET", "/api/health")).statusCode, 200);
  await s.close();
});

test("browser errors are accepted from our site only", async () => {
  const s = await server();
  const post = (payload: object, headers = H) =>
    s.app.inject({ method: "POST", url: "/api/logs", payload, headers });
  assert.equal((await post({ kind: "error", msg: "boom", url: "/" })).statusCode, 204);
  assert.equal(
    (await post({ kind: "error", msg: "boom" }, { ...H, origin: "https://evil.example" }))
      .statusCode,
    403,
  );
  assert.equal((await post({ kind: "error", msg: "x".repeat(501) })).statusCode, 400);
  await s.close();
});

test("credits show fresh discord names and avatars without login", async () => {
  const s = await server();
  const sid = await s.user("317212797878403084", "slon");
  const slon = () =>
    s.call(null, "GET", "/api/credits").then((r) => r.json()["317212797878403084"]);
  assert.equal((await slon()).name, "slon");
  discord({
    nick: "[PE] Slon",
    roles: ["squad-role"],
    user: {
      id: "317212797878403084",
      username: "slon",
      global_name: null,
      avatar: "abc",
    },
  });
  const db = new DatabaseSync(s.file);
  db.exec("update sessions set checked = 0");
  db.close();
  await s.call(sid, "GET", "/api/me");
  discord(null);
  assert.deepEqual(await slon(), {
    name: "[PE] Slon",
    avatar: "https://cdn.discordapp.com/avatars/317212797878403084/abc.png",
  });
  await s.close();
});

test("credits fall back to the discord profile and keep animated avatars", async () => {
  const s = await server();
  process.env.DISCORD_BOT = "bot";
  discordProfile({
    id: "420909100419907595",
    username: "skatmay",
    global_name: "Skatmay",
    avatar: "a_123",
  } as { id: string });
  const r = (await s.call(null, "GET", "/api/credits")).json();
  discordProfile(null);
  delete process.env.DISCORD_BOT;
  assert.deepEqual(r["420909100419907595"], {
    name: "Skatmay",
    avatar: "https://cdn.discordapp.com/avatars/420909100419907595/a_123.gif",
  });
  await s.close();
});

test("with a bot token credits ask discord directly", async () => {
  const s = await server();
  process.env.DISCORD_BOT = "bot";
  discord({
    nick: null,
    avatar: "g1",
    roles: [],
    user: {
      id: "317212797878403084",
      username: "slon",
      global_name: "Slon",
      avatar: "u1",
    },
  });
  const r = (await s.call(null, "GET", "/api/credits")).json();
  discord(null);
  delete process.env.DISCORD_BOT;
  assert.deepEqual(r["317212797878403084"], {
    name: "Slon",
    avatar: "https://cdn.discordapp.com/guilds/guild/users/317212797878403084/avatars/g1.png",
  });
  await s.close();
});

test("old tickets get a history from their current status when the log table appears", () => {
  const file = join(tmpdir(), `sqp-log-${process.pid}.db`);
  const old = new DatabaseSync(file);
  old.exec(`
    create table reports (id integer primary key autoincrement, user text not null, level text not null, body text not null, at integer not null,
      key text not null default '', status text not null default 'open', reply text, by text, changed integer, msg text, card text);
    insert into reports (user, level, body, at, status, reply, by, changed) values ('1', 'mid', 'a', 100, 'done', 'fixed', '317212797878403084', 200);
    insert into reports (user, level, body, at) values ('', 'low', 'b', 300);
  `);
  old.close();
  const db = open(file);
  assert.deepEqual(
    db.history(1).map((e) => [e.status, e.by, e.reply, e.at]),
    [
      ["open", "1", null, 100],
      ["done", "317212797878403084", "fixed", 200],
    ],
  );
  assert.deepEqual(
    db.history(2).map((e) => [e.status, e.at]),
    [["open", 300]],
  );
  db.close();
  rmSync(file, { force: true });
});
