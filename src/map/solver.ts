import type { Layer } from "../data/types.ts";

type Con = { id: number; step: number | null };
export type Solved = {
  steps: Map<number, Set<number>>;
  lanes: Map<number, Map<number, number[]>>;
  pinned: Map<number, number | null>;
  next: number;
  last: number;
};

export const randomized = (layer: Layer) => layer.mode === "RAAS" || layer.mode === "Invasion";
export const countFrom = (layer: Layer, us: 0 | 1) => (layer.mode === "Invasion" ? 0 : us);

const ANY = 99;

function run(routes: number[][][], cons: Con[], fromEnd: boolean) {
  const steps = new Map<number, Set<number>>();
  const lanes: Solved["lanes"] = new Map();
  for (const [lane, route] of routes.entries()) {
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
        if (!lanes.has(id)) lanes.set(id, new Map());
        const at = lanes.get(id)!;
        at.set(num(k), [...(at.get(num(k)) ?? []), lane]);
      }
    });
  }
  return { steps, lanes };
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
  let { steps, lanes } = run(routes, cons, fromEnd);
  let held = 0;
  for (const id of picked) {
    if (id < 0) {
      held = -id;
      continue;
    }
    const next = held || nextOf(cons);
    held = 0;
    const can = steps.get(id);
    if (!can?.size || cons.some((c) => c.id === id)) continue;
    cons.push({ id, step: can.has(next) ? next : null });
    ({ steps, lanes } = run(routes, cons, fromEnd));
    for (const c of cons) {
      if (c.step !== null) continue;
      const options = steps.get(c.id);
      if (options?.size === 1) c.step = [...options][0];
    }
  }
  return {
    steps,
    lanes,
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
  return keep(s, (p) => depth(p) < at);
}

const keep = ({ pinned }: Solved, ok: (id: number) => boolean) => {
  const left = [...pinned].filter(([id]) => ok(id));
  const whole = left.every(([, step], i) => step === i + 1);
  return left.flatMap(([id, step]) => (whole ? [id] : [-(step ?? ANY), id]));
};

export function release(layer: Layer, picked: number[], us: 0 | 1, id: number): number[] {
  const s = solve(layer, picked, us);
  return s.pinned.has(id) ? keep(s, (p) => p !== id) : picked;
}

export function lanesOf({ lanes }: Solved, id: number): number[] {
  return [...new Set([...(lanes.get(id)?.values() ?? [])].flat())].sort((a, b) => a - b);
}

type Case = { p: number; pools: number[][] };

const share = (pool: number[], id: number) => pool.filter((i) => i === id).length / pool.length;

const take = ({ p, pools }: Case, k: number, id: number): Case => ({
  p: p * share(pools[k], id),
  pools: pools.map((pool, i) => (i === k ? [id] : pool)),
});

const skip = ({ p, pools }: Case, k: number, id: number): Case => ({
  p: p * (1 - share(pools[k], id)),
  pools: pools.map((pool, i) => (i === k ? pool.filter((o) => o !== id) : pool)),
});

const possible = (c: Case) => c.p > 0;

export type Odds = Map<number, { all: number; steps: Map<number, number> }>;

export function odds(layer: Layer, { pinned }: Solved, us: 0 | 1): Odds {
  const chance: Odds = new Map();
  let total = 0;
  for (const { clusters, weight = 1 } of layer.lanes) {
    const step = (k: number) => (us === 1 ? clusters.length - k : k + 1);
    let cases: Case[] = [{ p: weight, pools: clusters }];
    for (const [id, at] of pinned)
      cases = cases.flatMap((c) => {
        const out: Case[] = [];
        let rest = c;
        for (let k = 0; k < clusters.length && possible(rest); k++) {
          if (at !== null && step(k) !== at) continue;
          out.push(take(rest, k, id));
          rest = skip(rest, k, id);
        }
        return out.filter(possible);
      });
    for (const { p, pools } of cases) {
      total += p;
      const order = pools.map((pool, k) => ({ pool, at: step(k) })).sort((a, b) => a.at - b.at);
      for (const id of new Set(pools.flat())) {
        const sum = chance.get(id) ?? { all: 0, steps: new Map<number, number>() };
        chance.set(id, sum);
        let left = p;
        for (const { pool, at } of order) {
          const hit = left * share(pool, id);
          if (!hit) continue;
          left -= hit;
          sum.all += hit;
          sum.steps.set(at, (sum.steps.get(at) ?? 0) + hit);
        }
      }
    }
  }
  for (const sum of chance.values()) {
    sum.all /= total;
    for (const [at, p] of sum.steps) sum.steps.set(at, p / total);
  }
  return chance;
}
