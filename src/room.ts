import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";
import { read, type Snap } from "../shared/doc.ts";
import type { Me } from "./auth";
import { share } from "./colors";
import type { Change, Peer, Status } from "./live";
import { dropUnsent, keepUnsent, readUnsent } from "./unsent";

const LOCAL = Symbol("local");
const CLAIM = Symbol("claim");
const CLAIM_MS = 15000;
const UNSENT_MS = 300;
const NAMES = ["meta", "phases", "objs", "lines", "gn", "gc", "z", "hx", "mg", "mt"];

type Flat = Map<string, unknown>;

function flatten(s: Snap): Flat {
  const f: Flat = new Map();
  const put = (name: string, rec: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(rec)) f.set(`${name}\n${k}`, v);
  };
  put("meta", { l: s.l, u: s.u, p: s.p, t: s.t ?? null });
  put("phases", Object.fromEntries(s.phases.map((p, i) => [p.id, { n: p.name, o: i }])));
  for (const [name, rec] of [
    ["objs", s.objs],
    ["lines", s.lines],
  ] as const)
    for (const [ph, list] of Object.entries(rec))
      for (const o of list) f.set(`${name}\n${ph}:${o.id}`, o);
  put("gn", s.gn);
  put("gc", s.gc);
  for (const name of ["z", "mg", "mt", "ls"] as const)
    for (const o of s[name] ?? []) f.set(`${name}\n${o.id}`, o);
  put("hx", s.hx ?? {});
  return f;
}

const same = (a: unknown, b: unknown) =>
  a === b || (a !== undefined && JSON.stringify(a) === JSON.stringify(b));

function diff(mirror: Flat, cur: Flat) {
  const ops: [string, unknown][] = [];
  for (const [k, v] of cur) if (!same(mirror.get(k), v)) ops.push([k, v]);
  for (const k of mirror.keys()) if (!cur.has(k)) ops.push([k, undefined]);
  return ops;
}

function push(doc: Y.Doc, mirror: Flat, ops: [string, unknown][]) {
  if (!ops.length) return;
  doc.transact(() => {
    for (const [k, v] of ops) {
      const [name, key] = k.split("\n");
      const m = doc.getMap(name);
      if (v === undefined) {
        m.delete(key);
        mirror.delete(k);
      } else {
        m.set(key, v);
        mirror.set(k, v);
      }
    }
  }, LOCAL);
}

export type Hooks = {
  full: (s: Snap) => void;
  patch: (c: Change[]) => void;
  fail: () => void;
  closed: (why: string) => void;
  lost: (n: number, ids: string[]) => void;
  peers: (p: Peer[]) => void;
  status: (s: Status) => void;
  synced: () => void;
};

export function connect(id: string, me: Me, view: boolean, cb: { current: Hooks }) {
  const doc = new Y.Doc();
  const maps = new Map<unknown, string>([...NAMES, "ls"].map((n) => [doc.getMap(n), n]));
  const um = new Y.UndoManager(
    NAMES.map((n) => doc.getMap(n)),
    { trackedOrigins: new Set([LOCAL]), captureTimeout: 600 },
  );
  let mirror: Flat = new Map();
  let ready = false;
  let dropped = "";
  const claims = new Map<string, { ids: string[]; t: number }>();

  doc.on("afterTransaction", (tr) => {
    if (!ready || tr.origin === LOCAL) return;
    const out: Change[] = [];
    tr.changed.forEach((keys, type) => {
      const name = maps.get(type);
      if (!name) return;
      keys.forEach((key) => {
        if (key === null) return;
        const v = (type as unknown as Y.Map<unknown>).get(key);
        out.push({ name, key, v });
        if (v === undefined) mirror.delete(`${name}\n${key}`);
        else mirror.set(`${name}\n${key}`, v);
      });
    });
    if (out.length) cb.current.patch(out);
  });

  const start = () => {
    const snap = read(doc);
    mirror = flatten(snap);
    ready = true;
    cb.current.full(snap);
  };
  const unsent = view ? null : readUnsent(id, me.id);
  if (unsent) {
    try {
      Y.applyUpdate(doc, unsent);
      start();
    } catch {
      dropUnsent();
    }
  }
  let online = false;
  let timer = 0;
  const keep = () => {
    if (ready && !view) keepUnsent(id, me.id, Y.encodeStateAsUpdate(doc));
  };
  const onHide = () => {
    if (p.hasUnsyncedChanges || !online) keep();
  };

  const p = new HocuspocusProvider({
    url: `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/collab`,
    name: id,
    document: doc,
    onSynced: () => {
      cb.current.synced();
      if (ready) return;
      start();
      cb.current.status("on");
    },
    onUnsyncedChanges: ({ number }) => {
      clearTimeout(timer);
      if (number) timer = window.setTimeout(keep, UNSENT_MS);
      else dropUnsent();
    },
    onAuthenticationFailed: () => cb.current.fail(),
    onClose: ({ event }) => {
      if (["deleted", "removed", "hidden", "quota"].includes(event.reason))
        cb.current.closed(event.reason);
      if (event.reason === "denied") cb.current.fail();
    },
    onStatus: ({ status }) => {
      online = status === "connected";
      cb.current.status(online ? (ready ? "on" : "wait") : "off");
    },
  });
  addEventListener("pagehide", onHide);
  p.setAwarenessField("user", { id: me.id, name: me.name, avatar: me.avatar });
  const aw = p.awareness!;
  let seen = "";
  const onAw = () => {
    share([...aw.getStates().values()].flatMap((v) => (v.user ? [(v.user as Peer).id] : [])));
    const list = [...aw.getStates().entries()]
      .filter(([c, v]) => c !== doc.clientID && v.user)
      .map(([, v]) => v.user as Peer);
    const key = list.map((u) => u.id).join();
    if (key !== seen) cb.current.peers(list);
    seen = key;
  };
  aw.on("change", onAw);

  const sq = doc.getMap<number>("sq");
  sq.observe((_, tr) => {
    if (!ready || tr.origin === CLAIM) return;
    for (const [k, c] of claims) {
      if (Date.now() - c.t > CLAIM_MS) claims.delete(k);
      else if (sq.get(k) !== doc.clientID) {
        claims.delete(k);
        cb.current.lost(Number(k), c.ids);
      }
    }
  });

  return {
    id,
    aw,
    local(snap: Snap) {
      if (!ready) return;
      const ops = diff(mirror, flatten(snap));
      if (view) {
        const key = ops.length ? JSON.stringify(ops) : "";
        const again = key === dropped;
        dropped = key;
        if (!again) cb.current.full(read(doc));
      } else push(doc, mirror, ops);
    },
    claim(n: number, ids: string[]) {
      if (!ready || view) return;
      doc.transact(() => sq.set(String(n), doc.clientID), CLAIM);
      claims.set(String(n), { ids, t: Date.now() });
    },
    undo: () => !!um.undo(),
    redo: () => !!um.redo(),
    destroy() {
      ready = false;
      clearTimeout(timer);
      removeEventListener("pagehide", onHide);
      dropUnsent();
      aw.off("change", onAw);
      p.destroy();
      um.destroy();
      doc.destroy();
      claims.clear();
    },
  };
}

export type Conn = ReturnType<typeof connect>;
