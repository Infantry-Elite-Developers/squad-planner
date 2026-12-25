import assert from "node:assert/strict";
import { test } from "node:test";
import { server } from "./util.ts";

const KEY = "Орудие {n}";

test("only the listed translator edits the ukrainian text and everyone sees it", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const edits = async () => (await s.call(null, "GET", "/api/uk")).json();
  const save = async (sid: string | null, key: string, value: string) =>
    (await s.call(sid, "POST", "/api/uk", { key, value })).statusCode;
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
  const save = (key: string, value: string) => s.call(sid, "POST", "/api/uk", { key, value });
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
