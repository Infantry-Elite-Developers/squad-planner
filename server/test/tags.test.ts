import assert from "node:assert/strict";
import { test } from "node:test";
import { arrange } from "../../src/tags.ts";

const view = { x: 0, y: 0, w: 1000, h: 800 };
const pin = (x: number, y: number) => ({ x: x - 14, y: y - 12, w: 28, h: 34 });
const tag = (x: number, y: number) => ({ x, y, w: 40, h: 20 });
const big = (x: number, y: number) => ({ x, y, w: 90, h: 48 });

test("a lone target has its label on the right, at the right edge of the map on the left", () => {
  assert.equal(arrange(big(500, 400), [], [pin(500, 400)], view).main, "right");
  assert.equal(arrange(big(950, 400), [], [pin(950, 400)], view).main, "left");
});

test("the big label turns to the side where it covers less of the other targets", () => {
  const pins = [pin(500, 400), pin(570, 405)];
  assert.equal(arrange(big(500, 400), [], pins, view).main, "left");
});

test("a small label goes left when the right is taken and hides when both sides are", () => {
  const right = pin(545, 400);
  const left = pin(455, 400);
  const own = pin(500, 400);
  assert.deepEqual(arrange(null, [tag(500, 400)], [own], view).rest, ["right"]);
  assert.deepEqual(arrange(null, [tag(500, 400)], [own, right], view).rest, ["left"]);
  assert.deepEqual(arrange(null, [tag(500, 400)], [own, right, left], view).rest, [null]);
});

test("small labels never lie on the big one or on each other", () => {
  const pts = [400, 412, 424, 436].map((y) => tag(500, y));
  const { main, rest } = arrange(
    big(500, 450),
    pts,
    pts.map((t) => pin(t.x, t.y)),
    view,
  );
  assert.equal(main, "right");
  assert.ok(rest.filter(Boolean).length < pts.length);
  const seen = rest.flatMap((s, i) => (s ? [`${s}${Math.floor(pts[i].y / 22)}`] : []));
  assert.equal(new Set(seen).size, seen.length);
});
