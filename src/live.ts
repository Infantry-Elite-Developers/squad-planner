import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Awareness } from "y-protocols/awareness";
import type { Snap } from "../shared/doc.ts";
import type { Me } from "./auth";
import type { Conn, Hooks } from "./room";
import { checkUpdate } from "./update";

export type Room = { id: string; name: string; map: string; view?: boolean };

const ROOM = "sqp:room";
const TRIES = 3;
const RETRY_MS = 2000;

const loadRoom = (left = TRIES): Promise<typeof import("./room")> =>
  import("./room").catch((e) => {
    checkUpdate();
    if (!left) throw e;
    return new Promise((ok) => setTimeout(ok, RETRY_MS)).then(() => loadRoom(left - 1));
  });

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
  full: (s: Snap) => void;
  patch: (c: Change[]) => void;
  fail: () => void;
  closed: (why: string) => void;
  lost: (n: number, ids: string[]) => void;
};

export function useLive({ me, room, local, full, patch, fail, closed, lost }: Opts) {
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
    peers: setPeers,
    status: setStatus,
    synced: checkUpdate,
  });
  useLayoutEffect(() => {
    Object.assign(cb.current, { full, patch, fail, closed, lost });
  });
  const id = room?.id;
  const view = !!room?.view;

  useEffect(() => {
    if (!id || !me) return;
    let gone = false;
    let c: Conn | null = null;
    loadRoom()
      .then(({ connect }) => {
        if (gone) return;
        c = connect(id, me, view, cb);
        conn.current = c;
        setAw(c.aw);
      })
      .catch(() => {
        if (!gone) cb.current.closed("load");
      });
    return () => {
      gone = true;
      c?.destroy();
      if (conn.current === c) conn.current = null;
      setAw(null);
      setPeers([]);
      setStatus("wait");
    };
  }, [id, me, view]);

  useLayoutEffect(() => {
    const c = conn.current;
    if (c && local && local.room === c.id) c.local(local.snap);
  }, [local]);

  const claim = useCallback((n: number, ids: string[]) => conn.current?.claim(n, ids), []);
  const undo = useCallback(() => !!conn.current?.undo(), []);
  const redo = useCallback(() => !!conn.current?.redo(), []);
  return { peers, status, aw, undo, redo, claim };
}
