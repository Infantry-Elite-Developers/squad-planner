import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeGround, KINDS } from "../../src/map/ground.ts";
import { planOnGround } from "../../src/map/groundRoute.ts";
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
