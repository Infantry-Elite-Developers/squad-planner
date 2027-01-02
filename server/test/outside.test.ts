import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { faces } from "../auth.ts";
import { open } from "../db.ts";
import { server } from "./util.ts";

test("when discord asks to slow down the server waits instead of asking on every request", async (t) => {
  const s = await server();
  t.after(s.close);
  const sid = await s.user("1", "player");
  const other = await s.user("2", "other");
  const db = new DatabaseSync(s.file);
  db.exec("update sessions set checked = 0");
  db.close();
  let calls = 0;
  const mock = t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return new Response(null, { status: 429, headers: { "retry-after": "40" } });
  });
  for (let i = 0; i < 10; i++)
    for (const who of [sid, other])
      assert.equal((await s.call(who, "GET", "/api/tactics")).statusCode, 503);
  assert.equal(calls, 1);
  mock.mock.mockImplementation(async () =>
    Response.json({ nick: null, roles: ["squad-role"], user: { username: "p", avatar: null } }),
  );
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 41_000 });
  assert.equal((await s.call(sid, "GET", "/api/tactics")).statusCode, 200);
});

test("the live stream is looked up once a minute whatever host the visitor names", async (t) => {
  const keys = ["YOUTUBE_API_KEY", "YOUTUBE_CHANNEL_ID"];
  const before = keys.map((k) => [k, process.env[k]] as const);
  t.after(() => {
    for (const [k, v] of before)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  });
  process.env.YOUTUBE_API_KEY = "key";
  process.env.YOUTUBE_CHANNEL_ID = "UCclan";
  const s = await server();
  t.after(s.close);
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (u: URL | string) => {
    if (String(u).includes("playlistItems")) calls++;
    return Response.json({ items: [] });
  });
  await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      s.app.inject({ url: "/api/stream", headers: { "x-forwarded-host": `h${i}.example` } }),
    ),
  );
  assert.equal(calls, 1);
});

test("visitors who ask for the credits together share one discord request", async (t) => {
  const bot = process.env.DISCORD_BOT;
  t.after(() => {
    if (bot === undefined) delete process.env.DISCORD_BOT;
    else process.env.DISCORD_BOT = bot;
  });
  process.env.DISCORD_BOT = "bot";
  const db = open(":memory:");
  t.after(() => db.close());
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return Response.json({ nick: "Slon", roles: [], user: { username: "slon", avatar: null } });
  });
  const seen = new Map();
  const all = await Promise.all(Array.from({ length: 10 }, () => faces(db, ["42"], seen)));
  assert.equal(calls, 1);
  assert.ok(all.every((r) => r["42"].name === "Slon"));
});
