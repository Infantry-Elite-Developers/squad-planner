import { HocuspocusProvider, HocuspocusProviderWebsocket } from "@hocuspocus/provider";
import assert from "node:assert/strict";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import WebSocket from "ws";
import * as Y from "yjs";
import { read, write } from "../../shared/doc.ts";
import { icon, plan, server } from "./util.ts";
import { open, type Plan } from "../db.ts";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("online editor limits connections per account and frees a slot on close", async (t) => {
  const s = await server();
  const origin = await s.app.listen({ port: 0, host: "127.0.0.1" });
  const first = await s.user("1", "author");
  const second = await s.user("1", "author");
  const sockets: WebSocket[] = [];
  t.after(async () => {
    sockets.forEach((socket) => socket.terminate());
    await s.close();
  });
  const connect = (sid: string) => {
    const socket = new WebSocket(origin.replace(/^http/, "ws") + "/api/collab", {
      headers: { cookie: `sid=${sid}`, origin },
    });
    sockets.push(socket);
    return socket;
  };
  for (let i = 0; i < 8; i++) await once(connect(first), "open");
  assert.equal((await once(connect(second), "close"))[0], 1013);
  const closed = once(sockets[0], "close");
  sockets[0].close();
  await closed;
  await once(connect(second), "open");
});

test("room saves count document bytes and only charge for growth", () => {
  const db = open(":memory:");
  try {
    db.saveUser({ id: "1", name: "author", avatar: null });
    const original: Plan = { v: 1, m: "map", l: "layer", o: [], d: [] };
    const { id } = db.add("Room", original, "1");
    const cap = db.usage("1") + 32;
    const fits = (growth: number) => db.makeRoom("1", growth, cap);
    const state = new Uint8Array(32);
    assert.equal(db.saveDoc(id, state, original, "1", fits), true);
    const changed = { ...original, o: ["updated"] };
    assert.equal(db.saveDoc(id, new Uint8Array(64), changed, "1", fits), false);
    assert.deepEqual(db.get(id)?.plan, original);
    assert.deepEqual(db.doc(id), state);
    assert.equal(db.saveDoc(id, new Uint8Array(4), changed, "1", fits), true);
    assert.ok(db.usage("1") <= cap);
  } finally {
    db.close();
  }
});

async function room(
  port: number,
  sid: string,
  name: string,
  once = false,
  origin = `http://127.0.0.1:${port}`,
) {
  const doc = new Y.Doc();
  const Poly = class extends WebSocket {
    constructor(url: string, protocols?: string | string[]) {
      super(url, protocols, { headers: { cookie: `sid=${sid}`, origin } });
    }
  };
  const ws = new HocuspocusProviderWebsocket({
    url: `ws://127.0.0.1:${port}/api/collab`,
    WebSocketPolyfill: Poly,
    maxAttempts: once ? 1 : 0,
  });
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
  setTimeout(() => done("timeout"), 3000);
  return { doc, prov, ws, result: await result };
}

test("a full room closes with a quota warning and keeps the saved tactic", async () => {
  const s = await server({ debounce: 40, limits: { clan: 8192 } });
  await s.app.listen({ port: 0, host: "127.0.0.1" });
  const port = (s.app.server.address() as { port: number }).port;
  const sid = await s.user("1", "author");
  const original = plan([icon("saved")]);
  const tactic = (
    await s.call(sid, "POST", "/api/tactics", { name: "Room", plan: original })
  ).json();
  const r = await room(port, sid, tactic.id, true);
  try {
    assert.equal(r.result, "synced");
    const closed = new Promise<string>(
      (resolve) => (r.prov.configuration.onClose = ({ event }) => resolve(event.reason)),
    );
    const next = read(r.doc);
    next.objs["0"].push(icon("x".repeat(9000)));
    write(r.doc, next);
    assert.equal(await Promise.race([closed, wait(3000).then(() => "timeout")]), "quota");
    const saved = (await s.call(sid, "GET", `/api/tactics/${tactic.id}`)).json();
    assert.deepEqual(saved.plan, original);
  } finally {
    r.prov.destroy();
    r.ws.destroy();
    await s.close();
  }
});

