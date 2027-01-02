import { HocuspocusProvider, HocuspocusProviderWebsocket } from "@hocuspocus/provider";
import assert from "node:assert/strict";
import { test } from "node:test";
import WebSocket from "ws";
import * as Y from "yjs";
import { discord, plan, server } from "./util.ts";
import { DatabaseSync } from "node:sqlite";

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

test("an open connection follows the current roles and ends with the session", async (t) => {
  const s = await server({ every: 60 });
  await s.app.listen({ port: 0, host: "127.0.0.1" });
  const port = (s.app.server.address() as { port: number }).port;
  const a = await s.user("1", "author");
  const m = await s.user("2", "mate");
  const ws = socket(port, m);
  const provs: HocuspocusProvider[] = [];
  t.after(async () => {
    provs.forEach((p) => p.destroy());
    ws.destroy();
    discord(null);
    await s.close();
  });
  const make = async () =>
    (await s.call(a, "POST", "/api/tactics", { name: "C", plan: plan(), vis: "clan" })).json().id;
  const first = await join(ws, await make());
  provs.push(first.prov);
  assert.equal(first.result, "synced");

  discord({ nick: null, roles: [], user: { id: "2", username: "mate", avatar: null } });
  const db = new DatabaseSync(s.file);
  db.prepare("update sessions set checked = 0 where id = ?").run(m);
  db.close();
  await wait(200);
  const second = await join(ws, await make());
  provs.push(second.prov);
  assert.equal(second.result, "forbidden");

  const base = `http://127.0.0.1:${port}`;
  const events = await fetch(`${base}/api/events`, { headers: { cookie: `sid=${m}` } });
  assert.equal(events.status, 200);
  const ended = events.text().then(() => "ended");
  const closed = new Promise<string>((r) => ws.on("close", () => r("closed")));
  await s.call(m, "POST", "/api/auth/logout");
  const late = () => wait(1500).then(() => "still open");
  assert.equal(await Promise.race([closed, late()]), "closed");
  assert.equal(await Promise.race([ended, late()]), "ended");
});
