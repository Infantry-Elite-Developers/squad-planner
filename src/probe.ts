import { useSyncExternalStore } from "react";
import type { Point } from "./map/coords";

let cur: Point | null = null;
const subs = new Set<() => void>();

export const setProbe = (p: Point | null) => {
  if (cur === p) return;
  cur = p;
  subs.forEach((f) => f());
};

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const useProbe = () => useSyncExternalStore(subscribe, () => cur);
