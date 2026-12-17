import { useCallback, useEffect, useMemo, useRef } from "react";

const MERGE_MS = 600;
const LIMIT = 100;

export function useHistory<T extends object>(state: T, restore: (s: T) => void) {
  const rs = useRef(restore);
  rs.current = restore;
  const h = useRef({
    past: [] as T[],
    future: [] as T[],
    prev: null as T | null,
    last: 0,
    skip: false,
    soft: false,
    wasSoft: false,
    join: false,
  });
  const snap = useMemo(() => state, Object.values(state));

  useEffect(() => {
    const s = h.current;
    if (s.prev && !s.skip) {
      const now = Date.now();
      if (!(s.join || (s.soft && s.wasSoft && now - s.last < MERGE_MS))) {
        s.past.push(s.prev);
        if (s.past.length > LIMIT) s.past.shift();
      }
      s.future = [];
      s.last = now;
      s.wasSoft = s.soft;
    }
    s.soft = false;
    s.skip = false;
    s.join = false;
    s.prev = snap;
  }, [snap]);

  const go = useCallback((from: T[], to: T[]) => {
    const s = h.current;
    const next = from.pop();
    if (!next || !s.prev) return false;
    to.push(s.prev);
    s.skip = true;
    s.wasSoft = false;
    rs.current(next);
    return true;
  }, []);

  return useMemo(
    () => ({
      soft: () => {
        h.current.soft = true;
      },
      join: () => {
        h.current.join = true;
      },
      undo: () => go(h.current.past, h.current.future),
      redo: () => go(h.current.future, h.current.past),
    }),
    [go],
  );
}
