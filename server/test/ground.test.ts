import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import borders from "../../src/data/borders.json" with { type: "json" };
import layers from "../../src/data/layers.json" with { type: "json" };
import groundMaps from "../../src/data/navigation-ground-maps.json" with { type: "json" };
import { repairRoadGaps } from "../../src/map/groundRoads.ts";
import { secondsAt, timeField, type Field, type Speeds } from "../../src/map/field.ts";
import type { Mobility } from "../../src/map/navigation.ts";
import { groundSpeeds } from "../../src/map/pace.ts";
import {
  BRIDGE,
  decodeGround,
  encodeGround,
  FENCE,
  KINDS,
  type Ground,
} from "../../src/map/ground.ts";

const small: Ground = {
  step: 2,
  cols: 3,
  rows: 2,
  kind: Uint8Array.from([
    KINDS.indexOf("asphalt"),
    KINDS.indexOf("grass") | FENCE,
    KINDS.indexOf("asphalt") | BRIDGE,
    0,
    KINDS.indexOf("sand"),
    KINDS.indexOf("dirtgravel"),
  ]),
  depth: Uint8Array.from([0, 0, 0, 254, 7, 0]),
  gap: Uint8Array.from([255, 3, 40, 0, 12, 90]),
  slope: Uint8Array.from([0, 5, 0, 60, 255, 1]),
};
const bytes = (ground: Ground) => encodeGround(ground).slice().buffer;

test("ground grid survives a round trip", () => {
  assert.equal(KINDS[0], "");
  assert.ok(KINDS.length <= 32);
  assert.deepEqual(decodeGround(bytes(small)), small);
});

test("a road under a bridge survives a round trip", () => {
  const under = {
    cell: Uint32Array.from([2, 4]),
    kind: Uint8Array.from([KINDS.indexOf("asphalt"), KINDS.indexOf("dirt") | FENCE]),
    depth: Uint8Array.from([0, 9]),
    gap: Uint8Array.from([25, 4]),
    slope: Uint8Array.from([0, 3]),
  };
  assert.deepEqual(decodeGround(bytes({ ...small, under })), { ...small, under });
  const outside = { ...under, cell: Uint32Array.from([2, 6]) };
  assert.equal(decodeGround(bytes({ ...small, under: outside })), null);
});

test("a truncated ground file is rejected", () => {
  assert.equal(decodeGround(bytes(small).slice(0, -1)), null);
  assert.equal(decodeGround(bytes({ ...small, step: 0 })), null);
  assert.equal(decodeGround(new ArrayBuffer(4)), null);
});

type Layers = Record<string, { layers: { id: string; mains?: [number, number][] }[] }>;
type Borders = Record<string, [number, number][]>;
const sizes = new Map(
  [
    ...readFileSync(new URL("../../src/map/maps.ts", import.meta.url), "utf8").matchAll(
      /id: "(\w+)",[^}]*?width: (\d+),\s*height: (\d+)/g,
    ),
  ].map(([, id, width, height]) => [id, [Number(width), Number(height)] as const]),
);
const open = (path: string) => {
  const file = readFileSync(new URL(`../../public/${path}`, import.meta.url));
  return new Uint8Array(file[0] === 0x1f ? gunzipSync(file) : file);
};
const clumsiest: Mobility = {
  start: 0,
  kmh: 45,
  uphill: 0.4,
  downhill: 0.55,
  clearance: 1.85,
  offRoad: 0.62,
  runningGear: 0,
  fordingDepth: 0.55,
};
const LANDING = new Set([
  "BlackCoast_Invasion_v1",
  "BlackCoast_Invasion_v4_CL",
  "GooseBay_Invasion_v2",
  "Harju_Invasion_v1",
  "Sanxian_Invasion_v1",
  "Sanxian_Invasion_v3",
  "Skorpo_Invasion_v2",
  "Skorpo_Invasion_v3",
]);

for (const id of groundMaps as string[]) {
  test(`every ${id} main reaches the other one`, () => {
    const [width, height] = sizes.get(id)!;
    const ground = decodeGround(open(`navigation/${id}-ground.bin`).buffer)!;
    assert.equal(ground.step, 2);
    assert.equal(ground.cols, Math.ceil(width / 2));
    assert.equal(ground.rows, Math.ceil(height / 2));
    repairRoadGaps(ground);
    const failed: string[] = [];
    const seen = new Map<string, { speeds: Speeds; field: Field | null }>();
    for (const layer of (layers as unknown as Layers)[id]?.layers ?? []) {
      if (!layer.mains || LANDING.has(layer.id)) continue;
      const border =
        (borders as unknown as Borders)[layer.id] ?? (borders as unknown as Borders)[id] ?? [];
      const mains = layer.mains.map(([x, y]) => ({ x, y }));
      const key = JSON.stringify(border);
      let known = seen.get(key);
      if (!known) {
        const speeds = groundSpeeds(ground, border, clumsiest);
        known = { speeds, field: null };
        seen.set(key, known);
      }
      known.field ??= timeField(known.speeds, mains[0]);
      const { field } = known;
      if (!field || mains.some((main) => secondsAt(field, main) === null)) failed.push(layer.id);
    }
    assert.deepEqual(failed, []);
  });
}
