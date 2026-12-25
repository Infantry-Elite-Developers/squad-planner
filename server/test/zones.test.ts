import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { center, outline, type Zones } from "../../src/map/shapes.ts";

const root = new URL("../../src/data/", import.meta.url);
const read = <T>(name: string) => JSON.parse(readFileSync(new URL(name, root), "utf8")) as T;
type Maps = Record<
  string,
  {
    points: { name: string; x: number; y: number }[];
    layers: { id: string; lanes: { clusters: number[][] }[] }[];
  }
>;
const maps = read<Maps>("layers.json");

test("a point number stands in the middle of its capture zone, not at the flag", () => {
  const { points } = maps.fools_road;
  const zones = read<Zones>("zones/fools_road.json");
  const i = points.findIndex((p) => p.name === "Ammo Hill");
  const [ring] = outline(zones[`FoolsRoad_RAAS_v1:${i}`]).flat();
  const [y, x] = center([[ring]], [-points[i].y, points[i].x]);
  const mid = (k: 0 | 1) => {
    const v = ring.map((p) => p[k]);
    return (Math.min(...v) + Math.max(...v)) / 2;
  };
  assert.ok(Math.hypot(y - mid(0), x - mid(1)) < 1);
  assert.ok(Math.hypot(-y - points[i].y, x - points[i].x) > 40);
});

test("a zone of separate parts keeps its number on one of the parts", () => {
  const parts = outline([{ c: [0, 0, 30] }, { c: [100, 0, 32] }]);
  const [y, x] = center(parts, [0, 0]);
  assert.ok(Math.hypot(x - 100, y) < 1);
});

test("on every layer the number is inside the zone", () => {
  const bad: string[] = [];
  for (const [map, { points, layers }] of Object.entries(maps)) {
    const zones = read<Zones>(`zones/${map}.json`);
    for (const l of layers)
      for (const i of new Set(l.lanes.flatMap((a) => a.clusters.flat()))) {
        const z = zones[`${l.id}:${i}`] ?? zones[i];
        if (!z) continue;
        const flag: [number, number] = [-points[i].y, points[i].x];
        if (center(outline(z), flag) === flag) bad.push(`${l.id}: ${points[i].name}`);
      }
  }
  assert.deepEqual(bad, []);
});
