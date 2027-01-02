import assert from "node:assert/strict";
import { test } from "node:test";
import { plan, server } from "./util.ts";

test("restoring from the trash counts against the limit of tactics", async (t) => {
  const s = await server({ mine: 2 });
  t.after(s.close);
  const a = await s.user("1", "a");
  const add = async () =>
    (await s.call(a, "POST", "/api/tactics", { name: "T", plan: plan() })).json().id;
  const old = await add();
  await s.call(a, "DELETE", `/api/tactics/${old}`);
  const spare = await add();
  await add();
  const back = await s.call(a, "POST", `/api/tactics/${old}/restore`);
  assert.equal(back.statusCode, 403);
  assert.equal(back.json().error, "too many tactics");
  await s.call(a, "DELETE", `/api/tactics/${spare}`);
  assert.equal((await s.call(a, "POST", `/api/tactics/${old}/restore`)).statusCode, 200);
});
