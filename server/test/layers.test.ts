import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

type Team = { allowedFactions: string[] };

const root = new URL("../../", import.meta.url);
const read = (f: string) => JSON.parse(readFileSync(new URL(f, root), "utf8"));
type Layer = { id: string; lanes: { clusters: number[][] }[] };
const maps = read("src/data/layers.json") as Record<string, { points: unknown[]; layers: Layer[] }>;
const tiles = read("src/data/tiles.json") as Record<string, unknown>;
const factions = read("src/data/layer_factions.json") as Record<
  string,
  { team1: Team; team2: Team }
>;

test("every layer knows which factions each team may take", () => {
  const empty = Object.values(maps)
    .flatMap((m) => m.layers.map((l) => l.id))
    .filter(
      (id) =>
        !factions[id]?.team1.allowedFactions.length || !factions[id]?.team2.allowedFactions.length,
    );
  assert.deepEqual(empty, []);
});

test("goose bay invasion v2 attackers are chinese only", () => {
  const goose = factions.GooseBay_Invasion_v2;
  assert.deepEqual(goose.team1.allowedFactions, ["PLAAGF", "PLANMC"]);
  assert.ok(goose.team2.allowedFactions.includes("CAF"));
  assert.ok(!goose.team2.allowedFactions.includes("PLA"));
});

const PATCH = [
  "AlBasrah_AAS_v1",
  "BlackCoast_Invasion_v4_CL",
  "Tallil_Invasion_v2_CL",
  "Skorpo_RAAS_v2_CL",
  "OskilRiver_AAS_v1",
  "OskilRiver_AAS_v2",
  "OskilRiver_RAAS_v1",
  "OskilRiver_RAAS_v2",
  "OskilRiver_Invasion_v1",
  "OskilRiver_Invasion_v2",
  "Yehorivka_RAAS_v3_CL",
  "Narva_RAAS_v2_CL",
];

test("oskil river and the layers from the current patch are on the list", () => {
  const ids = Object.values(maps).flatMap((m) => m.layers.map((l) => l.id));
  assert.deepEqual(
    PATCH.filter((id) => !ids.includes(id)),
    [],
  );
  assert.equal(maps.oskil_river.layers.length, 6);
  assert.deepEqual(
    Object.keys(maps).filter((m) => !tiles[m]),
    [],
  );
});

test("every lane of a new layer goes through points with a capture zone", () => {
  const bad = Object.entries(maps).flatMap(([map, m]) => {
    const zones = read(`src/data/zones/${map}.json`) as Record<string, unknown>;
    return m.layers
      .filter((l) => PATCH.includes(l.id))
      .flatMap((l) =>
        l.lanes.flatMap((lane) => lane.clusters.flat().map((i) => [l.id, i] as const)),
      )
      .filter(([, i]) => !m.points[i] || !zones[i]);
  });
  assert.deepEqual(bad, []);
});

test("each layer is written once in the factions file", () => {
  const text = readFileSync(new URL("src/data/layer_factions.json", root), "utf8");
  const ids = [...text.matchAll(/^ {2}"(\w+)": \{/gm)].map((m) => m[1]);
  assert.ok(ids.length > 100);
  assert.deepEqual(
    ids.filter((id, i) => ids.indexOf(id) !== i),
    [],
  );
});

test("a layer draws its own capture zone, not the one of a point nearby", () => {
  const zones = read("src/data/zones/albasrah.json") as Record<string, { b?: number[] }[]>;
  const terminal = zones["AlBasrah_Invasion_v1:9"];
  assert.ok(terminal?.[0].b);
  assert.deepEqual(terminal[0].b.slice(2, 4), [60, 20]);
});

test("oskil river is 3400 m across and the dam point sits on the dam", () => {
  const src = readFileSync(new URL("src/map/maps.ts", root), "utf8");
  const size = /id: "oskil_river"[\s\S]*?width: (\d+),\s*height: (\d+)/.exec(src);
  assert.deepEqual([Number(size?.[1]), Number(size?.[2])], [3400, 3400]);
  const points = maps.oskil_river.points as { name: string; x: number; y: number }[];
  const dam = points.find((p) => p.name === "Chervono Oskol Dam");
  assert.deepEqual([dam?.x, dam?.y], [2787, 1911]);
});
