import assert from "node:assert/strict";
import { test } from "node:test";
import { CLOUD, arc, scatter, solve, weapon } from "../../src/ballistics.ts";
import { heightAxis, profile, spread, squeeze, ticks } from "../../src/profile.ts";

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

test("a high mortar arc is marked tall and the heights follow the ground", () => {
  const p = profile(shot("mortar", 1100, true, (x) => 20 * Math.sin(x / 150) + 20));
  assert.ok(p.peak && p.peak.z > 300);
  assert.equal(p.tall, true);
  assert.ok(p.hi < 100);
  assert.ok(p.lo <= 0);
});

test("a low grenade launcher arc stays inside the chart", () => {
  const p = profile(shot("hellcannon", 400, false));
  assert.ok(p.peak);
  assert.equal(p.tall, false);
  assert.ok(p.hi >= p.peak.z);
});

test("a high mortar arc keeps the ground to scale in the lower part of the chart", () => {
  const p = profile(shot("mortar", 1100, true, (x) => 20 * Math.sin(x / 150) + 20));
  const a = heightAxis(p, 240);
  assert.ok(p.peak);
  assert.equal(a.y(p.lo), 0);
  assert.ok(Math.abs(a.y(p.hi) - 0.65) < 1e-9);
  assert.ok(a.top > a.y(p.hi) && a.top < 1);
  const near = (v: number) => a.y(v + 10) - a.y(v);
  assert.ok(Math.abs(near(p.lo) - near(p.hi - 10)) < 1e-9);
});

test("a low arc keeps one straight height scale", () => {
  const p = profile(shot("hellcannon", 400, false));
  const a = heightAxis(p, 240);
  assert.equal(a.y(p.lo), 0);
  assert.ok(Math.abs(a.y(p.hi) - 1) < 1e-9);
  assert.ok(Math.abs(a.y((p.lo + p.hi) / 2) - 0.5) < 1e-9);
});

test("height marks stop where the chart stops being to scale", () => {
  const p = profile(shot("mortar", 1100, true, (x) => 20 * Math.sin(x / 150) + 20));
  const a = heightAxis(p, 240);
  assert.ok(a.ticks.length >= 2);
  assert.ok(a.ticks.every((v) => v >= p.lo && v <= p.hi));
  const ys = a.ticks.map((v) => a.y(v) * 240);
  ys.slice(1).forEach((y, i) => assert.ok(y - ys[i] >= 28, `${y} ${ys[i]}`));
});

const dome = (h: number, a = 10, b = 30, n = 100): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [t * 1000, a + (b - a) * t + 4 * h * t * (1 - t)];
  });
const py = (v: number) => 300 - 3 * v;
const line = (i: number) => py(10 + (20 * i) / 100);

test("a high flight is drawn as a dome squeezed under the top of the chart, from the gun to the target", () => {
  const f = dome(500);
  const ys = squeeze(f, py, 20)(f);
  assert.equal(ys[0], py(10));
  assert.equal(ys[100], py(30));
  assert.ok(ys.every((y) => y >= 20 - 1e-9));
  assert.ok(Math.min(...ys) < 20.5);
  const apex = ys.indexOf(Math.min(...ys));
  assert.ok(apex > 40 && apex < 60, String(apex));
  ys.slice(1, apex + 1).forEach((y, i) => assert.ok(y < ys[i]));
  ys.slice(apex + 1).forEach((y, i) => assert.ok(y > ys[apex + i]));
});

test("the squeezed flight stays round like a real one instead of a box with straight sides", () => {
  const f = dome(500);
  const ys = squeeze(f, py, 20)(f);
  const rise = (i: number) => line(i) - ys[i];
  assert.ok(rise(10) / rise(50) < 0.6, String(rise(10) / rise(50)));
});

test("a low flight is drawn to the same scale as the ground", () => {
  const f = dome(20);
  const ys = squeeze(f, py, 20)(f);
  ys.forEach((y, i) => assert.ok(Math.abs(y - py(f[i][1])) < 1e-9));
});

test("the squeezed flight is never drawn higher over the ground than it really flies", () => {
  const f = dome(500);
  const ys = squeeze(f, py, 20)(f);
  ys.forEach((y, i) => {
    const u = f[i][1] - (10 + (20 * i) / 100);
    assert.ok(line(i) - y <= 3 * u + 1e-9, `${i}`);
  });
});

test("a squeezed flight is not drawn into a hill it flies over", () => {
  const f = dome(500);
  const floor = f.map(([x]) => (x > 900 && x < 1000 ? 60 : 0));
  const fly = squeeze(f, py, 20);
  assert.ok(fly(f)[95] > py(60));
  const ys = fly(f, floor);
  ys.forEach((y, i) => {
    if (f[i][1] > floor[i]) assert.ok(y <= py(floor[i]) - 1.5 + 1e-9, `${i}`);
  });
});

test("another shell of the spread is squeezed the same way from the gun to where it lands", () => {
  const f = dome(500);
  const other = dome(520, 10, 25).map(([x, v]): [number, number] => [x * 1.03, v]);
  const ys = squeeze(f, py, 20)(other);
  assert.equal(ys[0], py(10));
  assert.ok(Math.abs(ys[100] - py(25)) < 1e-9);
  assert.ok(Math.min(...ys) < 25);
});

test("labels that would overlap are lifted above the earlier ones", () => {
  const ys = spread([
    { x: 600, y: 100, w: 40, h: 14 },
    { x: 610, y: 104, w: 60, h: 14 },
    { x: 200, y: 104, w: 40, h: 14 },
    { x: 590, y: 98, w: 30, h: 14 },
  ]);
  assert.equal(ys[0], 100);
  assert.ok(ys[1] + 14 <= 100);
  assert.equal(ys[2], 104);
  assert.ok(ys[3] + 14 <= ys[1] || ys[3] >= ys[1] + 14);
  assert.ok(ys[3] + 14 <= 100);
});

test("labels at fractional heights are lifted once and do not hang", () => {
  const ys = spread([
    { x: 0, y: 0.1, w: 10, h: 15 },
    { x: 0, y: 0.2, w: 10, h: 15 },
  ]);
  assert.equal(ys[0], 0.1);
  assert.ok(ys[1] <= 0.1 - 15);
});

test("the flight ends exactly on the target when nothing is in the way", () => {
  const p = profile(shot("mortar", 1000, true));
  assert.deepEqual(p.flight.at(-1), [p.dist, p.targetZ]);
  assert.equal(p.flight.filter(([x]) => x === p.dist).length, 1);
});

test("a flight stopped by a wall ends where it hits the wall", () => {
  const p = profile(shot("hellcannon", 400, false, (x) => (x > 160 && x < 240 ? 30 : 0)));
  assert.equal(p.flight.at(-1)?.[0], p.hit);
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

test("a small bump right next to the gun gives no room note", () => {
  const p = profile(shot("mortar", 1000, true, (x) => (Math.abs(x - 11) < 2 ? 1.5 : 0)));
  assert.equal(p.gap, null);
});

test("a wall right next to the gun still gets its room note", () => {
  const p = profile(shot("mortar", 1000, true, (x) => (Math.abs(x - 11) < 2 ? 12 : 0)));
  assert.ok(p.gap);
  assert.ok(p.gap.x >= 9 && p.gap.x <= 13);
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
