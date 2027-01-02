import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import {
  CLOUD,
  WEAPONS,
  aim,
  blast,
  blocked,
  flight,
  own,
  reach,
  ring,
  scatter,
  solve,
  weapon,
  zone,
} from "../../src/ballistics.ts";
import { decode, encode, heightAt } from "../../src/heights.ts";

const at = (x: number, y: number, z = 0) => ({ x, y, z });

test("a mortar on flat ground gives the elevation in mils", () => {
  const m = weapon("mortar");
  const s = solve(m, at(0, 0), at(0, -1000), true);
  assert.equal(aim(m, s.angle), "1121");
  assert.equal(Math.round(s.dist), 1000);
  assert.equal(Math.round(reach(m)), 1237);
});

test("a target higher than the mortar shortens its reach", () => {
  const m = weapon("mortar");
  assert.notEqual(aim(m, solve(m, at(0, 0), at(1200, 0), true).angle), "");
  assert.equal(aim(m, solve(m, at(0, 0), at(1200, 0, 60), true).angle), "");
  assert.equal(aim(m, solve(m, at(0, 0), at(1300, 0), true).angle), "");
});

test("the range ring stops where the shell burns out", () => {
  const mk = weapon("m1151-mk19");
  const far = reach(mk);
  assert.ok(far > 4100 && far < 4200);
  assert.notEqual(aim(mk, solve(mk, at(0, 0), at(far - 5, 0), false).angle), "");
  assert.equal(aim(mk, solve(mk, at(0, 0), at(far + 5, 0), false).angle), "");
});

test("a trajectory switch is offered only where both trajectories can hit", () => {
  for (const w of WEAPONS) {
    if (!w.both) continue;
    for (const high of [true, false]) {
      const hits = [];
      for (let d = 10; d < reach(w, high); d += 10) {
        if (!isNaN(solve(w, at(0, 0), at(d, 0), high).angle)) hits.push(d);
      }
      assert.ok(hits.length > 0, `${w.id} ${high ? "high" : "low"}`);
    }
  }
});

test("the drawn flight starts at the barrel and lands on the target", () => {
  for (const id of ["mortar", "hellcannon", "mk19", "ub32"]) {
    const w = weapon(id);
    const s = solve(w, at(0, 0, 40), at(600, 0, 25), w.high);
    const air = flight(w, s, 40, 100);
    assert.ok(Math.abs(air[0] - 40 - w.lift) < 1e-6, id);
    assert.ok(Math.abs(air[100] - 25) < 0.5, `${id} lands at ${air[100]}`);
    assert.ok(Math.max(...air) > 40, id);
  }
});

function rocket(th: number) {
  const w = weapon("ub32");
  const g = 9.78 * w.gs;
  let x = 0;
  let z = w.lift;
  let vx = 300 * Math.cos(th);
  let vz = 300 * Math.sin(th);
  const dt = 1e-4;
  for (let t = 0; t < 30; t += dt) {
    const ax = t < 2 ? -50 * Math.cos(th) : 0;
    const az = -g - (t < 2 ? 50 * Math.sin(th) : 0);
    const nz = z + vz * dt;
    if (vz < 0 && nz < 0) return x + vx * dt * (z / (z - nz));
    x += vx * dt;
    z = nz;
    vx += ax * dt;
    vz += az * dt;
  }
  return NaN;
}

test("ub-32 rockets slow down for two seconds and the aim has no jump at 500 m", () => {
  const w = weapon("ub32");
  const angle = (d: number) => solve(w, at(0, 0), at(d, 0), false).angle;
  for (const d of [200, 400, 499, 501, 900, 1500]) {
    const lands = rocket(angle(d));
    assert.ok(Math.abs(lands - d) < 2, `${d} m lands at ${lands}`);
  }
  assert.ok(Math.abs(angle(499) - angle(501)) < (0.05 * Math.PI) / 180);
});

test("rockets that clear a hump and fly on down the slope behind the target overshoot", () => {
  const w = weapon("ub32");
  const from = at(0, 0);
  const to = at(501, 0, 20);
  const s = solve(w, from, to, false);
  const hill = (x: number) => (x < 501 ? 20 * Math.min(1, x / 350) : 20 - (x - 501) * 0.05);
  const cloud = scatter(w, s, from, to, hill, CLOUD);
  const over = cloud.filter((p) => p.over);
  assert.ok(cloud.some((p) => !p.ok));
  assert.ok(over.length > 0);
  assert.ok(over.every((p) => p.ok && p.x > to.x + 100));
  const level = solve(w, from, at(501, 0), false);
  const flat = scatter(w, level, from, at(501, 0), () => 0, CLOUD);
  assert.ok(flat.every((p) => p.ok && !p.over));
});

