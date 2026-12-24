import { useSyncExternalStore } from "react";
import type { Point } from "./map/coords";

export type Span = { key: string; a: Point; b: Point; top: number };

function store<T>() {
  let cur: T | null = null;
  const subs = new Set<() => void>();
  const set = (v: T | null) => {
    if (cur === v) return;
    cur = v;
    subs.forEach((f) => f());
  };
  const subscribe = (f: () => void) => {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  };
  const use = () => useSyncExternalStore(subscribe, () => cur);
  return [set, use] as const;
}

export type Probe = { at: Point; from: Point; to: Point };

export const [setProbe, useProbe] = store<Probe>();
export const [setSpan, useSpan] = store<Span>();
