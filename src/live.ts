import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Awareness } from "y-protocols/awareness";
import type { Snap } from "../shared/doc.ts";
import type { Me } from "./auth";
import type { Mark } from "./history";
import type { Conn, Hooks } from "./room";
import { checkUpdate } from "./update";

export type Room = { id: string; name: string; map: string; view?: boolean };

const ROOM = "sqp:room";

export function readRoom(): Room | null {
  try {
    const r = JSON.parse(sessionStorage.getItem(ROOM) ?? "null");
    return r && typeof r.id === "string" && typeof r.name === "string" && typeof r.map === "string"
      ? { id: r.id, name: r.name, map: r.map, view: !!r.view }
      : null;
  } catch {
    return null;
  }
}

export function saveRoom(r: Room | null) {
  try {
    if (r) sessionStorage.setItem(ROOM, JSON.stringify(r));
    else sessionStorage.removeItem(ROOM);
  } catch {
    return;
  }
}
export type Change = { name: string; key: string; v: unknown };
export type Peer = { id: string; name: string; avatar: string | null };
export type Status = "wait" | "on" | "off";

export { color } from "./colors";

type Opts = {
  me: Me | null;
  room: Room | null;
  local: { room: string; snap: Snap } | null;
  mark: () => Mark;
  full: (s: Snap) => void;
  patch: (c: Change[]) => void;
  fail: () => void;
  closed: (why: string) => void;
  lost: (n: number, ids: string[]) => void;
  shared: () => void;
};

export function useLive({ me, room, local, mark, full, patch, fail, closed, lost, shared }: Opts) {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [status, setStatus] = useState<Status>("wait");
  const [aw, setAw] = useState<Awareness | null>(null);
  const conn = useRef<Conn | null>(null);
  const cb = useRef<Hooks>({
    full,
    patch,
    fail,
    closed,
    lost,
    shared,
    peers: setPeers,
    status: setStatus,
    synced: checkUpdate,
  });
  useLayoutEffect(() => {
    Object.assign(cb.current, { full, patch, fail, closed, lost, shared });
  });
  const id = room?.id;
  const view = !!room?.view;

  useEffect(() => {
    if (!id || !me) return;
    let gone = false;
    let c: Conn | null = null;
    import("./room")
      .then(({ connect }) => {
        if (gone) return;
        c = connect(id, me, view, cb);
        conn.current = c;
        setAw(c.aw);
      })
      .catch(checkUpdate);
    return () => {
      gone = true;
      c?.destroy();
      if (conn.current === c) conn.current = null;
      setAw(null);
      setPeers([]);
      setStatus("wait");
    };
  }, [id, me, view]);

  const how = useRef(mark);
  how.current = mark;
  useLayoutEffect(() => {
    const c = conn.current;
    if (c && local && local.room === c.id) c.local(local.snap, how.current());
  }, [local]);

  const claim = useCallback((n: number, ids: string[]) => conn.current?.claim(n, ids), []);
  const undo = useCallback(() => conn.current?.undo() ?? null, []);
  const redo = useCallback(() => conn.current?.redo() ?? null, []);
  return { peers, status, aw, undo, redo, claim };
}
