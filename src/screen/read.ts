import { pointFromGrid } from "../map/grid.ts";
import { findOwn } from "./icon.ts";
import { locate } from "./lines.ts";
import { findPanel, readLayer } from "./panel.ts";
import type { Frame, Layer } from "./types.ts";

export type Reading = {
  cell: string;
  layer: Layer | null;
  own: "gun" | "other" | null;
  icon: string;
  at: { x: number; y: number; rough: boolean } | null;
};

const HALF = 300 / 18;

export function readFrame(f: Frame): Reading | null {
  const panel = findPanel(f);
  if (!panel) return null;
  const layer = readLayer(f, panel);
  const own = findOwn(f, panel.map);
  const middle = pointFromGrid(panel.cell);
  const out = { cell: panel.cell, layer, own: own?.kind ?? null, icon: own?.icon ?? "" };
  if (own?.kind !== "gun" || !middle) return { ...out, at: null };
  const exact = locate(f, panel.map, own, { x: middle.x - HALF, y: middle.y - HALF });
  return { ...out, at: exact ? { ...exact, rough: false } : { ...middle, rough: true } };
}
