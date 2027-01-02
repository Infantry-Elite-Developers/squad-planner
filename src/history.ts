import { useCallback, useLayoutEffect, useMemo, useRef } from "react";

const MERGE_MS = 600;
const LIMIT = 100;

type Rec = Record<string, unknown>;
type Stack<T> = { past: T[]; future: T[] };

const mapOf = (key: string) => key.split("~")[0];

function touched<T extends object>(a: T, b: T) {
  const maps = new Set<string>();
  for (const name of Object.keys(b) as (keyof T)[]) {
    const x = a[name] as Rec,
      y = b[name] as Rec;
    if (x === y) continue;
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)]))
      if (x[k] !== y[k]) maps.add(mapOf(k));
  }
  return maps;
}

function back<T extends object>(now: T, old: T, map: string) {
  const pick = (rec: Rec, here: boolean) =>
    Object.entries(rec).filter(([k]) => (mapOf(k) === map) === here);
  return Object.fromEntries(
    Object.keys(now).map((name) => [
      name,
      Object.fromEntries([
        ...pick(now[name as keyof T] as Rec, false),
        ...pick(old[name as keyof T] as Rec, true),
      ]),
    ]),
  ) as T;
}

export function useHistory<T extends object>(map: string, state: T, restore: (s: T) => void) {
  const rs = useRef(restore);
  rs.current = restore;
  const h = useRef({
    stacks: new Map<string, Stack<T>>(),
    prev: null as T | null,
    last: 0,
    skip: false,
    soft: false,
    wasSoft: false,
    join: false,
  });
  const snap = useMemo(() => state, Object.values(state));

  useLayoutEffect(() => {
    const s = h.current;
    if (s.prev && !s.skip) {
      const now = Date.now();
      const merge = s.join || (s.soft && s.wasSoft && now - s.last < MERGE_MS);
      for (const id of touched(s.prev, snap)) {
        const q = s.stacks.get(id) ?? { past: [], future: [] };
        s.stacks.set(id, q);
        if (!merge) {
          q.past.push(s.prev);
          if (q.past.length > LIMIT) q.past.shift();
        }
        q.future = [];
      }
      s.last = now;
      s.wasSoft = s.soft;
    }
    s.soft = false;
    s.skip = false;
    s.join = false;
    s.prev = snap;
  }, [snap]);

  const go = useCallback(
    (from: keyof Stack<T>, to: keyof Stack<T>) => {
      const s = h.current;
      const q = s.stacks.get(map);
      const next = q?.[from].pop();
      if (!q || !next || !s.prev) return false;
      q[to].push(s.prev);
      s.skip = true;
      s.wasSoft = false;
      rs.current(back(s.prev, next, map));
      return true;
    },
    [map],
  );

  return useMemo(
    () => ({
      soft: () => {
        h.current.soft = true;
      },
      join: () => {
        h.current.join = true;
      },
      undo: () => go("past", "future"),
      redo: () => go("future", "past"),
    }),
    [go],
  );
}
