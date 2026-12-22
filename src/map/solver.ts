import type { Layer } from "../data/types.ts";

type Con = { id: number; step: number | null };
export type Solved = {
  steps: Map<number, Set<number>>;
  pinned: Map<number, number | null>;
  next: number;
  last: number;
};

export const randomized = (layer: Layer) => layer.mode === "RAAS" || layer.mode === "Invasion";

function run(routes: number[][][], cons: Con[], fromEnd: boolean) {
  const steps = new Map<number, Set<number>>();
  for (const route of routes) {
    const n = route.length;
    const num = (k: number) => (fromEnd ? n - k : k + 1);
    const locks = new Map<number, number>();
    const single: number[] = [];
    let ok = true;
    for (const c of cons) {
      const hits = route.flatMap((cl, k) =>
        (c.step === null || num(k) === c.step) && cl.includes(c.id) ? [k] : [],
      );
      if (!hits.length) {
        ok = false;
        break;
      }
      if (hits.length === 1) {
        const k = hits[0];
        if (single.includes(k) || (locks.has(k) && locks.get(k) !== c.id)) {
          ok = false;
          break;
        }
        locks.set(k, c.id);
        single.push(k);
      }
    }
    if (!ok) continue;
    route.forEach((cl, k) => {
      for (const id of locks.has(k) ? [locks.get(k)!] : cl) {
        if (!steps.has(id)) steps.set(id, new Set());
        steps.get(id)!.add(num(k));
      }
    });
  }
  return steps;
}

const nextOf = (cons: Con[]) => {
  const taken = new Set(cons.map((c) => c.step));
  let n = 1;
  while (taken.has(n)) n++;
  return n;
};

export function solve(layer: Layer, picked: number[], us: 0 | 1): Solved {
  const routes = layer.lanes.map((ln) => ln.clusters);
  const fromEnd = us === 1;
  const cons: Con[] = [];
  let steps = run(routes, cons, fromEnd);
  for (const id of picked) {
    const can = steps.get(id);
    if (!can?.size) continue;
    const next = nextOf(cons);
    cons.push({ id, step: can.has(next) ? next : null });
    steps = run(routes, cons, fromEnd);
    for (const c of cons) {
      if (c.step !== null) continue;
      const options = steps.get(c.id);
      if (options?.size === 1) c.step = [...options][0];
    }
  }
  return {
    steps,
    pinned: new Map(cons.map((c) => [c.id, c.step])),
    next: nextOf(cons),
    last: Math.max(0, ...routes.map((r) => r.length)),
  };
}

export function advance(layer: Layer, picked: number[], us: 0 | 1): number[] {
  let list = picked;
  for (;;) {
    const s = solve(layer, list, us);
    const only = [...s.steps]
      .filter(([id, st]) => !s.pinned.has(id) && st.has(s.next))
      .map(([id]) => id);
    if (only.length !== 1) return list;
    list = [...list, only[0]];
  }
}

export function click(layer: Layer, picked: number[], us: 0 | 1, id: number): number[] {
  const s = solve(layer, picked, us);
  if (!s.pinned.has(id))
    return s.steps.get(id)?.size ? advance(layer, [...picked, id], us) : picked;
  const depth = (p: number) => s.pinned.get(p) ?? Infinity;
  const at = depth(id);
  return picked.filter((p) => s.pinned.has(p) && depth(p) < at);
}
