import assert from "node:assert/strict";
import { test } from "node:test";
import { inkOf, readable, ringOf, spread, type Sign } from "../../src/map/flags.ts";

const sign = (x: number, y: number, rank = 2): Sign => ({
  pin: { x: x - 13, y: y - 13, w: 26, h: 26 },
  text: { x: x - 40, y: y + 17, w: 80, h: 26 },
  rank,
});

test("points next to each other in a lane never share a color", () => {
  for (let step = 1; step < 12; step++) assert.notEqual(inkOf(step), inkOf(step + 1));
});

test("a point that may be second or third wears both colors", () => {
  const ring = ringOf([2, 3]);
  assert.ok(ring.includes(`${inkOf(2)} 0% 50%`));
  assert.ok(ring.includes(`${inkOf(3)} 50% 100%`));
});

test("of two names in one place the picked or next point keeps its own", () => {
  const rest = sign(0, 0, 2);
  const next = sign(50, 0, 1);
  assert.deepEqual([...readable([rest, next])], [next]);
});

test("a name does not lie on top of another point, far apart both are shown", () => {
  const top = sign(0, 0);
  const below = sign(0, 30);
  assert.deepEqual([...readable([top, below])], [below]);
  assert.equal(readable([sign(0, 0), sign(200, 0)]).size, 2);
});

test("every point of the longest lane has its own color", () => {
  const steps = Array.from({ length: 8 }, (_, i) => inkOf(i + 1));
  assert.equal(new Set(steps).size, 8);
});

const covered = (signs: Sign[]) => {
  const moved = spread(signs);
  const at = signs.map(({ pin }, i) => ({ ...pin, x: pin.x + moved[i].x, y: pin.y + moved[i].y }));
  return at.some((a, i) =>
    at.some(
      (b, j) =>
        j > i &&
        Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 5 &&
        Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 5,
    ),
  );
};

test("points in the same place move apart so that both numbers can be read", () => {
  assert.ok(!covered([sign(0, 0), sign(0, 0)]));
  assert.ok(!covered([sign(0, 0), sign(8, 3), sign(-4, 10)]));
});

test("a picked point stays where it is and the other one gives way", () => {
  const [picked, other] = spread([sign(0, 0, 0), sign(4, 0)]);
  assert.deepEqual(picked, { x: 0, y: 0 });
  assert.ok(other.x > 10);
});

test("points that do not cover each other stay in place, and nothing goes far from its zone", () => {
  assert.deepEqual(spread([sign(0, 0), sign(60, 0)]), [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ]);
  const pile = Array.from({ length: 12 }, () => sign(0, 0));
  for (const { x, y } of spread(pile)) assert.ok(Math.hypot(x, y) <= 26.01);
});