test("a damage zone wraps every landing point", () => {
  const z = zone([at(0, 0), at(100, 0), at(50, 30)], 10);
  const xs = z.map((p) => p.x);
  const ys = z.map((p) => p.y);
  assert.ok(Math.abs(Math.min(...xs) + 10) < 0.5 && Math.abs(Math.max(...xs) - 110) < 0.5);
  assert.ok(Math.abs(Math.min(...ys) + 10) < 0.5 && Math.abs(Math.max(...ys) - 40) < 0.5);
  assert.deepEqual(zone([], 10), []);
});

test("grad rockets hurt everyone inside their ten meter blast and kill closer in", () => {
  const g = weapon("grad").shell;
  assert.ok(Math.abs(blast(g, 25) - 10) < 0.1);
  assert.ok(Math.abs(blast(g, 30) - 10) < 0.1);
  assert.ok(Math.abs(blast(g, 100) - 7.45) < 0.1);
  assert.equal(blast(g, 300), 0);
  assert.equal(blast(own({ v: 110, gs: 1, moa: 50, unit: "deg" }).shell, 25), 0);
});

test("a gun never gets an aim its barrel cannot reach", () => {
  const shot = (id: string, d: number, high: boolean) => {
    const w = weapon(id);
    return aim(w, solve(w, at(0, 0), at(d, 0), high).angle);
  };
  for (const id of ["m121", "tech-mortar"]) {
    assert.equal(shot(id, 250, false), "", id);
    assert.notEqual(shot(id, 800, true), "", id);
    assert.equal(weapon(id).both, false, id);
  }
  for (const id of ["grad", "tech-ub32"]) {
    assert.equal(shot(id, 1000, true), "", id);
    assert.notEqual(shot(id, 1000, false), "", id);
    assert.equal(weapon(id).both, false, id);
  }
  const far = reach(weapon("mk19"));
  assert.ok(far > 3580 && far < 3680, String(far));
});

test("a target above the gun that is hit on the way up is within reach", () => {
  const w = weapon("m1117");
  const s = solve(w, at(1323, 1161), at(1444, 1042, 84), false);
  assert.ok(Math.abs(Number(aim(w, s.angle)) - 26.7) < 0.3, aim(w, s.angle));
  assert.ok(s.tof > 0.6 && s.tof < 1, String(s.tof));
});

test("the time of flight counts the tilt of the barrel", () => {
  const w = weapon("tech-mortar");
  const s = solve(w, at(0, 0), at(900, 0), true);
  assert.ok(Math.abs(s.tof - 20.7) < 0.1, String(s.tof));
});

test("an aim below the horizon reads as minus degrees and minutes", () => {
  const b = weapon("btr4-ags");
  const r = Math.PI / 180;
  assert.equal(aim(b, (-17 / 60) * r), "-0°17'");
  assert.equal(aim(b, -1.5 * r), "-1°30'");
  assert.equal(aim(b, (59.8 / 60) * r), "1°00'");
  assert.equal(aim(b, -0.001 * r), "0°00'");
  assert.equal(aim(weapon("mk19"), -0.01 * r), "0.0");
  assert.equal(aim(weapon("mk19"), -1.26 * r), "-1.3");
});

test("a fast gun of your own shows the range of its flat shot", () => {
  assert.ok(reach(own({ v: 900, gs: 1, moa: 0, unit: "deg" })) > 50000);
});

test("a ridge on the way blocks a low shot but not a high one", () => {
  const w = weapon("hellcannon");
  const flat = Array(101).fill(0);
  const ridge = flat.map((_, i) => (i > 40 && i < 60 ? 30 : 0));
  const low = flight(w, solve(w, at(0, 0), at(400, 0), false), 0, 100);
  const high = flight(w, solve(w, at(0, 0), at(400, 0), true), 0, 100);
  assert.equal(blocked(low, flat), -1);
  assert.ok(blocked(low, ridge) > 40);
  assert.equal(blocked(high, ridge), -1);
});

