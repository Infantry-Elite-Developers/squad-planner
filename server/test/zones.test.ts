import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { center, outline, rim, within, type Zones } from "../../src/map/shapes.ts";

const root = new URL("../../src/data/", import.meta.url);
const read = <T>(name: string) => JSON.parse(readFileSync(new URL(name, root), "utf8")) as T;
type Maps = Record<
  string,
  {
    points: { name: string; x: number; y: number }[];
    layers: { id: string; mains: [number, number][]; lanes: { clusters: number[][] }[] }[];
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

test("main zones are cut at the edge of the playable area and belong to their own team", () => {
  const size = (r: [number, number][]) =>
    Math.abs(
      r.reduce((s, p, i) => {
        const q = r[(i + 1) % r.length];
        return s + p[0] * q[1] - q[0] * p[1];
      }, 0),
    ) / 2;
  const zone = read<Zones>("zones/manicouagan.json")["m1:Manicouagan_Invasion_v2"];
  const edge = read<Record<string, [number, number][]>>("borders.json").manicouagan;
  const share = size(within(zone, edge)[0][0]) / size(outline(zone)[0][0]);
  assert.ok(share > 0.1 && share < 0.5, `${share}`);

  const harju = read<Zones>("zones/harju.json");
  assert.equal(harju["m0:Harju_Invasion_v1"].length, 3);
  assert.equal(harju["m1:Harju_Invasion_v1"].length, 2);
});

test("every main zone is still visible after the trim", () => {
  const borders = read<Record<string, [number, number][]>>("borders.json");
  const bad: string[] = [];
  for (const [map, { layers }] of Object.entries(maps)) {
    const zones = read<Zones>(`zones/${map}.json`);
    for (const l of layers) {
      const edge = borders[l.id] ?? borders[map];
      for (const k of ["m0", "m1"]) {
        const z = zones[`${k}:${l.id}`];
        if (z && edge && !within(z, edge).length) bad.push(`${k}:${l.id}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test("the line of a trimmed zone does not run along the edge of the map", () => {
  const edge: [number, number][] = [
    [0, 0],
    [100, 0],
    [100, 100],
    [0, 100],
  ];
  const lines = rim(within([{ c: [0, 50, 20] }], edge), edge);
  assert.equal(lines.length, 1);
  assert.ok(lines[0].slice(1, -1).every(([, x]) => x > 0.1));
  assert.equal(rim(within([{ c: [50, 50, 20] }], edge), edge).length, 1);
});

test("the base itself is inside its safe zone when the zone is a lying capsule", () => {
  const zone = read<Zones>("zones/kohat.json")["m1:Kohat_TC_v1"];
  const [x, y] = [4095, 902];
  const hit = outline(zone).some(([ring]) => {
    let odd = false;
    ring.forEach(([ay, ax], i) => {
      const [by, bx] = ring[(i + 1) % ring.length];
      if (-ay > y !== -by > y && x < ((bx - ax) * (y + ay)) / (ay - by) + ax) odd = !odd;
    });
    return odd;
  });
  assert.ok(hit);
});
