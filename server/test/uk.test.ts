import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { build } from "../app.ts";
import { server } from "./util.ts";

const KEY = "Орудие {n}";

test("only the listed translator edits the ukrainian text and everyone sees it", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const edits = async () => (await s.call(null, "GET", "/api/uk")).json();
  const save = async (sid: string | null, key: string, value: string) =>
    (await s.call(sid, "POST", "/api/uk", { key, value, done: true })).statusCode;
  const guest = await s.user("555", "translator", null);
  const boss = await s.user("777", "boss", ["boss-role"]);
  assert.equal((await s.call(guest, "GET", "/api/me")).json().translator, true);
  assert.equal((await s.call(boss, "GET", "/api/me")).json().translator, false);

  assert.equal(await save(null, KEY, "Міномет {n}"), 401);
  assert.equal(await save(boss, KEY, "Міномет {n}"), 403);
  assert.deepEqual(await edits(), {});

  assert.equal(await save(guest, KEY, " Міномет {n} "), 204);
  assert.deepEqual(await edits(), { [KEY]: "Міномет {n}" });
  assert.equal(await save(guest, KEY, "Ствол {n}"), 204);
  assert.deepEqual(await edits(), { [KEY]: "Ствол {n}" });
});

test("a broken ukrainian text is refused and an empty one brings the original back", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const sid = await s.user("556", "translator");
  const save = (key: string, value: string) =>
    s.call(sid, "POST", "/api/uk", { key, value, done: true });
  const lost = await save(KEY, "Міномет");
  assert.deepEqual([lost.statusCode, lost.json().error], [400, "vars"]);
  const html = await save(KEY, "<img src=x> {n}");
  assert.deepEqual([html.statusCode, html.json().error], [400, "html"]);
  assert.equal((await save("нет такой строки", "текст")).statusCode, 404);
  assert.equal((await save("__proto__", "текст")).statusCode, 404);
  await save(KEY, "Міномет {n}");
  assert.equal((await save(KEY, "")).statusCode, 204);
  assert.deepEqual((await s.call(null, "GET", "/api/uk")).json(), {});
});

test("a string marked as done stays marked even when the draft was fine", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const sid = await s.user("555", "translator");
  const other = await s.user("1", "member");
  const save = (value: string, done: boolean) =>
    s.call(sid, "POST", "/api/uk", { key: KEY, value, done });
  const work = async () => (await s.call(sid, "GET", "/api/uk/work")).json();
  const edits = async () => (await s.call(null, "GET", "/api/uk")).json();
  assert.equal((await s.call(null, "GET", "/api/uk/work")).statusCode, 401);
  assert.equal((await s.call(other, "GET", "/api/uk/work")).statusCode, 403);

  await save("Гармата {n}", true);
  assert.deepEqual(await work(), { [KEY]: { value: "Гармата {n}", done: true } });
  assert.deepEqual(await edits(), {});
  await save("Гармата {n}", false);
  assert.deepEqual(await work(), {});

  await save("Міномет {n}", true);
  await save("Міномет {n}", false);
  assert.deepEqual(await work(), { [KEY]: { value: "Міномет {n}", done: false } });
  assert.deepEqual(await edits(), { [KEY]: "Міномет {n}" });
});

test("a text approved as it was gives way when the file gets a newer one", async (t) => {
  const s = await server();
  let next: Awaited<ReturnType<typeof build>> | undefined;
  t.after(async () => {
    await next?.close();
    await s.close();
  });
  const sid = await s.user("555", "translator");
  const mine = "Орудие";
  const save = (key: string, value: string) =>
    s.call(sid, "POST", "/api/uk", { key, value, done: true });
  await save(KEY, "Гармата {n}");
  await save(mine, "Моя гармата");
  const was = new DatabaseSync(s.file);
  const old = was.prepare("select * from uk where key = ?").get(KEY) as Record<string, unknown>;
  assert.equal(old.base, old.value);
  was.prepare("update uk set value = ?, base = ? where key = ?").run("Стара {n}", "Стара {n}", KEY);
  was.close();

  next = await build(s.file, false);
  const shown = (await next.inject({ url: "/api/uk" })).json();
  assert.deepEqual(shown, { [mine]: "Моя гармата" });
  const work = (await next.inject({ url: "/api/uk/work", cookies: { sid } })).json();
  assert.deepEqual(Object.keys(work), [mine]);
});
