import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { decode } from "../../src/heights.ts";
import { BRIDGE, encodeGround, FENCE, KINDS } from "../../src/map/ground.ts";
import { openGround, planOnGround } from "../../src/map/groundRoute.ts";
import { repairRoadGaps } from "../../src/map/groundRoads.ts";
import type { Mobility } from "../../src/map/navigation.ts";

const side = 500;
const cells = side * side;
const file = encodeGround({
  step: 2,
  cols: side,
  rows: side,
  kind: new Uint8Array(cells).fill(KINDS.indexOf("asphalt")),
  depth: new Uint8Array(cells),
  gap: new Uint8Array(cells).fill(255),
}).slice().buffer;
const flat = { w: 2, h: 2, fx: 1, fy: 1, k: 1, z: new Uint16Array(4) };
const truck: Mobility = { start: 0, kmh: 65, uphill: 0.4, downhill: 0.55, runningGear: 0 };
const drive = async (metres: number, more: Partial<Mobility> = {}) => {
  const plan = await planOnGround(
    file,
    flat,
    side * 2,
    side * 2,
    [],
    { ...truck, ...more },
    { x: 101, y: 501 },
    { x: 101 + metres, y: 501 },
  );
  return plan.route!;
};
const near = (got: number, want: number) =>
  assert.ok(Math.abs(got - want) < 0.05, `${got} вместо ${want}`);

test("gear shifts add their pauses to a ground route", async () => {
  const shifts = { seconds: 0.4, thresholds: [20.1, 37.8, 50.4, 65.8] };
  const plain = await drive(700, { acceleration: 6 });
  const geared = await drive(700, { acceleration: 6, shifts });
  near(geared.seconds - plain.seconds, 1.2);
  near(geared.arrivals!.at(-1)!, geared.seconds);
  const short = await drive(10, { acceleration: 6 });
  near((await drive(10, { acceleration: 6, shifts })).seconds - short.seconds, 0.4);
});

test("a ground route loses only the time spent below cruising speed", async () => {
  near((await drive(700, { acceleration: 6 })).seconds - (await drive(700)).seconds, 3);
});

test("Harju protects the river by the airstrip and keeps the road bridge open", async () => {
  const size = 4032;
  const bytes = Uint8Array.from(readFileSync("public/navigation/harju-ground.bin")).buffer;
  const ground = await openGround(bytes);
  assert.ok(ground);
  const buffer = encodeGround(ground).slice().buffer;
  const profile = { ...truck, fordingDepth: 0.85 };
  const river = { x: 1901, y: 1282 };
  const bridge = { x: 1913, y: 1257 };
  const bank = { x: 1873, y: 1220 };
  const southBank = { x: 1952, y: 1294 };
  const border: [number, number][] = [
    [1430, 1000],
    [2260, 1000],
    [2260, 1510],
    [1430, 1510],
  ];
  const plan = (finish: typeof bank, swimKmh?: number) =>
    planOnGround(buffer.slice(0), flat, size, size, border, { ...profile, swimKmh }, bank, finish, {
      id: "harju",
    });
  assert.equal((await plan(river)).finishIssue, "water");
  assert.ok((await plan(river, 13)).route);
  assert.ok((await plan(bridge)).route);
  assert.ok((await plan(southBank)).route);
});

const manicouaganHeight = [
  "public/heights/v2/manicouagan.bin",
  "public/heights/manicouagan.bin",
].find((path) => existsSync(path));
test(
  "Manicouagan keeps a truck on the western road where the ground export marks it as grass",
  { skip: !manicouaganHeight },
  async () => {
    const size = 4031;
    const raw = readFileSync(manicouaganHeight!);
    const heights = decode(
      raw[0] === 31 ? gunzipSync(raw) : raw,
      manicouaganHeight!.includes("/v2/") ? 2 : 1,
    );
    assert.ok(heights);
    const file = Uint8Array.from(readFileSync("public/navigation/manicouagan-ground.bin")).buffer;
    const border: [number, number][] = [
      [270, 875],
      [610, 875],
      [610, 1730],
      [270, 1730],
    ];
    const { route } = await planOnGround(
      file,
      heights,
      size,
      size,
      border,
      { ...truck, kmh: 45, uphill: 0.45, fordingDepth: 0.55, clearance: 1.4 },
      { x: 365, y: 940 },
      { x: 473, y: 1605 },
      { id: "manicouagan" },
    );
    assert.ok(route);
    const y = 1280;
    const next = route.points.findIndex(
      (point, index) => point.y >= y && route.points[index - 1]?.y < y,
    );
    assert.ok(next > 0);
    const [a, b] = [route.points[next - 1], route.points[next]];
    const x = a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
    assert.ok(Math.abs(x - 433) <= 8, "truck left the western road");
  },
);

test("short road gaps are repaired without paving over water, fences or trees", () => {
  const size = 20;
  const asphalt = KINDS.indexOf("asphalt");
  const grass = KINDS.indexOf("grass");
  const ground = {
    step: 2,
    cols: size,
    rows: size,
    kind: new Uint8Array(size ** 2).fill(grass),
    depth: new Uint8Array(size ** 2),
    gap: new Uint8Array(size ** 2).fill(25),
  };
  const cell = (x: number, y: number) => y * size + x;
  for (let y = 8; y <= 10; y++) {
    for (let x = 4; x <= 15; x++) ground.kind[cell(x, y)] = asphalt;
    for (let x = 8; x <= 9; x++) ground.kind[cell(x, y)] = grass;
  }
  ground.depth[cell(8, 8)] = 3;
  ground.kind[cell(9, 8)] |= BRIDGE;
  ground.kind[cell(8, 10)] |= FENCE;
  ground.gap[cell(9, 10)] = 4;
  assert.equal(repairRoadGaps(ground), 2);
  assert.equal(ground.kind[cell(8, 9)], asphalt);
  assert.equal(ground.kind[cell(9, 9)], asphalt);
  assert.equal(ground.kind[cell(8, 8)], grass);
  assert.equal(ground.kind[cell(8, 10)], grass | FENCE);
  assert.equal(ground.kind[cell(9, 8)], grass | BRIDGE);
  assert.equal(ground.kind[cell(9, 10)], grass);
});
