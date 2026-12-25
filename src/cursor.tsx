import { useSyncExternalStore } from "react";
import { gridRef } from "./map/grid";
import type { Point } from "./map/coords";

let ref = "";
let at: Point | null = null;
const subs = new Set<() => void>();

export const cursorAt = () => at;
export const setCursor = (p: Point | null) => {
  at = p;
  const next = p ? gridRef(p.x, p.y) : "";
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
