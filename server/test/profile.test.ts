import assert from "node:assert/strict";
import { test } from "node:test";
import { CLOUD, arc, scatter, solve, weapon } from "../../src/ballistics.ts";
import { profile, ticks } from "../../src/profile.ts";

const at = (x: number, y: number, z = 0) => ({ x, y, z });
const flat = () => 0;

const shot = (id: string, d: number, high: boolean, ground: (x: number) => number = flat) => {
  const w = weapon(id);
  const s = solve(w, at(0, 0, ground(0)), at(d, 0, ground(d)), high);
  return {
    w,
    s,
    gun: { x: 0, y: 0 },
    target: { x: d, y: 0 },
    z: (p: { x: number }) => ground(p.x),
  };
};

test("ticks pick a round step that fits the range", () => {
  assert.deepEqual(ticks(0, 47), [0, 10, 20, 30, 40]);
  assert.deepEqual(ticks(100, 112), [100, 105, 110]);
  assert.deepEqual(ticks(0, 1300, 7), [0, 200, 400, 600, 800, 1000, 1200]);
});

test("a ridge between the gun and the target is marked with its height", () => {
  const p = profile(shot("mortar", 1000, true, (x) => (x > 190 && x < 210 ? 30 : 0)));
  assert.ok(p.crest);
  assert.ok(p.crest.x >= 190 && p.crest.x <= 210);
  assert.equal(p.crest.z, 30);
  assert.equal(p.gunZ, 0);
  assert.equal(p.targetZ, 0);
});

test("a high mortar arc leaves the top and the heights follow the ground", () => {
  const p = profile(shot("mortar", 1100, true, (x) => 20 * Math.sin(x / 150) + 20));
  assert.ok(p.peak && p.peak.z > 300);
  assert.equal(p.clipped, true);
  assert.ok(p.hi < 100);
  assert.ok(p.lo <= 0);
});

test("a low grenade launcher arc stays inside the chart", () => {
  const p = profile(shot("hellcannon", 400, false));
  assert.ok(p.peak);
  assert.equal(p.clipped, false);
  assert.ok(p.hi >= p.peak.z);
});

test("a wall in the way gives the spot where the shell hits it", () => {
  const p = profile(shot("hellcannon", 400, false, (x) => (x > 160 && x < 240 ? 30 : 0)));
  assert.ok(p.hit !== null && p.hit >= 155 && p.hit <= 245);
  assert.equal(p.gap, null);
  const after = Math.ceil((p.hit + 10) / p.step);
  assert.equal(p.shell[after], null);
});

test("a shell passing low over a hump reports how much room is left", () => {
  const base = shot("mortar", 1000, true);
  const h = arc(base.w, base.s, 0)(100) - 12;
  const p = profile({ ...base, z: (q) => (Math.abs(q.x - 100) < 2 ? h : 0) });
  assert.ok(p.gap);
  assert.ok(p.gap.x >= 96 && p.gap.x <= 104);
  const room = Math.round(p.gap.shell - p.gap.ground);
  assert.ok(room >= 11 && room <= 13);
});

test("ground falling away from the gun gives no room note next to the gun", () => {
  for (const d of [300, 700, 1000]) {
    const p = profile(shot("mortar", d, true, (x) => 120 - Math.min(x, 200) * 0.3));
    assert.equal(p.gap, null, String(d));
  }
  const q = profile(shot("mortar", 1000, true));
  assert.equal(q.gap, null);
});

test("overshoots behind a hump are measured from the gun along the line", () => {
  const w = weapon("ub32");
  const hill = (x: number) => (x < 501 ? 20 * Math.min(1, x / 350) : 20 - (x - 501) * 0.05);
  const s = solve(w, at(0, 0), at(501, 0, 20), false);
  const cloud = scatter(w, s, at(0, 0), at(501, 0, 20), hill, CLOUD);
  const p = profile({
    w,
    s,
    gun: { x: 0, y: 0 },
    target: { x: 501, y: 0 },
    z: (q) => hill(q.x),
    cloud,
  });
  assert.ok(p.over);
  assert.ok(p.over[0] > p.dist);
  assert.ok(p.end >= p.over[1] + 20);
  assert.ok(p.land);
});

test("an unreachable target gives the ground and no arc", () => {
  const p = profile(shot("mortar", 2000, true));
  assert.ok(p.shell.every((v) => v === null));
  assert.equal(p.peak, null);
  assert.equal(p.hit, null);
  assert.equal(p.land, null);
  assert.ok(p.ground.length > 10);
});

test("a close target still gets a hundred meters behind it", () => {
  const p = profile(shot("mortar", 60, true));
  assert.ok(p.end >= 160);
  assert.ok(ticks(0, p.end, 7).length >= 2);
});
