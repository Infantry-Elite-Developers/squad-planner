import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import Fastify from "fastify";

const ENV = {
  KICK_CHANNEL: "clan",
  KICK_CLIENT_ID: "id",
  KICK_CLIENT_SECRET: "secret",
  TWITCH_CHANNEL: "clan",
  TWITCH_CLIENT_ID: "id",
  TWITCH_CLIENT_SECRET: "secret",
  TWITCH_PARENT: "site",
  YOUTUBE_API_KEY: undefined,
};
const KICK = ["id.kick.com", "api.kick.com"];
let fresh = 0;

async function site(t: TestContext, answer: (url: URL) => Response | null) {
  const before = { ...process.env };
  const put = (env: Record<string, string | undefined>) => {
    for (const k of Object.keys(ENV))
      if (env[k] === undefined) delete process.env[k];
      else process.env[k] = env[k];
  };
  put(ENV);
  t.after(() => put(before));
  t.mock.method(globalThis, "fetch", (input: URL | string, init?: RequestInit) => {
    const r = answer(new URL(input));
    if (r) return Promise.resolve(r);
    return new Promise<Response>((_, no) =>
      init?.signal?.addEventListener("abort", () => no(new Error("timeout"))),
    );
  });
  t.mock.method(console, "error", () => {});
  const mod = `../stream.ts?${++fresh}`;
  const { streamRoute } = (await import(mod)) as typeof import("../stream.ts");
  const app = Fastify();
  streamRoute(app);
  return async () => (await app.inject("/api/stream")).json();
}

const live = () => Response.json({ data: [{ title: "Эфир", started_at: "2027-01-01T10:00:00Z" }] });

test("a hung Kick does not hide a live Twitch", { timeout: 9000 }, async (t) => {
  const ask = await site(t, (u) => {
    if (KICK.includes(u.hostname)) return null;
    if (u.hostname === "id.twitch.tv") return Response.json({ access_token: "a" });
    return live();
  });
  const r = await ask();
  assert.equal(r.live, true);
  assert.ok(r.twitch);
});

test("a revoked Twitch token is replaced at once", async (t) => {
  let given = 0;
  const ask = await site(t, (u) => {
    if (KICK.includes(u.hostname)) return new Response(null, { status: 500 });
    if (u.hostname === "id.twitch.tv") return Response.json({ access_token: `t${++given}` });
    return given < 2 ? new Response(null, { status: 401 }) : live();
  });
  assert.equal((await ask()).live, true);
  assert.equal(given, 2);
});

test("a revoked Kick token is replaced at once, but only once per check", async (t) => {
  let given = 0;
  const ask = await site(t, (u) => {
    if (u.hostname === "id.kick.com") return Response.json({ access_token: `k${++given}` });
    return new Response(null, { status: 401 });
  });
  assert.equal((await ask()).live, false);
  assert.equal(given, 2);
});
