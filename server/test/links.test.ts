import assert from "node:assert/strict";
import { test } from "node:test";
import { plan, server } from "./util.ts";

test("a tactic has one editor link, and the author can turn it off", async (t) => {
  const s = await server();
  t.after(s.close);
  const a = await s.user("1", "author");
  const f = await s.user("2", "friend");
  const made = (await s.call(a, "POST", "/api/tactics", { name: "T", plan: plan() })).json();
  const path = `/api/tactics/${made.id}/link`;
  const one = (await s.call(a, "POST", path)).json();
  const two = (await s.call(a, "POST", path)).json();
  assert.equal(two.token, one.token);
  assert.ok(two.expires >= one.expires);
  assert.equal((await s.call(f, "GET", `/api/links/${one.token}`)).statusCode, 200);
  assert.equal((await s.call(f, "DELETE", path)).statusCode, 403);
  assert.equal((await s.call(a, "DELETE", path)).statusCode, 204);
  assert.equal((await s.call(f, "GET", `/api/links/${one.token}`)).statusCode, 404);
  assert.equal((await s.call(f, "POST", `/api/links/${one.token}/accept`)).statusCode, 404);
  assert.notEqual((await s.call(a, "POST", path)).json().token, one.token);
});
