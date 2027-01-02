import { test } from "node:test";
import assert from "node:assert/strict";
import { copyOf, keepIn, regroup, shiftBeside, shiftTo } from "../../src/clip.ts";

const clip = {
  map: "harju",
  objs: [
    { id: "a", g: 1, x: 100, y: 100, name: "Лёха" },
    { id: "b", g: 1, x: 160, y: 140, name: "" },
    { id: "c", g: 2, x: 120, y: 180, name: "" },
  ],
  lines: [
    {
      id: "d",
      g: 1,
      pts: [
        { x: 100, y: 100 },
        { x: 200, y: 200 },
      ],
    },
  ],
};
let n = 0;
const id = () => `n${n++}`;

test("a pasted group keeps its formation under the cursor", () => {
  const by = shiftTo(clip, { x: 1000, y: 500 }, 4000, 4000);
  const out = copyOf(clip, by, new Map([[1, 3]]), id);
  assert.deepEqual(by, { x: 850, y: 350 });
  out.objs.forEach((o, i) => {
    assert.equal(o.x - out.objs[0].x, clip.objs[i].x - clip.objs[0].x);
    assert.equal(o.y - out.objs[0].y, clip.objs[i].y - clip.objs[0].y);
  });
  assert.deepEqual(
    out.objs.map((o) => o.g),
    [3, 3, undefined],
  );
  assert.equal(out.objs[0].name, "Лёха");
  assert.equal(out.lines[0].g, 3);
  assert.equal(new Set([...out.objs, ...out.lines].map((o) => o.id)).size, 4);
  assert.equal(clip.lines[0].pts[0].x, 100);
});

test("near the edge the whole group moves back instead of being squashed", () => {
  assert.deepEqual(shiftTo(clip, { x: 3999, y: 0 }, 4000, 4000), { x: 3799, y: -100 });
  assert.deepEqual(shiftBeside(clip, 30, 4000, 4000), { x: 130, y: 0 });
  assert.deepEqual(
    shiftBeside(
      {
        ...clip,
        objs: [],
        lines: [
          {
            id: "z",
            pts: [
              { x: 300, y: 5 },
              { x: 390, y: 5 },
            ],
          },
        ],
      },
      30,
      400,
      400,
    ),
    { x: -120, y: 0 },
  );
});

test("a group from a bigger map is moved inside a smaller one without changing its shape", () => {
  const far = {
    map: "albasrah",
    objs: [
      { id: "a", x: 3800, y: 3700 },
      { id: "b", x: 3700, y: 3600 },
    ],
    lines: [],
  };
  const by = shiftBeside(far, 30, 1300, 1300);
  const out = copyOf(far, by, new Map(), id).objs;
  for (const o of out) assert.ok(o.x >= 0 && o.x < 1300 && o.y >= 0 && o.y < 1300);
  assert.equal(out[0].x - out[1].x, 100);
  assert.deepEqual(keepIn(far.objs, { x: 500, y: -50 }, 4000, 4000), { x: 199, y: -50 });
});

test("a copied squad gets a free number, and keeps its own in a phase without it", () => {
  const same = regroup(clip, new Set([1, 2]), new Set([1, 2, 4]), true);
  assert.deepEqual([...same.to], [[1, 3]]);
  const phase = regroup(clip, new Set([2]), new Set([1, 2]), true);
  assert.deepEqual([...phase.to], [[1, 1]]);
  const all = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const full = regroup(clip, all, all, true);
  assert.equal(full.full, true);
  assert.equal(full.to.size, 0);
  const red = { ...clip, objs: clip.objs.map((o) => ({ ...o, g: -1 })), lines: [] };
  assert.deepEqual([...regroup(red, new Set([-1]), new Set([-1]), true).to], [[-1, -2]]);
});
