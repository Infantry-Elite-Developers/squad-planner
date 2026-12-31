import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DECK,
  RAMP,
  nearestOpen,
  secondsAt,
  timeField,
  trace,
  variants,
  type Speeds,
} from "../../src/map/field.ts";

const plain = (at: (x: number, y: number) => number, side = 50): Speeds => ({
  step: 2,
  cols: side,
  rows: side,
  at: Float32Array.from({ length: side * side }, (_, i) => at(i % side, Math.floor(i / side))),
});
const near = (got: number | null | undefined, want: number, share: number) =>
  assert.ok(got != null && Math.abs(got - want) <= want * share, `${got} вместо ${want}`);

test("time grows with distance", () => {
  const field = timeField(
    plain(() => 10),
    { x: 11, y: 11 },
  )!;
  near(secondsAt(field, { x: 91, y: 11 }), 8, 0.01);
  near(secondsAt(field, { x: 81, y: 51 }), Math.hypot(70, 40) / 10, 0.03);
});

test("a longer road beats a short field", () => {
  const speeds = plain((_, y) => (y === 5 ? 20 : 5));
  const field = timeField(speeds, { x: 5, y: 25 })!;
  const route = trace(field, { x: 95, y: 25 })!;
  assert.ok(route.points.some(({ y }) => y > 9 && y < 13));
  assert.ok(route.seconds < 18);
});

test("vehicles do not squeeze between two blocked corners", () => {
  const speeds = plain((x, y) => (x + y === 49 ? 0 : 10));
  const field = timeField(speeds, { x: 5, y: 5 })!;
  assert.equal(secondsAt(field, { x: 95, y: 95 }), null);
});

test("an unreachable point has no route", () => {
  const field = timeField(
    plain((x) => (x === 25 ? 0 : 10)),
    { x: 5, y: 5 },
  )!;
  assert.equal(secondsAt(field, { x: 95, y: 5 }), null);
  assert.equal(trace(field, { x: 95, y: 5 }), null);
});

test("points outside the map have no route", () => {
  const speeds = plain(() => 10);
  const field = timeField(speeds, { x: 5, y: 5 })!;
  for (const p of [
    { x: -10, y: 5 },
    { x: 500, y: 5 },
  ]) {
    assert.equal(secondsAt(field, p), null);
    assert.equal(trace(field, p), null);
    assert.equal(timeField(speeds, p), null);
  }
});

test("a point inside a building moves to the nearest open ground", () => {
  const speeds = plain((x, y) => (x > 20 && x < 30 && y > 20 && y < 30 ? 0 : 10));
  assert.ok(speeds.at[nearestOpen(speeds, { x: 51, y: 51 })!] > 0);
  assert.equal(nearestOpen(speeds, { x: 51, y: 51 }, 4), undefined);
});

test("route time equals the time map and the line is straight", () => {
  const field = timeField(
    plain(() => 10),
    { x: 5, y: 5 },
  )!;
  const route = trace(field, { x: 95, y: 41 })!;
  near(route.arrivals!.at(-1), secondsAt(field, { x: 95, y: 41 })!, 0.03);
  assert.ok(route.points.length <= 3, `${route.points.length} точек`);
  assert.deepEqual(route.points.at(-1), { x: 95, y: 41 });
});

const twoGates = (detour: number) => {
  const side = 200;
  const speeds = plain((x, y) => {
    if (x !== 100) return 10;
    return Math.abs(y - 100) <= 1 || Math.abs(y - (100 + detour)) <= 1 ? 10 : 0;
  }, side);
  const from = timeField(speeds, { x: 41, y: 201 })!;
  const to = timeField(speeds, { x: 361, y: 201 })!;
  return variants(from, to);
};

test("a ford and a bridge are both offered", () => {
  const both = twoGates(40);
  assert.equal(both.length, 2);
  assert.ok(both[0].seconds < both[1].seconds);
  assert.ok(both[1].seconds <= both[0].seconds * 1.15);
  assert.equal(twoGates(90).length, 1);
});

test("other routes on a long way are visibly apart from the first one", () => {
  const speeds = plain(() => 10, 1000);
  const from = { x: 101, y: 1001 };
  const to = { x: 1901, y: 1001 };
  const [, ...others] = variants(timeField(speeds, from)!, timeField(speeds, to)!);
  assert.ok(others.length > 0);
  for (const { points } of others)
    assert.ok(Math.max(...points.map(({ y }) => Math.abs(y - 1001))) >= 80);
});

test("a bridge deck is inaccessible from plain terrain in both directions", () => {
  const size = 8;
  const speeds = plain((x, y) => (y === 2 && x >= 2 && x <= 4 ? 10 : 0), size);
  const side = new Uint8Array(size ** 2);
  side[2 * size + 3] = DECK;
  speeds.tiers = { cell: new Uint32Array(0), lower: new Int32Array(side.length), side };
  const land = { x: 5, y: 5 };
  const deck = { x: 7, y: 5 };
  assert.equal(secondsAt(timeField(speeds, land)!, deck), null);
  assert.equal(secondsAt(timeField(speeds, deck)!, land), null);
  side[2 * size + 2] = RAMP;
  assert.ok(trace(timeField(speeds, land)!, deck));
  assert.ok(trace(timeField(speeds, deck)!, land));
});
