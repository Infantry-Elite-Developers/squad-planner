import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import borders from "../../src/data/borders.json" with { type: "json" };
import { timeField, trace } from "../../src/map/field.ts";
import {
  BRIDGE,
  decodeGround,
  FENCE,
  KINDS,
  OPEN_GAP,
  RAMP,
  WALL,
  type Ground,
} from "../../src/map/ground.ts";
import type { Mobility } from "../../src/map/navigation.ts";
import { vehicleClearance } from "../../src/map/navigationProfiles.ts";
import { groundSpeeds } from "../../src/map/pace.ts";

const DEEP = 254;
const ROADS = new Set(["asphalt", "concrete", "gravel", "dirtgravel"]);
const side = 200;
const truck = {
  start: 0,
  kmh: 64,
  uphill: 0.4,
  downhill: 0.55,
  clearance: 1.4,
  offRoad: 0.62,
  runningGear: 0,
  fordingDepth: 0.55,
} as const;
const field = (change: (ground: Ground) => void, who: Mobility = truck) => {
  const cells = side * side;
  const ground: Ground = {
    step: 2,
    cols: side,
    rows: side,
    kind: new Uint8Array(cells).fill(KINDS.indexOf("grass")),
    depth: new Uint8Array(cells),
    gap: new Uint8Array(cells).fill(255),
    slope: new Uint8Array(cells),
  };
  change(ground);
  return groundSpeeds(ground, [], who).at;
};

test("shallow water is never faster than its bed", () => {
  const at = field(({ depth }) => depth.set([0, 2, 6, 11, 12, DEEP], 1000));
  const [dry, ...wet] = at.subarray(1000, 1006);
  assert.ok(dry > 0);
  assert.ok(wet[0] < dry && wet[1] < wet[0] && wet[2] < wet[1] && wet[2] > 0);
  assert.equal(wet[3], 0);
  assert.equal(wet[4], 0);
});

test("a bridge carries vehicles over deep water", () => {
  const at = field(({ depth, kind }) => {
    depth.fill(DEEP, 1000, 1010);
    kind[1005] = KINDS.indexOf("asphalt") | BRIDGE;
  });
  assert.ok(at[1005] > 0);
  assert.equal(at[1004], 0);
});

test("a tree stops a truck and a fence only slows it", () => {
  const at = field((ground) => {
    ground.gap[1000] = 3;
    ground.gap[1010] = 3;
    ground.kind[1010] |= FENCE;
  });
  assert.equal(at[1000], 0);
  assert.ok(at[1010] > 0 && at[1010] < at[1020] / 5);
});

test("vehicle width determines which gaps it can pass", () => {
  const placeGaps = ({ gap }: Ground) => gap.set([6, 14, 17, 19, OPEN_GAP], 1000);
  const narrow = field(placeGaps, { ...truck, clearance: vehicleClearance("Quad Bike", 0.8) });
  const medium = field(placeGaps, { ...truck, clearance: vehicleClearance("FV510", 1.65) });
  const wide = field(placeGaps, { ...truck, clearance: 2.05 });
  assert.ok(narrow[1000] > 0);
  assert.equal(medium[1001], 0);
  assert.ok(medium[1002] > 0);
  assert.equal(wide[1003], 0);
  assert.ok(wide[1004] > 0);
  assert.equal(vehicleClearance("Unknown vehicle", 1.4), 1.4);
});

test("roads cross under a bridge without joining it", () => {
  const cells = side * side;
  const deck = Array.from({ length: 41 }, (_, k) =>
    [100, 101].map((y) => y * side + 80 + k),
  ).flat();
  const road = KINDS.indexOf("asphalt");
  const ground: Ground = {
    step: 2,
    cols: side,
    rows: side,
    kind: new Uint8Array(cells).fill(road),
    depth: new Uint8Array(cells),
    gap: new Uint8Array(cells).fill(25),
    slope: new Uint8Array(cells),
    under: {
      cell: Uint32Array.from(deck).sort(),
      kind: new Uint8Array(deck.length).fill(road),
      depth: new Uint8Array(deck.length),
      gap: new Uint8Array(deck.length).fill(25),
      slope: new Uint8Array(deck.length),
    },
  };
  for (const i of deck) ground.kind[i] |= BRIDGE;
  for (const y of [100, 101]) for (const x of [79, 121]) ground.gap[y * side + x] |= RAMP;
  const times = timeField(groundSpeeds(ground, [], truck), { x: 201, y: 171 })!;
  assert.ok(Math.abs(trace(times, { x: 201, y: 231 })!.metres - 60) < 2);
  assert.ok(trace(times, { x: 201, y: 201 })!.metres > 80);
  ground.under!.gap.fill(0);
  const shut = timeField(groundSpeeds(ground, [], truck), { x: 201, y: 171 })!;
  assert.ok(trace(shut, { x: 201, y: 231 })!.metres > 90);
});

const open = (path: string) => {
  const file = readFileSync(new URL(`../../public/${path}`, import.meta.url));
  return new Uint8Array(file[0] === 0x1f ? gunzipSync(file) : file);
};

test("a wall stops a soldier and a tree does not", () => {
  const soldier = { start: 0, kmh: 13, uphill: 0.6, downhill: 0.8, runningGear: 2 } as const;
  const at = field((ground) => {
    ground.gap[1000] = 0;
    ground.kind[1010] |= WALL;
    ground.slope[1020] = 32;
  }, soldier);
  assert.ok(at[1000] > 0);
  assert.equal(at[1010], 0);
  assert.equal(at[1020], 0);
});

test("a truck on Harju keeps to roads", (t) => {
  const ground = decodeGround(open("navigation/harju-ground.bin").buffer)!;
  const began = performance.now();
  const border = (borders as unknown as Record<string, [number, number][]>).harju;
  const speeds = groundSpeeds(ground, border, truck);
  const times = timeField(speeds, { x: 1309, y: 1376 })!;
  const took = performance.now() - began;
  const route = trace(times, { x: 2312, y: 1041 })!;
  let paved = 0;
  let all = 0;
  let blocked = 0;
  for (let k = 1; k < route.points.length; k++) {
    const [a, b] = [route.points[k - 1], route.points[k]];
    const parts = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let j = 0; j < parts; j++) {
      const x = a.x + ((b.x - a.x) * j) / parts;
      const y = a.y + ((b.y - a.y) * j) / parts;
      const i = Math.floor(y / 2) * ground.cols + Math.floor(x / 2);
      all++;
      if (ROADS.has(KINDS[ground.kind[i] & 31])) paved++;
      blocked = speeds.at[i] > 0 ? 0 : blocked + 1;
      assert.ok(blocked < 2, `${x}, ${y}`);
    }
  }
  t.diagnostic(
    `${Math.round(took)} мс, ${Math.round(route.metres)} м, ${Math.round(route.seconds)} с, по дороге ${Math.round((paved / all) * 100)}%`,
  );
  assert.ok(paved / all >= 0.85);
});