test("live rooms", async (t) => {
  const s = await server({ debounce: 60000, every: 100 });
  await s.app.listen({ port: 0, host: "127.0.0.1" });
  const port = (s.app.server.address() as { port: number }).port;
  const a = await s.user("1", "author");
  const f = await s.user("2", "friend");
  const x = await s.user("3", "stranger");
  const tac = (
    await s.call(a, "POST", "/api/tactics", {
      name: "Live",
      plan: plan([icon("a")]),
    })
  ).json();
  await s.call(a, "PUT", `/api/tactics/${tac.id}/editors/2`);
  const ra = await room(port, a, tac.id);
  const rf = await room(port, f, tac.id);
  const rx = await room(port, x, tac.id, true);
  const evil = await room(port, a, tac.id, true, "https://evil.com");
  const all = [ra, rf, rx, evil];

  await t.test("editors join, strangers and other sites do not", () => {
    assert.equal(ra.result, "synced");
    assert.equal(rf.result, "synced");
    assert.equal(rx.result, "forbidden");
    assert.notEqual(evil.result, "synced");
  });

  await t.test("a room starts from the saved plan", () => {
    assert.deepEqual(
      read(ra.doc).objs["0"].map((o) => o.id),
      ["a"],
    );
  });

  await t.test("changes from two people merge", async () => {
    const sa = read(ra.doc);
    sa.objs["0"] = [...sa.objs["0"], icon("b", 200, 200)];
    write(ra.doc, sa);
    const sf = read(rf.doc);
    sf.lines["0"] = [{ id: "l", kind: "arrow", side: "blue", mv: "inf", pts: [] } as never];
    write(rf.doc, sf);
    await wait(300);
    for (const r of [ra, rf]) {
      assert.deepEqual(
        read(r.doc)
          .objs["0"].map((o) => o.id)
          .sort(),
        ["a", "b"],
      );
      assert.equal(read(r.doc).lines["0"].length, 1);
    }
  });

  await t.test("hex owners set by two people merge", async () => {
    const sa = read(ra.doc);
    write(ra.doc, { ...sa, hx: { ...sa.hx, "5": 2 } });
    const sf = read(rf.doc);
    write(rf.doc, { ...sf, hx: { ...sf.hx, "7": 1 } });
    await wait(300);
    for (const r of [ra, rf]) assert.deepEqual(read(r.doc).hx, { "5": 2, "7": 1 });
  });

  await t.test("guns and targets set by two people merge", async () => {
    const gun = { id: "g1", n: 1, x: 100, y: 100, w: "mortar", c: "#ff4fd8" };
    const mark = { id: "t1", n: 1, x: 300, y: 100, name: "warehouse" };
    write(ra.doc, { ...read(ra.doc), mg: [gun] });
    write(rf.doc, { ...read(rf.doc), mt: [mark] });
    await wait(300);
    for (const r of [ra, rf]) {
      assert.deepEqual(read(r.doc).mg, [gun]);
      assert.deepEqual(read(r.doc).mt, [mark]);
    }
  });

  await t.test("cursor names come from the session, not the client", async () => {
    rf.prov.setAwarenessField("user", {
      id: "1",
      name: "Fake author",
      avatar: "http://evil",
    });
    await wait(300);
    const seen = [...ra.prov.awareness!.getStates().values()].map((v) => v.user?.name);
    assert.ok(seen.includes("friend"));
    assert.ok(!seen.includes("Fake author"));
  });

  await t.test("a ping reaches others only with a real place and color", async () => {
    const seen = () =>
      [...ra.prov.awareness!.getStates().values()]
        .filter((v) => v.user?.name === "friend")
        .map((v) => v.ping);
    const good = { x: 10, y: 20, color: "#3d7bf2", ph: "0", t: 1 };
    rf.prov.setAwarenessField("ping", good);
    await wait(300);
    assert.deepEqual(seen(), [good]);
    for (const bad of [{ color: "red" }, { x: "10" }, { y: null }, { ph: 0 }]) {
      rf.prov.setAwarenessField("ping", { ...good, t: 2, ...bad });
      await wait(300);
      assert.deepEqual(seen(), [null], JSON.stringify(bad));
    }
  });

  await t.test("a removed editor can not come back", async () => {
    await s.call(a, "DELETE", `/api/tactics/${tac.id}/editors/2`);
    await wait(200);
    const again = await room(port, f, tac.id, true);
    all.push(again);
    assert.equal(again.result, "forbidden");
  });

  await t.test("anyone can watch a published tactic but not change it", async () => {
    await s.call(a, "PATCH", `/api/tactics/${tac.id}`, { vis: "public" });
    const watch = await room(port, x, tac.id, true);
    all.push(watch);
    assert.equal(watch.result, "synced");
    const sw = read(watch.doc);
    sw.objs["0"] = [...sw.objs["0"], icon("spam")];
    write(watch.doc, sw);
    await wait(300);
    assert.ok(!read(ra.doc).objs["0"].some((o) => o.id === "spam"));
  });

  await t.test("hiding a tactic drops its watchers", async () => {
    const watch = all[all.length - 1];
    await s.call(a, "PATCH", `/api/tactics/${tac.id}`, { vis: "private" });
    await wait(200);
    const sa = read(ra.doc);
    sa.objs["0"] = [...sa.objs["0"], icon("secret")];
    write(ra.doc, sa);
    await wait(300);
    assert.ok(!read(watch.doc).objs["0"].some((o) => o.id === "secret"));
  });

  await t.test("losing the clan role closes a clan tactic", async () => {
    await s.call(a, "PATCH", `/api/tactics/${tac.id}`, { vis: "clan" });
    const m = await s.user("4", "medic");
    const rm = await room(port, m, tac.id, true);
    all.push(rm);
    assert.equal(rm.result, "synced");
    const db = new DatabaseSync(s.file);
    db.prepare("update sessions set checked = 0 where user = ?").run("4");
    db.close();
    await wait(400);
    const sa = read(ra.doc);
    sa.objs["0"] = [...sa.objs["0"], icon("after")];
    write(ra.doc, sa);
    await wait(300);
    assert.ok(!read(rm.doc).objs["0"].some((o) => o.id === "after"));
  });

  await t.test("pending changes are saved when the server stops", async () => {
    for (let i = 0; i < 40 && !ra.prov.isSynced; i++) await wait(100);
    const sa = read(ra.doc);
    sa.objs["0"] = [...sa.objs["0"], icon("late")];
    write(ra.doc, sa);
    await wait(300);
    for (const r of all) {
      r.prov.destroy();
      r.ws.destroy();
    }
    await s.app.close();
    const db = new DatabaseSync(s.file);
    const row = db.prepare("select plan from tactics").get() as {
      plan: string;
    };
    db.close();
    const ids = JSON.parse(row.plan).o.map((o: { id: string }) => o.id);
    assert.ok(ids.includes("late"));
    assert.deepEqual(JSON.parse(row.plan).hx, { "5": 2, "7": 1 });
    assert.equal(JSON.parse(row.plan).mg[0].w, "mortar");
    assert.equal(JSON.parse(row.plan).mt[0].name, "warehouse");
  });

  await s.close().catch(() => undefined);
});

