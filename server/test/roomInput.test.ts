import { HocuspocusProvider, HocuspocusProviderWebsocket } from "@hocuspocus/provider";
import assert from "node:assert/strict";
import { test } from "node:test";
import WebSocket from "ws";
import * as Y from "yjs";
import { read, write } from "../../shared/doc.ts";
import { icon, plan, server } from "./util.ts";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const socket = (port: number, sid: string) => {
  const origin = `http://127.0.0.1:${port}`;
  const Poly = class extends WebSocket {
    constructor(url: string, protocols?: string | string[]) {
      super(url, protocols, { headers: { cookie: `sid=${sid}`, origin } });
    }
  };
  return new HocuspocusProviderWebsocket({
    url: `ws://127.0.0.1:${port}/api/collab`,
    WebSocketPolyfill: Poly,
    maxAttempts: 1,
  });
};

async function join(ws: HocuspocusProviderWebsocket, name: string) {
  const doc = new Y.Doc();
  let done: (v: string) => void = () => undefined;
  const result = new Promise<string>((r) => (done = r));
  const prov = new HocuspocusProvider({
    websocketProvider: ws,
    name,
    document: doc,
    onSynced: () => done("synced"),
    onAuthenticationFailed: ({ reason }) => done(reason),
  });
  prov.attach();
  setTimeout(() => done("timeout"), 2000);
  return { doc, prov, result: await result };
}

test("a room keeps saving and ignores what does not belong to it", async (t) => {
  const s = await server({ debounce: 30 });
  await s.app.listen({ port: 0, host: "127.0.0.1" });
  const port = (s.app.server.address() as { port: number }).port;
  const a = await s.user("1", "author");
  const x = await s.user("3", "stranger", []);
  const made = (
    await s.call(a, "POST", "/api/tactics", { name: "T", plan: plan([icon("a")]), vis: "public" })
  ).json();
  const wa = socket(port, a);
  const wx = socket(port, x);
  const ra = await join(wa, made.id);
  const rx = await join(wx, made.id);
  t.after(async () => {
    for (const r of [ra, rx]) r.prov.destroy();
    for (const w of [wa, wx]) w.destroy();
    await s.close();
  });
  assert.deepEqual([ra.result, rx.result], ["synced", "synced"]);

  ra.doc.getMap("meta").set("l", { bad: 1 });
  ra.doc.getMap("meta").set("p", "bad");
  ra.doc.getMap("objs").set("0:junk", null);
  const next = read(ra.doc);
  next.objs["0"].push(icon("b"));
  write(ra.doc, next);
  ra.doc.getMap("meta").set("l", { bad: 1 });
  await wait(250);
  const saved = (await s.call(a, "GET", `/api/tactics/${made.id}`)).json().plan;
  assert.deepEqual(saved.o.map((o: { id: string }) => o.id).sort(), ["a", "b"]);
  assert.equal(typeof saved.l, "string");

  const seen = (from: typeof ra, to: typeof ra) =>
    to.prov.awareness!.getStates().get(from.doc.clientID) ?? {};
  const drag = { ph: "0", ids: ["a"], dx: 500, dy: 500 };
  rx.prov.setAwarenessField("drag", drag);
  rx.prov.setAwarenessField("cursor", { x: 1, y: 2 });
  rx.prov.setAwarenessField("junk", "x".repeat(1000));
  ra.prov.setAwarenessField("drag", drag);
  await wait(250);
  assert.deepEqual(seen(rx, ra).cursor, { x: 1, y: 2 });
  assert.equal(seen(rx, ra).drag, undefined);
  assert.equal(seen(rx, ra).junk, undefined);
  assert.deepEqual(seen(ra, rx).drag, drag);
  ra.prov.setAwarenessField("drag", { ...drag, ids: ["x".repeat(300000)] });
  await wait(250);
  assert.equal(seen(ra, rx).drag, undefined);

  const bad = await s.call(a, "PATCH", `/api/tactics/${made.id}`, { plan: plan([null as never]) });
  assert.equal(bad.statusCode, 400);
});
