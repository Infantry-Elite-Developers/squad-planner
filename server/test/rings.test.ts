import assert from "node:assert/strict";
import { test } from "node:test";
import { GAP, visible } from "../../src/rings.ts";

const mortar = { inner: 3, hurt: 10, graze: 20 };

test("from far away a target shows only where the shells land, without a smudge of outlines", () => {
  assert.deepEqual(visible(mortar, 0.2), { inner: false, hurt: false, graze: false });
});

test("closer in the outlines come back one by one, the 25 damage edge first", () => {
  assert.deepEqual(visible(mortar, 0.4), { inner: false, hurt: false, graze: true });
  assert.deepEqual(visible(mortar, 0.7), { inner: false, hurt: true, graze: true });
  assert.deepEqual(visible(mortar, 3), { inner: true, hurt: true, graze: true });
});

test("two outlines on the map never stand closer than the gap", () => {
  for (let k = 0.05; k < 8; k *= 1.1)
    for (const hurt of [2, 10, 40])
      for (const graze of [hurt + 1, hurt * 2, hurt * 4]) {
        const v = visible({ inner: 3, hurt, graze }, k);
        const lines = [0, ...(v.hurt ? [hurt] : []), ...(v.graze ? [graze] : [])].map((r) => r * k);
        lines.slice(1).forEach((r, i) => assert.ok(r - lines[i] >= GAP));
      }
});

test("a weapon without damage zones shows none", () => {
  assert.deepEqual(visible({ inner: 9, hurt: 0, graze: 0 }, 5), {
    inner: true,
    hurt: false,
    graze: false,
  });
});