test("overwriting a tactic that is open online keeps the online work in the history", async () => {
  const s = await server({ debounce: 60000 });
  await s.app.listen({ port: 0, host: "127.0.0.1" });
  const port = (s.app.server.address() as { port: number }).port;
  const a = await s.user("1", "author");
  const f = await s.user("2", "friend");
  const t = (
    await s.call(a, "POST", "/api/tactics", { name: "T", plan: plan([icon("first")]) })
  ).json();
  const url = `/api/tactics/${t.id}`;
  await s.call(a, "PUT", `${url}/editors/2`);
  const r = await room(port, f, t.id);
  const ids = (o: { id: string }[]) => o.map((i) => i.id).sort();
  const history = async () => {
    const list = (await s.call(a, "GET", `${url}/versions`)).json() as { id: number }[];
    const db = new DatabaseSync(s.file, { readOnly: true });
    const rows = list.map(
      (v) =>
        JSON.parse(
          (db.prepare("select plan from versions where id = ?").get(v.id) as { plan: string }).plan,
        ).o,
    );
    db.close();
    return rows.map(ids);
  };
  try {
    const next = read(r.doc);
    next.objs["0"].push(icon("online"));
    write(r.doc, next);
    await wait(150);
    const res = await s.call(a, "PATCH", url, { plan: plan([icon("mine")]) });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(ids(res.json().plan.o), ["mine"]);
    await wait(150);
    assert.deepEqual(ids(read(r.doc).objs["0"]), ["mine"]);
    const before = await history();
    assert.ok(before.some((v) => v.join() === "first,online"));

    const again = read(r.doc);
    again.objs["0"].push(icon("later"));
    write(r.doc, again);
    await wait(150);
    const vid = (await s.call(a, "GET", `${url}/versions`))
      .json()
      .map((v: { id: number }) => v.id)
      .sort((x: number, y: number) => x - y)[0];
    assert.equal((await s.call(a, "POST", `${url}/versions/${vid}/restore`)).statusCode, 200);
    assert.ok((await history()).some((v) => v.join() === "later,mine"));
    const db = new DatabaseSync(s.file, { readOnly: true });
    const by = db.prepare("select editor, plan from versions").all() as Record<string, string>[];
    db.close();
    assert.equal(by.find((v) => v.plan.includes('"online"'))?.editor, "2");
  } finally {
    r.prov.destroy();
    r.ws.destroy();
    await s.close();
  }
});

test("a phone that slept through an overwrite does not bring the old objects back", async (t) => {
  const s = await server({ debounce: 20 });
  const phones: Awaited<ReturnType<typeof room>>[] = [];
  t.after(async () => {
    for (const r of phones) {
      r.prov.destroy();
      r.ws.destroy();
    }
    await s.close();
  });
  await s.app.listen({ port: 0, host: "127.0.0.1" });
  const port = (s.app.server.address() as { port: number }).port;
  const a = await s.user("1", "author");
  const ids = (o: { id: string }[]) => o.map((i) => i.id).sort();
  for (const drew of [true, false]) {
    const made = (
      await s.call(a, "POST", "/api/tactics", {
        name: "T",
        plan: plan([icon("good"), icon("junk")]),
      })
    ).json();
    const r = await room(port, a, made.id);
    phones.push(r);
    if (drew) {
      const next = read(r.doc);
      next.objs["0"].push(icon("drawn"));
      write(r.doc, next);
    }
    await wait(120);
    r.ws.disconnect();
    await wait(200);
    await s.call(a, "PATCH", `/api/tactics/${made.id}`, {
      plan: plan([icon("good", 500, 500), icon("new")]),
    });
    await r.ws.connect();
    await wait(400);
    const saved = (await s.call(a, "GET", `/api/tactics/${made.id}`)).json().plan.o;
    assert.deepEqual(ids(saved), ["good", "new"]);
    assert.equal(saved.find((o: { id: string }) => o.id === "good").x, 500);
    assert.deepEqual(ids(read(r.doc).objs["0"]), ["good", "new"]);
  }
});
