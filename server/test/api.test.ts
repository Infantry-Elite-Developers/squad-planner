import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { H, icon, plan, server } from "./util.ts";

test("only clan members can log in", async () => {
  const s = await server();
  assert.equal((await s.login("1", "denis")).location, "/");
  process.env.DISCORD_ROLE = "squad-role";
  assert.equal((await s.login("2", "guest")).location, "/?login=denied");
  assert.equal((await s.login("3", "player", ["squad-role"])).location, "/");
  process.env.DISCORD_ROLE = "";
  const forged = await s.app.inject({
    url: "/api/auth/callback?code=c&state=evil",
    cookies: { state: "other" },
  });
  assert.equal(forged.headers.location, "/?login=failed");
  await s.close();
});

test("admins come from a role or a username", async () => {
  const s = await server();
  const me = async (sid: string) => (await s.call(sid, "GET", "/api/me")).json().admin;
  assert.equal(await me(await s.user("1", "chief")), true);
  assert.equal(await me(await s.user("2", "someone", ["boss-role"])), true);
  assert.equal(await me(await s.user("3", "someone")), false);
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
  const boss = await s.user("2", "chief");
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
  assert.equal((await s.call(a, "POST", "/api/share", { plan: p })).json().id, id);
  assert.deepEqual((await s.call(a, "GET", `/api/share/${id}`)).json().plan.o, p.o);
  assert.equal((await s.call(a, "GET", "/api/share/AAAAAAAAAA")).statusCode, 404);
  assert.equal((await s.call(null, "GET", `/api/share/${id}`)).statusCode, 401);
  const db = new DatabaseSync(s.file);
  db.prepare("update shares set used = 0").run();
  db.close();
  assert.equal((await s.call(a, "GET", `/api/share/${id}`)).statusCode, 404);
  await s.close();
});

test("tactics are private until the author publishes them", async () => {
  const s = await server();
  const a = await s.user("1", "author");
  const f = await s.user("2", "friend");
  const x = await s.user("3", "stranger");
  const boss = await s.user("4", "chief");
  const t = (await s.call(a, "POST", "/api/tactics", { name: "T", plan: plan() })).json();
  const url = `/api/tactics/${t.id}`;
  const names = async (sid: string, scope: string) =>
    (await s.call(sid, "GET", `/api/tactics?map=albasrah&scope=${scope}`))
      .json()
      .map((l: { name: string }) => l.name);
  await s.call(a, "PUT", `${url}/editors/2`);
  assert.deepEqual(await names(a, "mine"), ["T"]);
  assert.deepEqual(await names(f, "mine"), ["T"]);
  assert.deepEqual(await names(x, "mine"), []);
  assert.deepEqual(await names(x, "public"), []);
  assert.equal((await s.call(x, "GET", url)).statusCode, 404);
  assert.equal((await s.call(f, "PATCH", url, { public: true })).statusCode, 403);
  assert.equal((await s.call(a, "PATCH", url, { public: true })).json().public, true);
  assert.deepEqual(await names(x, "public"), ["T"]);
  assert.equal((await s.call(x, "GET", url)).statusCode, 200);
  assert.equal((await s.call(x, "PATCH", url, { name: "mine now" })).statusCode, 403);
  assert.equal((await s.call(boss, "PATCH", url, { public: false })).json().public, false);
  assert.equal((await s.call(x, "GET", url)).statusCode, 404);
  await s.close();
});

test("versions keep what was overwritten, deleted tactics go to the trash", async () => {
  const s = await server();
  const a = await s.user("1", "author");
  const x = await s.user("3", "stranger");
  const t = (
    await s.call(a, "POST", "/api/tactics", { name: "T", plan: plan([icon("v1")]) })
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
  await s.call(a, "POST", "/api/tactics", { name: "B", plan: plan([], { m: "anvil" }) });
  assert.equal((await s.call(a, "GET", "/api/tactics?map=albasrah")).json().length, 1);
  assert.equal((await s.call(a, "GET", "/api/tactics")).json().length, 2);
  await s.close();
});

test("health answers without a session", async () => {
  const s = await server();
  const r = await s.call(null, "GET", "/api/health");
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.json(), { ok: true, rooms: 0, connections: 0 });
  await s.close();
});
