import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import type { Layer as GameLayer } from "../../src/data/types.ts";
import { fit } from "../../src/map/border.ts";
import { randomized, solve } from "../../src/map/solver.ts";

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

const sizeOf = (map: string) => {
  const src = readFileSync(new URL("src/map/maps.ts", root), "utf8");
  return Number(new RegExp(`id: "${map}"[\\s\\S]*?width: (\\d+)`).exec(src)?.[1]);
};
const modeLayers = (mode: string) =>
  Object.entries(maps).flatMap(([map, m]) =>
    (m.layers as GameLayer[]).filter((l) => l.mode === mode).map((l) => ({ map, l })),
  );

test("territory control layers show the starting hexes of both teams inside the map", () => {
  const tc = modeLayers("TC");
  assert.equal(tc.length, 19);
  const anvil = tc.find(({ l }) => l.id === "Anvil_TC_v1")!.l;
  assert.equal(anvil.hex!.cells.length, 56);
  assert.deepEqual(anvil.mains, [
    [460, 234],
    [2600, 412],
  ]);
  assert.deepEqual(
    [0, 1, 2].map((team) => anvil.hex!.cells.filter((c) => c[2] === team).length),
    [29, 17, 10],
  );
  for (const { map, l } of tc) {
    const size = sizeOf(map);
    const cells = l.hex?.cells ?? [];
    assert.ok(l.hex!.r > 50, l.id);
    assert.ok(cells.some((c) => c[2] === 1) && cells.some((c) => c[2] === 2), l.id);
    assert.equal(l.mains.length, 2, l.id);
    assert.equal(new Set(cells.map((c) => c[3])).size, cells.length, l.id);
    assert.deepEqual(
      cells.filter(([x, y]) => x < 0 || y < 0 || x > size || y > size),
      [],
      l.id,
    );
  }
});

test("destruction layers show cache zones by phase with the spots inside", () => {
  const ds = modeLayers("Destruction");
  assert.deepEqual(ds.map(({ l }) => l.id).sort(), [
    "FoolsRoad_Destruction_v1",
    "Gorodok_Destruction_v1",
    "Narva_Destruction_v1",
    "Yehorivka_Destruction_v1",
  ]);
  for (const { l } of ds) {
    assert.ok((l.phases?.length ?? 0) >= 2, l.id);
    for (const o of l.phases!.flat()) {
      assert.ok(o.area.length >= 8, l.id);
      assert.ok(o.spots.length >= o.caches, l.id);
    }
  }
});

test("hexes and cache zones have no points to roll, so clicks on mains only pick a side", () => {
  for (const mode of ["TC", "Destruction"]) {
    const { l } = modeLayers(mode)[0];
    assert.equal(randomized(l), false, mode);
    assert.equal(solve(l, [], 1).steps.size, 0, mode);
  }
});

test("every zone on every map has all its sizes, so none is missing from the map", () => {
  const dir = new URL("src/data/zones/", root);
  const broken = readdirSync(dir).flatMap((f) =>
    Object.entries(
      JSON.parse(readFileSync(new URL(f, dir), "utf8")) as Record<
        string,
        Record<string, unknown[]>[]
      >,
    )
      .filter(([, shapes]) =>
        shapes.some((s) => Object.values(s)[0].some((n) => typeof n !== "number")),
      )
      .map(([k]) => `${f} ${k}`),
  );
  assert.deepEqual(broken, []);
});

test("Goose Bay Invasion tracks out-of-order flags in both directions", () => {
  const layer = maps.goosebay.layers.find((l) => l.id === "GooseBay_Invasion_v1") as GameLayer;
  const partial = solve(layer, [3, 48], 1);
  assert.equal(partial.pinned.get(3), 5);
  assert.equal(partial.pinned.get(48), 4);
  assert.equal(partial.next, 1);
  for (const side of [0, 1] as const) {
    const solved = solve(layer, [47, 48, 3, 50, 59], side);
    const order = [3, 48, 47, 50, 59];
    if (side) order.reverse();
    assert.deepEqual(
      order.map((id) => solved.pinned.get(id)),
      [1, 2, 3, 4, 5],
    );
    assert.equal(solved.next, 6);
  }
});

const picture = (map: string) => {
  const src = readFileSync(new URL("src/map/maps.ts", root), "utf8");
  const m = new RegExp(`id: "${map}"[\\s\\S]*?width: (\\d+),\\s*height: (\\d+)`).exec(src);
  return [Number(m?.[1]), Number(m?.[2])] as const;
};
const borders = read("src/data/borders.json") as Record<string, [number, number][]>;

test("the sanxian playable border ends at the right edge of the map picture", () => {
  const [w, h] = picture("sanxian");
  assert.deepEqual([w, h], [4600, 4600]);
  const b = fit(borders.sanxian, w, h);
  assert.ok(b.every(([x, y]) => x >= 0 && x <= w && y >= 0 && y <= h));
  assert.equal(Math.max(...b.map(([x]) => x)), w);
});

test("a playable border that lies on the map picture is drawn as the game gives it", () => {
  const inside = Object.entries(borders).filter(([map, b]) => {
    const [w, h] = picture(map);
    return b.every(([x, y]) => x >= 0 && x <= w && y >= 0 && y <= h);
  });
  assert.ok(inside.length >= 10);
  for (const [map, b] of inside) assert.deepEqual(fit(b, ...picture(map)), b, map);
});
