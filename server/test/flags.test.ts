import assert from "node:assert/strict";
import { test } from "node:test";
import { inkOf, readable, ringOf, type Sign } from "../../src/map/flags.ts";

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
