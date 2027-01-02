import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import type { MapData } from "../../src/data/types.ts";
import { odds, solve } from "../../src/map/solver.ts";

const read = <T>(f: string) =>
  JSON.parse(readFileSync(new URL(`../../src/data/${f}`, import.meta.url), "utf8")) as T;
const maps = read<Record<string, MapData>>("layers.json");
const layerOf = (map: string, id: string) => maps[map].layers.find((l) => l.id === id)!;

test("every capture point of every layer has its zone from the game", () => {
  const folder = new URL("../../src/data/zones/", import.meta.url);
  const known = new Set(readdirSync(folder));
  const missing: string[] = [];
  for (const [map, data] of Object.entries(maps)) {
    if (!known.has(`${map}.json`)) continue;
    const zones = read<Record<string, unknown[]>>(`zones/${map}.json`);
    for (const l of data.layers)
      for (const i of new Set(l.lanes.flatMap((x) => x.clusters.flat())))
        if (!zones[`${l.id}:${i}`]?.length && !zones[i]?.length)
          missing.push(`${l.id} ${data.points[i].name}`);
  }
  assert.deepEqual(missing, []);
});

test("Manicouagan RAAS v2 rolls the Delta lane twice as often", () => {
  const layer = layerOf("manicouagan", "Manicouagan_RAAS_v2");
  const names = maps.manicouagan.points.map((p) => p.name);
  const first = Object.fromEntries(
    [...odds(layer, solve(layer, [], 0), 0)].flatMap(([id, p]) =>
      p.steps.has(1) ? [[names[id], Number(p.steps.get(1)!.toFixed(2))]] : [],
    ),
  );
  assert.deepEqual(first, {
    "Antenna Compound": 0.33,
    Fermont: 0.17,
    "Patrol Base": 0.33,
    "Old Van Doo Garrison": 0.17,
  });
});

test("points are called what the game calls them on that layer", () => {
  const names = (map: string, id: string) =>
    layerOf(map, id).lanes.flatMap((l) => l.clusters.flat().map((i) => maps[map].points[i].name));
  assert.ok(names("oskil_river", "OskilRiver_Invasion_v2").includes("Farm"));
  assert.ok(!names("oskil_river", "OskilRiver_Invasion_v2").includes("Warehouse"));
  assert.ok(names("skorpo", "Skorpo_RAAS_v2_CL").includes("Radio Tower"));
  assert.ok(names("albasrah", "AlBasrah_AAS_v1").includes("Airport Terminal"));
});
