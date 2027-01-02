import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { build } from "../app.ts";
import { server } from "./util.ts";

type Call = { method: string; url: string; body: { embeds: { fields: { value: string }[] }[] } };

async function desk(t: TestContext, answer: (c: Call, n: number) => Promise<Response> | Response) {
  const keep = { ...process.env };
  process.env.REPORT_CHANNEL = "chan";
  process.env.DISCORD_BOT = "bot-token";
  process.env.REPORT_PING = "9";
  const s = await server();
  const dev = await s.user("9", "dev");
  const fake = globalThis.fetch;
  const calls: Call[] = [];
  t.mock.method(globalThis, "fetch", (url: string | URL | Request, init?: RequestInit) => {
    if (!/\/channels\/chan\/messages/.test(String(url))) return fake(url, init);
    const c = { method: init!.method!, url: String(url), body: JSON.parse(String(init!.body)) };
    calls.push(c);
    return Promise.race([
      Promise.resolve(answer(c, calls.length)),
      new Promise<Response>((_, no) =>
        init!.signal?.addEventListener("abort", () => no(new Error("timeout"))),
      ),
    ]);
  });
  t.after(async () => {
    await s.close();
    for (const k of ["REPORT_CHANNEL", "DISCORD_BOT", "REPORT_PING"])
      if (keep[k] === undefined) delete process.env[k];
      else process.env[k] = keep[k];
  });
  return { s, dev, calls };
}

const until = async (ok: () => boolean, ms = 6000) => {
  const end = Date.now() + ms;
  while (!ok() && Date.now() < end) await new Promise((r) => setTimeout(r, 50));
  assert.ok(ok());
};
const good = (n: number) => new Response(JSON.stringify({ id: `m${n}` }));

test("a report is accepted once while discord is down and its card comes later", async (t) => {
  const { s, dev, calls } = await desk(t, (_, n) =>
    n === 1 ? new Response(null, { status: 500 }) : good(n),
  );
  const r = await s.call(null, "POST", "/api/report", { text: "карта не грузится" });
  assert.equal(r.statusCode, 201);
  assert.ok(r.json().key);
  assert.equal((await s.call(dev, "GET", "/api/reports")).json().length, 1);
  await until(() => calls.length === 2);
  assert.deepEqual(
    calls.map((c) => c.method),
    ["POST", "POST"],
  );
});

test("a hung discord does not hold the report or its status", async (t) => {
  const { s, dev } = await desk(t, () => new Promise<Response>(() => {}));
  const at = Date.now();
  const r = await s.call(dev, "POST", "/api/report", { text: "всё висит" });
  assert.equal(r.statusCode, 201);
  const moved = await s.call(dev, "POST", `/api/reports/${r.json().id}/status`, { action: "work" });
  assert.equal(moved.statusCode, 200);
  assert.ok(Date.now() - at < 5000, String(Date.now() - at));
});

test("a card edit refused for a while is repeated with the newest status", async (t) => {
  const { s, dev, calls } = await desk(t, (_, n) =>
    n === 2 ? new Response(null, { status: 429, headers: { "retry-after": "1" } }) : good(n),
  );
  const { id } = (await s.call(dev, "POST", "/api/report", { text: "точки пропали" })).json();
  await s.call(dev, "POST", `/api/reports/${id}/status`, { action: "work" });
  assert.equal(calls.length, 2);
  await until(() => calls.length === 3);
  assert.equal(calls[2].method, "PATCH");
  assert.match(calls[2].body.embeds[0].fields[0].value, /^В работе/);
});

test("a card that was not sent before a restart is sent after it", async (t) => {
  let up = false;
  const { s, dev, calls } = await desk(t, (_, n) =>
    up ? good(n) : new Response(null, { status: 503 }),
  );
  await s.call(dev, "POST", "/api/report", { text: "сайт упал" });
  assert.equal(calls.length, 1);
  up = true;
  const next = await build(s.file, false);
  await next.ready();
  await until(() => calls.length === 2);
  await next.close();
  assert.equal(calls[1].method, "POST");
});
