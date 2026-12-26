import assert from "node:assert/strict";
import { test } from "node:test";
import type { Heights } from "../../src/heights.ts";
import { navigate } from "../../src/map/navigation.ts";
import { alBasrahSurface } from "../../src/map/navigationSurfaces.ts";

const mobility = { kmh: 36, uphill: 0.5, downhill: 0.6, start: 5 };
const terrain = (height: (x: number, y: number) => number): Heights => ({
  w: 51,
  h: 51,
  fx: 50,
  fy: 50,
  k: 1,
  z: Uint16Array.from({ length: 51 ** 2 }, (_, i) => height(i % 51, Math.floor(i / 51))),
});

test("Al Basrah's main river is blocked and its road bridges are passable", () => {
  const surface = alBasrahSurface(4000, 4000);
  assert.equal(surface({ x: 680 * 4, y: 244 * 4 }), "water");
  assert.equal(surface({ x: 650 * 4, y: 443 * 4 }), "bridge");
  assert.equal(surface({ x: 748 * 4, y: 742 * 4 }), "bridge");
  assert.equal(surface({ x: 322 * 4, y: 193 * 4 }), "road");
});

test("routing crosses water only via a bridge", () => {
  const route = navigate(
    terrain(() => 0),
    100,
    100,
    [],
    mobility,
    { x: 20, y: 30 },
    { x: 80, y: 30 },
    ({ x, y }) => (x >= 42 && x <= 58 ? (Math.abs(y - 60) <= 3 ? "bridge" : "water") : "ground"),
  );
  assert.ok(route);
  assert.ok(route.points.some(({ x, y }) => x === 50 && y === 60));
});

test("a longer road wins when its travel time is lower", () => {
  const route = navigate(
    terrain(() => 0),
    100,
    100,
    [],
    { ...mobility, offRoad: 0.5 },
    { x: 10, y: 40 },
    { x: 90, y: 40 },
    ({ y }) => (Math.abs(y - 30) <= 3 ? "road" : "ground"),
  );
  assert.ok(route);
  assert.ok(route.metres > 80);
  assert.ok(route.seconds < 21);
});

test("navigation preserves endpoints and estimates flat travel time", () => {
  const start = { x: 7, y: 30 };
  const finish = { x: 86, y: 30 };
  const route = navigate(
    terrain(() => 0),
    100,
    100,
    [],
    mobility,
    start,
    finish,
  );
  assert.ok(route);
  assert.deepEqual(route.points[0], start);
  assert.deepEqual(route.points.at(-1), finish);
  assert.equal(route.metres, 79);
  assert.ok(Math.abs(route.seconds - 12.9) < 1e-8);
});

test("navigation goes around a steep ridge", () => {
  const heights = terrain((x, y) => (x >= 22 && x <= 27 && y < 30 ? 50 : 0));
  const route = navigate(heights, 100, 100, [], mobility, { x: 20, y: 30 }, { x: 80, y: 30 });
  assert.ok(route);
  assert.ok(route.points.some(({ y }) => y >= 60));
  assert.ok(route.metres > 60);
});

test("navigation rejects endpoints outside the layer boundary", () => {
  const border: [number, number][] = [
    [0, 0],
    [60, 0],
    [60, 100],
    [0, 100],
  ];
  assert.equal(
    navigate(
      terrain(() => 0),
      100,
      100,
      border,
      mobility,
      { x: 20, y: 20 },
      { x: 80, y: 20 },
    ),
    null,
  );
});
