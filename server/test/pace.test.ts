import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import borders from "../../src/data/borders.json" with { type: "json" };
import { decode, type Heights } from "../../src/heights.ts";
import { timeField, trace } from "../../src/map/field.ts";
import { BRIDGE, decodeGround, FENCE, KINDS, type Ground } from "../../src/map/ground.ts";
import { groundSpeeds } from "../../src/map/pace.ts";

const DEEP = 254;
const side = 200;
const flat: Heights = { w: 2, h: 2, fx: 1, fy: 1, k: 1, z: new Uint16Array(4) };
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
const field = (change: (ground: Ground) => void) => {
  const cells = side * side;
  const ground: Ground = {
    step: 2,
    cols: side,
    rows: side,
    kind: new Uint8Array(cells).fill(KINDS.indexOf("grass")),
    depth: new Uint8Array(cells),
    gap: new Uint8Array(cells).fill(255),
  };
  change(ground);
  return groundSpeeds(ground, flat, side * 2, side * 2, [], truck).at;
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

const open = (path: string) => {
  const file = readFileSync(new URL(`../../public/${path}`, import.meta.url));
  return new Uint8Array(file[0] === 0x1f ? gunzipSync(file) : file);
};

const harjuFile = ["v2/harju", "harju"].find((path) =>
  existsSync(new URL("../../public/heights/" + path + ".bin", import.meta.url)),
);
const skip = !harjuFile && "нет файла высот";

test("a truck on Harju keeps to paved roads", { skip }, (t) => {
  const ground = decodeGround(open("navigation/harju-ground.bin").buffer)!;
  const heights = decode(
    open("heights/" + harjuFile + ".bin"),
    harjuFile?.startsWith("v2/") ? 2 : 1,
  )!;
  const began = performance.now();
  const border = (borders as unknown as Record<string, [number, number][]>).harju;
  const speeds = groundSpeeds(ground, heights, 4032, 4032, border, truck);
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
      if (KINDS[ground.kind[i] & 63] === "asphalt") paved++;
      blocked = speeds.at[i] > 0 ? 0 : blocked + 1;
      assert.ok(blocked < 2, `${x}, ${y}`);
    }
  }
  t.diagnostic(
    `${Math.round(took)} мс, ${Math.round(route.metres)} м, ${Math.round(route.seconds)} с, асфальт ${Math.round((paved / all) * 100)}%`,
  );
  assert.ok(paved / all >= 0.7);
});
