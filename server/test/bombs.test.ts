import assert from "node:assert/strict";
import { test } from "node:test";
import { bombDrops, capsule } from "../../src/map/bombs.ts";

test("bombs land 25 m apart from the start of the run however long it is", () => {
  const a = { x: 100, y: 100 };
  for (const len of [20, 60, 120])
    assert.deepEqual(bombDrops(a, { x: 100, y: 100 + len }, 2), [a, { x: 100, y: 125 }]);
  assert.deepEqual(bombDrops(a, a, 2), [a, a]);
});

test("the strike area keeps its radius around the whole run", () => {
  const a = { x: 100, y: 100 };
  const b = { x: 160, y: 180 };
  const away = (p: { x: number; y: number }) => {
    const t = Math.min(Math.max(((p.x - a.x) * 60 + (p.y - a.y) * 80) / 10000, 0), 1);
    return Math.hypot(p.x - a.x - 60 * t, p.y - a.y - 80 * t);
  };
  const area = capsule(a, b, 10);
  for (const p of area) assert.ok(Math.abs(away(p) - 10) < 1e-6);
  assert.ok(Math.max(...area.map((p) => p.y)) > 189);
  assert.ok(Math.min(...area.map((p) => p.y)) < 91);
});
