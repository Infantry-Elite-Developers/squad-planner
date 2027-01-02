type At = { x: number; y: number };
type Item = { id: string; g?: number };
type Line = Item & { pts: At[] };

export type Clip<O extends Item & At = Item & At, L extends Line = Line> = {
  map: string;
  objs: O[];
  lines: L[];
};

const MAX = 9;

const bounds = (clip: Clip) => {
  const pts = [...clip.objs, ...clip.lines.flatMap((d) => d.pts)];
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};

const fit = (d: number, lo: number, hi: number, size: number) =>
  Math.max(Math.min(d, size - 1 - hi), -lo);

export function keepIn(pts: At[], by: At, width: number, height: number): At {
  const b = bounds({ map: "", objs: pts.map((p) => ({ id: "", ...p })), lines: [] });
  return { x: fit(by.x, b.x0, b.x1, width), y: fit(by.y, b.y0, b.y1, height) };
}

export function shiftTo(clip: Clip, at: At, width: number, height: number): At {
  const b = bounds(clip);
  return {
    x: fit(at.x - (b.x0 + b.x1) / 2, b.x0, b.x1, width),
    y: fit(at.y - (b.y0 + b.y1) / 2, b.y0, b.y1, height),
  };
}

export function shiftBeside(clip: Clip, gap: number, width: number, height: number): At {
  const b = bounds(clip);
  const step = b.x1 - b.x0 + gap;
  const x = b.x1 + step < width || b.x0 < step ? step : -step;
  return { x: fit(x, b.x0, b.x1, width), y: fit(0, b.y0, b.y1, height) };
}

export function regroup(clip: Clip, here: Set<number>, used: Set<number>, same: boolean) {
  const count = new Map<number, number>();
  for (const o of [...clip.objs, ...clip.lines]) if (o.g) count.set(o.g, (count.get(o.g) ?? 0) + 1);
  const taken = new Set([...here, ...used]);
  const to = new Map<number, number>();
  let full = false;
  for (const [g, n] of [...count].sort(([a], [b]) => a - b)) {
    if (g > 0 && same && !here.has(g)) {
      to.set(g, g);
      continue;
    }
    if (n < 2) continue;
    let m = g < 0 ? Math.min(0, ...taken) - 1 : 1;
    if (g > 0) while (taken.has(m)) m++;
    if (m > MAX) {
      full = true;
      continue;
    }
    taken.add(m);
    to.set(g, m);
  }
  return { to, full };
}

export function copyOf<O extends Item & At, L extends Line>(
  clip: Clip<O, L>,
  by: At,
  to: Map<number, number>,
  id: () => string,
) {
  const g = (o: Item) => (o.g ? to.get(o.g) : undefined);
  return {
    objs: clip.objs.map((o) => ({ ...o, id: id(), g: g(o), x: o.x + by.x, y: o.y + by.y })),
    lines: clip.lines.map((d) => ({
      ...d,
      id: id(),
      g: g(d),
      pts: d.pts.map((p) => ({ x: p.x + by.x, y: p.y + by.y })),
    })),
  };
}
