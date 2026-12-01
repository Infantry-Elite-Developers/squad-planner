import { useSyncExternalStore } from "react";
import { gridRef } from "./map/grid";
import type { Point } from "./map/coords";

let ref = "-";
const subs = new Set<() => void>();

export const setCursor = (p: Point | null) => {
  const next = p ? gridRef(p.x, p.y) : "-";
  if (next === ref) return;
  ref = next;
  subs.forEach((f) => f());
};

const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export function Coord() {
  return <>{useSyncExternalStore(sub, () => ref)}</>;
}
