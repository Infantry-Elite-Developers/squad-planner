import assert from "node:assert/strict";
import { test } from "node:test";
import { plan, server } from "./util.ts";

test("only the author sees who is invited and has not answered yet", async (t) => {
  const s = await server();
  t.after(s.close);
  const a = await s.user("1", "author");
  const x = await s.user("3", "stranger", []);
  await s.user("2", "friend");
  const made = (
    await s.call(a, "POST", "/api/tactics", { name: "T", plan: plan(), vis: "public" })
  ).json();
  const url = `/api/tactics/${made.id}`;
  await s.call(a, "POST", `${url}/invites/2`);
  const list = "/api/tactics?scope=public";
  assert.equal((await s.call(a, "GET", list)).json()[0].invited.length, 1);
  assert.equal((await s.call(a, "GET", url)).json().invited.length, 1);
  assert.deepEqual((await s.call(x, "GET", list)).json()[0].invited, []);
  assert.deepEqual((await s.call(x, "GET", url)).json().invited, []);
});
