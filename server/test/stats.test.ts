import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { dayOf } from "../stats.ts";
import { H, server } from "./util.ts";

type Server = Awaited<ReturnType<typeof server>>;

const visit = (s: Server, sid: string | null, ip: string, agent: string) =>
  s.app.inject({
    url: "/api/me",
    remoteAddress: ip,
    headers: { ...H, "user-agent": agent },
    cookies: sid ? { sid } : {},
  });

test("each person counts once a day and no address is kept", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const member = await s.user("1", "member");
  const plain = await s.user("2", "plain", []);
  const chief = await s.user("777", "chief");
  await visit(s, null, "10.1.1.1", "phone");
  await visit(s, null, "10.1.1.1", "phone");
  await visit(s, null, "10.2.2.2", "laptop");
  await visit(s, null, "10.3.3.3", "desk");
  await visit(s, member, "10.3.3.3", "desk");
  await visit(s, plain, "10.4.4.4", "tablet");

  const res = await s.call(chief, "GET", "/api/stats?days=7");
  assert.equal(res.statusCode, 200);
  const st = res.json();
  assert.equal(st.days.length, 14);
  const today = st.days.at(-1);
  assert.equal(today.day, dayOf(Date.now()));
  assert.equal(st.since, today.day);
  assert.equal(today.guests, 2);
  assert.equal(today.users, 1);
  assert.equal(today.clan, 1);
  assert.equal(today.hits, 6);
  assert.deepEqual(st.people, { now: 2, before: 0, fresh: 3 });
  const by = Object.fromEntries(st.users.map((u: { name: string }) => [u.name, u]));
  assert.equal(by.member.kind, "clan");
  assert.equal(by.member.days, 1);
  assert.equal(by.plain.kind, "user");
  assert.equal(by.chief.last, null);

  const db = new DatabaseSync(s.file);
  const rows = JSON.stringify(db.prepare("select * from visits").all());
  db.close();
  assert.doesNotMatch(rows, /10\.\d|phone|laptop|desk|tablet/);
});

test("a guest who signs in and then comes from another device is one person", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const member = await s.user("1", "member");
  const chief = await s.user("777", "chief");
  await visit(s, null, "10.1.1.1", "phone");
  await visit(s, member, "10.1.1.1", "phone");
  await visit(s, member, "10.2.2.2", "laptop");
  const today = (await s.call(chief, "GET", "/api/stats?days=7")).json().days.at(-1);
  assert.deepEqual([today.guests, today.clan, today.hits], [0, 1, 3]);
  const last = (await s.call(chief, "GET", "/api/stats?days=1")).json();
  assert.equal(last.visitors.now, 1);
});

test("the last day comes by the hour", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const member = await s.user("1", "member");
  const chief = await s.user("777", "chief");
  await visit(s, null, "10.1.1.1", "phone");
  await visit(s, null, "10.3.3.3", "desk");
  await visit(s, member, "10.3.3.3", "desk");

  const hour = () => new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 13);
  const was = hour();
  const st = (await s.call(chief, "GET", "/api/stats?days=1")).json();
  assert.equal(st.unit, "hour");
  assert.equal(st.days.length, 24);
  assert.ok([was, hour()].includes(st.days.at(-1).day));
  const sum = (k: string) => st.days.reduce((a: number, d: Record<string, number>) => a + d[k], 0);
  assert.deepEqual([sum("guests"), sum("users"), sum("clan")], [1, 0, 1]);
  assert.deepEqual(st.visitors, { now: 2, before: 0 });
  assert.deepEqual(st.people, { now: 1, before: 0, fresh: 2 });
  assert.deepEqual(
    st.users.filter((u: { last: number | null }) => u.last).map((u: { name: string }) => u.name),
    ["member"],
  );
});

test("only admins and developers see the stats", async (t) => {
  const s = await server();
  t.after(() => s.close());
  assert.equal((await s.call(null, "GET", "/api/stats")).statusCode, 401);
  const member = await s.user("1", "member");
  assert.equal((await s.call(member, "GET", "/api/stats")).statusCode, 403);
  const boss = await s.user("2", "boss", ["boss-role"]);
  assert.equal((await s.call(boss, "GET", "/api/stats")).statusCode, 200);
});

test("the first login date stays when the name changes", async (t) => {
  const s = await server();
  t.after(() => s.close());
  await s.user("1", "old");
  const db = new DatabaseSync(s.file);
  const joined = () =>
    db.prepare("select name, joined from users where id = '1'").get() as {
      name: string;
      joined: number;
    };
  const first = joined();
  assert.ok(first.joined > 0);
  await new Promise((r) => setTimeout(r, 5));
  await s.user("1", "new");
  assert.deepEqual({ ...joined() }, { name: "new", joined: first.joined });
  db.close();
});

test("the visits of one person are found without reading everybody's", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const db = new DatabaseSync(s.file);
  const plan = JSON.stringify(
    db.prepare("explain query plan select max(last) from visits where who = ?").all("1"),
  );
  db.close();
  assert.match(plan, /SEARCH visits USING INDEX/);
});