test("hard mode with mortar numbers aims like the mortar, double gravity needs a steeper barrel", () => {
  const m = weapon("mortar");
  const one = own({ v: 110, gs: 1, moa: 50, unit: "mil" });
  const two = own({ v: 110, gs: 2, moa: 50, unit: "mil" });
  const shot = (w: typeof m, d: number, high: boolean) =>
    aim(w, solve(w, at(0, 0), at(0, -d), high).angle);
  assert.equal(shot(one, 1000, true), shot(m, 1000, true));
  assert.equal(shot(own({ v: 110, gs: 1, moa: 50, unit: "deg" }), 1000, true), "63.1");
  assert.equal(shot(two, 1000, true), "");
  assert.ok(Number(shot(two, 500, false)) > Number(shot(one, 500, false)));
});

test("on flat ground the spread outline is the usual ellipse and every shell arrives", () => {
  const w = weapon("hellcannon");
  const from = at(0, 0);
  const to = at(400, 0);
  const s = solve(w, from, to, false);
  const edge = scatter(w, s, from, to, () => 0, ring(1));
  const xs = edge.map((p) => p.x);
  const ys = edge.map((p) => p.y);
  assert.ok(edge.every((p) => p.ok && !p.over));
  assert.ok(Math.abs(Math.max(...ys) - s.across / 2) < 1);
  assert.ok(Math.abs((Math.max(...xs) - Math.min(...xs)) / 2 - s.along / 2) < 2);
  assert.ok(scatter(w, s, from, to, () => 0, CLOUD).every((p) => p.ok));
});

test("a wall on the way cuts off part of the spread and those shells land on it", () => {
  const w = weapon("hellcannon");
  const from = at(0, 0);
  const to = at(400, 0);
  const s = solve(w, from, to, false);
  const wall = (x: number) => (x > 180 && x < 220 ? 23 : 0);
  const cloud = scatter(w, s, from, to, wall, CLOUD);
  const lost = cloud.filter((p) => !p.ok);
  assert.ok(lost.length > 30 && lost.length < 120);
  assert.ok(lost.every((p) => p.x >= 179 && p.x <= 221));
});

test("every gun in the list has a faction line and its own id", () => {
  for (const w of WEAPONS) assert.ok(w.who.length > 0, w.id);
  assert.equal(new Set(WEAPONS.map((w) => w.id)).size, WEAPONS.length);
});

const markers = new URL("../../public/markers/", import.meta.url);

test(
  "every gun in the list has a map icon file",
  { skip: !existsSync(markers) && "markers.zip is not unpacked" },
  () => {
    const missing = WEAPONS.filter(
      (w) => !existsSync(new URL(`default/${w.icon}.svg`, markers)),
    ).map((w) => w.id);
    assert.deepEqual(missing, []);
  },
);

test("bearing counts clockwise from north", () => {
  const m = weapon("mortar");
  const b = (x: number, y: number) => solve(m, at(500, 500), at(x, y), true).bearing;
  assert.equal(b(500, 100), 0);
  assert.equal(b(900, 500), 90);
  assert.equal(b(500, 900), 180);
  assert.equal(b(100, 500), 270);
});

test("weapons show elevation in their own units", () => {
  const ags = weapon("btr4-ags");
  const s = solve(ags, at(0, 0), at(0, -600), false);
  assert.match(aim(ags, s.angle), /^\d+°\d\d'$/);
  const hc = weapon("hellcannon");
  assert.match(aim(hc, solve(hc, at(0, 0), at(0, -600), true).angle), /^\d+\.\d$/);
});

test("a heightmap file decodes and is read between its samples", () => {
  const z = Uint16Array.of(10, 20, 30, 40, 50, 60);
  const buf = encode({ w: 3, h: 2, fx: 2, fy: 1, k: 0.5, z });
  const m = decode(buf);
  assert.ok(m);
  assert.equal(heightAt(m, 0, 0, 100, 100), 5);
  assert.equal(heightAt(m, 50, 0, 100, 100), 10);
  assert.equal(heightAt(m, 25, 50, 100, 100), 15);
  assert.equal(decode(buf.subarray(0, 20)), null);
  const steep = Uint16Array.of(65535, 0, 3, 40000, 65535, 1);
  assert.deepEqual(decode(encode({ w: 3, h: 2, fx: 2, fy: 1, k: 1, z: steep }))!.z, steep);
});

test("every map on the list gets heights from the heights tool", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  const ids = [...read("src/map/maps.ts").matchAll(/id: "(\w+)"/g)].map((m) => m[1]);
  const tool = read("tools/heights.ts");
  assert.deepEqual(
    ids.filter((id) => !tool.includes(`  ${id}: [`)),
    [],
  );
});
