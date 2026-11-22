import { HocuspocusProvider } from "@hocuspocus/provider";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import { read, type Snap } from "../shared/doc.ts";
import type { Me } from "./auth";

export type Room = { id: string; name: string; map: string; view?: boolean };
export type Change = { name: string; key: string; v: unknown };
export type Peer = { id: string; name: string; avatar: string | null };
export type Status = "wait" | "on" | "off";

const LOCAL = Symbol("local");
const CLAIM = Symbol("claim");
const CLAIM_MS = 15000;
const NAMES = ["meta", "phases", "objs", "lines", "gn", "gc", "z"];
const COLORS = [
  "#ff7a59",
  "#3ddc97",
  "#c77dff",
  "#ffd166",
  "#4cc9f0",
  "#f72585",
  "#90be6d",
  "#f8961e",
];

export const color = (id: string) =>
  COLORS[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length];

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
  for (const z of s.z) f.set(`z\n${z.id}`, z);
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

type Opts = {
  me: Me | null;
  room: Room | null;
  local: { room: string; snap: Snap } | null;
  full: (s: Snap) => void;
  patch: (c: Change[]) => void;
  fail: () => void;
  closed: (why: string) => void;
  lost: (n: number, ids: string[]) => void;
};

type State = {
  id: string;
  view: boolean;
  doc: Y.Doc;
  um: Y.UndoManager;
  mirror: Flat;
  ready: boolean;
};

export function useLive({ me, room, local, full, patch, fail, closed, lost }: Opts) {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [status, setStatus] = useState<Status>("wait");
  const [aw, setAw] = useState<Awareness | null>(null);
  const st = useRef<State | null>(null);
  const cb = useRef({ full, patch, fail, closed, lost });
  const claims = useRef(new Map<string, { ids: string[]; t: number }>());
  useLayoutEffect(() => {
    cb.current = { full, patch, fail, closed, lost };
  });
  const id = room?.id;
  const view = !!room?.view;

  useEffect(() => {
    if (!id || !me) return;
    const doc = new Y.Doc();
    const maps = new Map<unknown, string>(NAMES.map((n) => [doc.getMap(n), n]));
    const um = new Y.UndoManager(
      NAMES.map((n) => doc.getMap(n)),
      {
        trackedOrigins: new Set([LOCAL]),
        captureTimeout: 600,
      },
    );
    const s: State = { id, view, doc, um, mirror: new Map(), ready: false };
    st.current = s;
    doc.on("afterTransaction", (tr) => {
      if (!s.ready || tr.origin === LOCAL) return;
      const out: Change[] = [];
      tr.changed.forEach((keys, type) => {
        const name = maps.get(type);
        if (!name) return;
        keys.forEach((key) => {
          if (key === null) return;
          const v = (type as unknown as Y.Map<unknown>).get(key);
          out.push({ name, key, v });
          if (v === undefined) s.mirror.delete(`${name}\n${key}`);
          else s.mirror.set(`${name}\n${key}`, v);
        });
      });
      if (out.length) cb.current.patch(out);
    });
    const p = new HocuspocusProvider({
      url: `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/collab`,
      name: id,
      document: doc,
      onSynced: () => {
        if (s.ready) return;
        const snap = read(doc);
        s.mirror = flatten(snap);
        s.ready = true;
        cb.current.full(snap);
        setStatus("on");
      },
      onAuthenticationFailed: () => cb.current.fail(),
      onClose: ({ event }) => {
        if (event.reason === "deleted" || event.reason === "removed")
          cb.current.closed(event.reason);
      },
      onStatus: ({ status }) =>
        setStatus(status === "connected" ? (s.ready ? "on" : "wait") : "off"),
    });
    p.setAwarenessField("user", { id: me.id, name: me.name, avatar: me.avatar });
    const a = p.awareness!;
    let seen = "";
    const onAw = () => {
      const list = [...a.getStates().entries()]
        .filter(([c, v]) => c !== doc.clientID && v.user)
        .map(([, v]) => v.user as Peer);
      const key = list.map((u) => u.id).join();
      if (key !== seen) setPeers(list);
      seen = key;
    };
    a.on("change", onAw);
    setAw(a);
    const sq = doc.getMap<number>("sq");
    const cl = claims.current;
    sq.observe((_, tr) => {
      if (!s.ready || tr.origin === CLAIM) return;
      for (const [k, c] of cl) {
        if (Date.now() - c.t > CLAIM_MS) cl.delete(k);
        else if (sq.get(k) !== doc.clientID) {
          cl.delete(k);
          cb.current.lost(Number(k), c.ids);
        }
      }
    });
    return () => {
      s.ready = false;
      st.current = null;
      a.off("change", onAw);
      setAw(null);
      p.destroy();
      um.destroy();
      doc.destroy();
      setPeers([]);
      setStatus("wait");
      cl.clear();
    };
  }, [id, me, view]);

  useLayoutEffect(() => {
    const s = st.current;
    if (!s?.ready || !local || local.room !== s.id) return;
    const ops = diff(s.mirror, flatten(local.snap));
    if (s.view) {
      if (ops.length) cb.current.full(read(s.doc));
    } else push(s.doc, s.mirror, ops);
  }, [local]);

  const claim = useCallback((n: number, ids: string[]) => {
    const s = st.current;
    if (!s?.ready || s.view) return;
    s.doc.transact(() => s.doc.getMap("sq").set(String(n), s.doc.clientID), CLAIM);
    claims.current.set(String(n), { ids, t: Date.now() });
  }, []);
  const undo = useCallback(() => !!st.current?.um.undo(), []);
  const redo = useCallback(() => !!st.current?.um.redo(), []);
  return { peers, status, aw, undo, redo, claim };
}
