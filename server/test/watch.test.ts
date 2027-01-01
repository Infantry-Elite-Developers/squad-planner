import assert from "node:assert/strict";
import { test } from "node:test";
import { discord, server } from "./util.ts";

const ELITE = "1501203782116315197";
const BROTHER = "1482479278909161523";

test("only the two roles get the game watching, clan members and admins do not", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const may = async (sid: string | null) => {
    const r = await s.call(sid, "GET", "/api/watch");
    return [(await s.call(sid, "GET", "/api/me")).json().watch, r.statusCode];
  };
  assert.deepEqual(await may(await s.user("1", "elite", [ELITE])), [true, 200]);
  assert.deepEqual(await may(await s.user("2", "brother", ["x", BROTHER])), [true, 200]);
  assert.deepEqual(await may(await s.user("3", "member", ["squad-role"])), [false, 403]);
  assert.deepEqual(await may(await s.user("777", "boss", ["boss-role"])), [false, 403]);
  assert.deepEqual(await may(await s.user("4", "outsider", null)), [false, 403]);
  assert.deepEqual(await may(null), [undefined, 401]);
});

test("the shapes for reading the game come only with the role and are not cached", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const r = await s.call(await s.user("1", "elite", [ELITE]), "GET", "/api/watch");
  assert.ok(r.json().fonts.regular.glyphs.G);
  assert.ok(r.json().icons.deployable_mortars);
  assert.match(String(r.headers["cache-control"]), /no-store/);
  const no = await s.call(await s.user("3", "member"), "GET", "/api/watch");
  assert.equal(no.json().fonts, undefined);
});

test("a taken role closes the game watching without a new login", async (t) => {
  const s = await server();
  t.after(() => s.close());
  const sid = await s.user("1", "elite", [ELITE]);
  const user = { id: "1", username: "elite", global_name: "elite", avatar: null };
  discord({ nick: null, roles: ["squad-role"], user });
  t.after(() => discord(null));
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 11 * 60 * 1000 });
  assert.equal((await s.call(sid, "GET", "/api/watch")).statusCode, 403);
  assert.equal((await s.call(sid, "GET", "/api/me")).json().watch, false);
});
