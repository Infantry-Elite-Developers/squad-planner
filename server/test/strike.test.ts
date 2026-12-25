import { test } from "node:test";
import assert from "node:assert/strict";
import { bends, curve, strike } from "../../src/strike.ts";

const line = [
  { x: 0, y: 0 },
  { x: 1000, y: 0 },
];
const size = (pts: { x: number; y: number }[], scale: number) => {
  const ys = pts.map((p) => p.y * scale);
  return Math.max(...ys) - Math.min(...ys);
};

test("the strike arrow keeps its width on screen at any zoom", () => {
  const far = size(strike(line, 0.25), 0.25);
  for (const scale of [0.5, 1, 2, 4])
    assert.ok(Math.abs(size(strike(line, scale), scale) - far) < 0.01);
});

test("a short strike arrow shrinks instead of turning into a bare head", () => {
  const out = strike([line[0], { x: 40, y: 0 }], 0.25);
  assert.ok(size(out, 1) < 40);
  assert.ok(out.every((p) => p.x >= -0.01 && p.x <= 40.01));
});

test("the strike arrow head has the same length however the arrow is bent", () => {
  const bent = [line[0], { x: 400, y: 300 }, line[1]];
  for (const pts of [line, bent]) {
    const out = strike(pts, 1);
    const tip = out.findIndex((p) => p.x === 1000 && p.y === 0);
    const [a, b] = [out[tip - 1], out[tip + 1]];
    const head = Math.hypot((a.x + b.x) / 2 - 1000, (a.y + b.y) / 2);
    assert.ok(Math.abs(head - 38) < 1.5, String(head));
  }
});

test("handles for bending a strike sit on the arrow itself", () => {
  const pts = [line[0], { x: 400, y: 300 }, line[1]];
  const on = curve(pts);
  const at = bends(pts);
  assert.equal(at.length, 2);
  assert.ok(at.every((p) => on.some((q) => q.x === p.x && q.y === p.y)));
});
