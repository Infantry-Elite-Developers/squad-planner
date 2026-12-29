import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { Layer, MapData } from "../../src/data/types.ts";
import { click, countFrom, lanesOf, odds, release, solve } from "../../src/map/solver.ts";

const raas = (...lanes: Layer["lanes"]): Layer => ({
  id: "Test_RAAS_v1",
  mode: "RAAS",
  mains: [],
  lanes,
});
const chances = (layer: Layer, picked: number[], us: 0 | 1 = 0) =>
  Object.fromEntries(
    [...odds(layer, solve(layer, picked, us), us)].map(([id, p]) => [id, Number(p.all.toFixed(4))]),
  );

test("points share the chance of their lane and a picked point rules lanes out", () => {
  const layer = raas(
    { name: "A", clusters: [[1, 2], [3]] },
    { name: "B", clusters: [[2, 4, 5, 6], [7]] },
  );
  assert.deepEqual(chances(layer, []), {
    1: 0.25,
    2: 0.375,
    3: 0.5,
    4: 0.125,
    5: 0.125,
    6: 0.125,
    7: 0.5,
  });
  assert.deepEqual(chances(layer, [2]), { 2: 1, 3: 0.6667, 7: 0.3333 });
});

test("a lane listed twice comes up twice as often", () => {
  const layer = raas({ name: "A", clusters: [[1]] }, { name: "B", weight: 2, clusters: [[2]] });
  assert.deepEqual(chances(layer, []), { 1: 0.3333, 2: 0.6667 });
});

test("a point on two steps shows its whole chance and splits it by steps", () => {
  const layer = raas({ name: "A", clusters: [[1, 2], [2, 3], [4]] });
  assert.deepEqual(chances(layer, []), { 1: 0.5, 2: 0.75, 3: 0.5, 4: 1 });
  const at = (us: 0 | 1) => [...odds(layer, solve(layer, [], us), us).get(2)!.steps];
  assert.deepEqual(at(0), [
    [1, 0.5],
    [2, 0.25],
  ]);
  assert.deepEqual(at(1), [
    [2, 0.5],
    [3, 0.25],
  ]);
});

test("a point knows the lanes it can come on and a picked point leaves only its own", () => {
  const layer = raas(
    { name: "A", clusters: [[1], [3]] },
    { name: "B", clusters: [[2], [3]] },
    { name: "C", clusters: [[3], [4]] },
  );
  assert.deepEqual(lanesOf(solve(layer, [], 0), 3), [0, 1, 2]);
  assert.deepEqual(solve(layer, [], 0).lanes.get(3)!.get(2), [0, 1]);
  assert.deepEqual(lanesOf(solve(layer, [1], 0), 3), [0]);
});

test("releasing one point keeps the later ones on their steps", () => {
  const layer = raas(
    { name: "A", clusters: [[1, 5], [2], [3], [4, 6]] },
    { name: "B", clusters: [[2], [3], [7], [8]] },
  );
  const picked = [1, 2, 3];
  const left = release(layer, picked, 0, 1);
  const s = solve(layer, left, 0);
  assert.deepEqual(
    [...s.pinned],
    [
      [2, 2],
      [3, 3],
    ],
  );
  assert.equal(s.next, 1);
  assert.deepEqual([...s.steps.keys()].sort(), [1, 2, 3, 4, 5, 6]);
  const back = click(layer, left, 0, 5);
  assert.deepEqual([...solve(layer, back, 0).pinned.values()].sort(), [1, 2, 3]);
  assert.deepEqual(release(layer, [1], 0, 1), []);
  assert.deepEqual(solve(layer, click(layer, back, 0, 2), 0).pinned, new Map([[5, 1]]));
});

test("invasion counts from the attackers whichever side is ours", () => {
  const layer = raas({ name: "A", clusters: [[1, 2], [3], [4, 5]] });
  assert.equal(countFrom({ ...layer, mode: "Invasion" }, 1), 0);
  assert.equal(countFrom({ ...layer, mode: "Invasion" }, 0), 0);
  assert.equal(countFrom(layer, 1), 1);
});

test("the chances of the next points add up to 100 on every RAAS layer", () => {
  const maps = JSON.parse(
    readFileSync(new URL("../../src/data/layers.json", import.meta.url), "utf8"),
  ) as Record<string, MapData>;
  const layers = Object.values(maps)
    .flatMap((m) => m.layers)
    .filter((l) => l.mode === "RAAS");
  assert.ok(layers.length > 40);
  for (const layer of layers)
    for (const us of [0, 1] as const) {
      let picked: number[] = [];
      for (;;) {
        const s = solve(layer, picked, us);
        const next = [...s.steps].filter(([id, st]) => !s.pinned.has(id) && st.has(s.next));
        if (!next.length) break;
        const all = odds(layer, s, us);
        const sum = next.reduce((n, [id]) => n + all.get(id)!.steps.get(s.next)!, 0);
        assert.ok(Math.abs(sum - 1) < 1e-9, `${layer.id} ${us} ${picked}: ${sum}`);
        picked = click(layer, picked, us, next[0][0]);
      }
    }
});
