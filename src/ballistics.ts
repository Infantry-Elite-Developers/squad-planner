export type Shell = {
  v: number;
  min: number;
  moa: number;
  dmg: number;
  low: number;
  r: [number, number];
  off: number;
  fall: number;
};

export type Weapon = {
  id: string;
  name: string;
  icon: string;
  unit: "mil" | "deg" | "degMin";
  high: boolean;
  both: boolean;
  limits: [number, number];
  gs: number;
  dec: number;
  decT: number;
  lift: number;
  tilt: number;
  life: number;
  salvo?: number;
  shell: Shell;
};

export type Spot = { x: number; y: number; z: number };

export type Solution = {
  dist: number;
  bearing: number;
  dh: number;
  angle: number;
  tof: number;
  across: number;
  along: number;
};

export const G = 9.78;

const shell = (
  v: number,
  min: number,
  moa: number,
  dmg: number,
  r: [number, number],
  off: number,
  fall: number,
  low = 0,
): Shell => ({ v, min, moa, dmg, low, r, off, fall });

const MORTAR = shell(110, 51, 50, 350, [0, 40], 1, 7);
const ROCKET = shell(300, 0, 300, 115, [5, 18], 0.2, 1);

export const WEAPONS: Weapon[] = [
  {
    id: "mortar",
    name: "Миномёт 81 мм",
    icon: "deployables/deployable_mortars",
    unit: "mil",
    high: true,
    both: false,
    limits: [45, 88.875],
    gs: 1,
    dec: 0,
    decT: 0,
    lift: 1,
    tilt: 0,
    life: 40,
    shell: MORTAR,
  },
  {
    id: "ub32",
    name: "UB-32",
    icon: "deployables/deployable_ub32rockets",
    unit: "deg",
    high: false,
    both: false,
    limits: [-25, 35],
    gs: 2,
    dec: 50,
    decT: 2,
    lift: 1,
    tilt: 0,
    life: 20,
    salvo: 32,
    shell: ROCKET,
  },
  {
    id: "hellcannon",
    name: "Hell Cannon",
    icon: "deployables/deployable_hellcannon",
    unit: "deg",
    high: true,
    both: true,
    limits: [10, 90],
    gs: 1,
    dec: 0,
    decT: 0,
    lift: 1.5,
    tilt: 0,
    life: 40,
    shell: shell(95, 0, 100, 125, [1, 50], 2, 1, 1),
  },
  {
    id: "tech-mortar",
    name: "Техничка с миномётом",
    icon: "vehicles/map_jeep_artillery",
    unit: "deg",
    high: true,
    both: true,
    limits: [-45, 135],
    gs: 1,
    dec: 0,
    decT: 0,
    lift: 2.5,
    tilt: 5,
    life: 40,
    shell: MORTAR,
  },
  {
    id: "tech-ub32",
    name: "Техничка с UB-32",
    icon: "vehicles/T_SPA-UB32_Car",
    unit: "deg",
    high: false,
    both: true,
    limits: [-45, 135],
    gs: 2,
    dec: 50,
    decT: 2,
    lift: 2.5,
    tilt: 0,
    life: 20,
    salvo: 32,
    shell: ROCKET,
  },
  {
    id: "grad",
    name: "БМ-21 Град",
    icon: "vehicles/T_map_truck_artillery",
    unit: "deg",
    high: false,
    both: true,
    limits: [-45, 135],
    gs: 2,
    dec: 0,
    decT: 0,
    lift: 3,
    tilt: 0,
    life: 20,
    salvo: 40,
    shell: shell(200, 0, 200, 250, [2, 10], 2, 1, 30),
  },
  {
    id: "m121",
    name: "M1064 M121",
    icon: "vehicles/T_map_trackedapc_artillery",
    unit: "deg",
    high: true,
    both: true,
    limits: [-45, 85.3],
    gs: 1,
    dec: 0,
    decT: 0,
    lift: 3,
    tilt: 0,
    life: 40,
    shell: shell(142, 340, 40, 400, [0, 40], 1, 7),
  },
  {
    id: "mk19",
    name: "MK19 RWS",
    icon: "vehicles/map_jeep_turret",
    unit: "deg",
    high: false,
    both: false,
    limits: [-45, 85.3],
    gs: 1,
    dec: 0,
    decT: 0,
    lift: 4,
    tilt: 0.984,
    life: 20,
    shell: shell(230, 10, 50, 115, [1, 15], 0.08, 1),
  },
  {
    id: "btr4-ags",
    name: "БТР-4 с АГС",
    icon: "vehicles/map_apc",
    unit: "degMin",
    high: false,
    both: false,
    limits: [-45, 135],
    gs: 1,
    dec: 0,
    decT: 0,
    lift: 3.4,
    tilt: 0.73459689,
    life: 20,
    shell: shell(190, 0, 15, 115, [1, 15], 0.08, 1),
  },
];

export type Own = { v: number; gs: number; moa: number; unit: "deg" | "mil" };

export const OWN: Own = { v: 110, gs: 1, moa: 50, unit: "deg" };

export const own = (o: Own): Weapon => ({
  id: "own",
  name: "Хард режим",
  icon: "",
  unit: o.unit,
  high: true,
  both: true,
  limits: [-90, 90],
  gs: o.gs,
  dec: 0,
  decT: 0,
  lift: 1,
  tilt: 0,
  life: 100,
  shell: shell(o.v, 0, o.moa, 0, [0, 0], 0, 1),
});

export const weapon = (id: string) => WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

const decelDist = (w: Weapon) => w.shell.v * w.decT - 0.5 * w.dec * w.decT ** 2;

export function speed(w: Weapon, d: number) {
  const s = w.shell;
  const dd = decelDist(w);
  if (dd === 0 || d <= 0) return s.v;
  if (d <= dd) return (w.dec * d) / (s.v - Math.sqrt(s.v ** 2 - 2 * w.dec * d));
  const end = s.v - w.dec * w.decT;
  return d / (w.decT + (d - dd) / end);
}

function last(A: number, B: number, C: number, lo: number, hi: number) {
  const D = B * B - 4 * A * C;
  if (D < 0) return NaN;
  const r = Math.sqrt(D);
  const ts = (A ? [(-B + r) / (2 * A), (-B - r) / (2 * A)] : [-C / B]).filter(
    (t) => t >= lo && t <= hi,
  );
  return ts.length ? Math.max(...ts) : NaN;
}

export function path(w: Weapon, th: number, z0: number) {
  const v = w.shell.v;
  const g = G * w.gs;
  const a = w.dec;
  const T = a ? w.decT : 0;
  const sT = v * T - (a * T * T) / 2;
  const vT = v - a * T;
  const c = Math.cos(th);
  const sn = Math.sin(th);
  const tan = Math.tan(th);
  const h = z0 + w.lift;
  const time = (x: number) => {
    const u = x / c;
    return a && u <= sT ? (v - Math.sqrt(v * v - 2 * a * u)) / a : T + (u - sT) / vT;
  };
  const at = (t: number) => c * (t <= T ? v * t - (a * t * t) / 2 : sT + vT * (t - T));
  return {
    time,
    z: (x: number) => h + x * tan - (g * time(x) ** 2) / 2,
    down(level: number) {
      const t = last(-g / 2, sn * vT, h + sn * (sT - vT * T) - level, T, Infinity);
      if (!isNaN(t)) return at(t);
      return at(last(-(g + sn * a) / 2, sn * v, h - level, 0, T));
    },
  };
}

const EDGE = Math.PI / 2 - 1e-3;

function lob(w: Weapon, d: number, dh: number, high: boolean) {
  const f = (th: number) => path(w, th, 0).z(d) - dh;
  let lo = -EDGE;
  let hi = EDGE;
  for (let i = 0; i < 80; i++) {
    const m1 = lo + (hi - lo) / 3;
    const m2 = hi - (hi - lo) / 3;
    if (f(m1) < f(m2)) lo = m1;
    else hi = m2;
  }
  const top = (lo + hi) / 2;
  if (!(f(top) >= 0)) return NaN;
  let a = high ? top : -EDGE;
  let b = high ? EDGE : top;
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2;
    if (f(m) >= 0 === high) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

function far(w: Weapon) {
  const s = w.shell;
  if (decelDist(w) === 0) return s.v ** 2 / G / w.gs;
  const end = s.v - w.dec * w.decT;
  return (s.v - end) * w.decT + end ** 2 / G / w.gs;
}

export function reach(w: Weapon, high = w.high) {
  const at = (d: number) =>
    !isNaN(solve(w, { x: 0, y: 0, z: 0 }, { x: d, y: 0, z: 0 }, high).angle);
  let d = w.dec ? 1.5 * far(w) : far(w);
  if (at(d)) return d;
  while (d > 0 && !at(d)) d -= 10;
  if (d <= 0) return 0;
  let top = d + 10;
  while (top - d > 0.5) {
    const m = (d + top) / 2;
    if (at(m)) d = m;
    else top = m;
  }
  return d;
}

export const arc = (w: Weapon, s: Solution, z0: number, off = 0) =>
  path(w, s.angle + rad(w.tilt) + off, z0).z;

export const spreadHalf = (w: Weapon) => rad(w.shell.moa / 60) / 2;

export function flight(w: Weapon, s: Solution, z0: number, n: number) {
  const at = arc(w, s, z0);
  return Array.from({ length: n + 1 }, (_, i) => at((s.dist * i) / n));
}

export const blocked = (air: number[], ground: number[]) =>
  air.findIndex((z, i) => i > 0 && i < air.length - 2 && z < ground[i] - 1);

export type Ground = (x: number, y: number) => number;
export type Fall = { x: number; y: number; ok: boolean; over: boolean };
export type Ray = [number, number];

const GOLD = Math.PI * (3 - Math.sqrt(5));

export const CLOUD: Ray[] = Array.from({ length: 150 }, (_, i) => [
  Math.sqrt((i + 0.5) / 150),
  i * GOLD,
]);

export const ring = (k: number): Ray[] =>
  Array.from({ length: 48 }, (_, i) => [k, (Math.PI * i) / 24]);

export function scatter(w: Weapon, s: Solution, from: Spot, to: Spot, ground: Ground, rays: Ray[]) {
  if (isNaN(s.angle) || !w.shell.moa) return [];
  const th = s.angle + rad(w.tilt);
  const half = spreadHalf(w);
  const a0 = Math.atan2(to.y - from.y, to.x - from.x);
  const tol = Math.max(10, s.along * 0.1);
  return rays.map(([k, psi]): Fall => {
    const up = Math.min(th + half * k * Math.cos(psi), EDGE);
    const a = a0 + (half * k * Math.sin(psi)) / Math.cos(th);
    const fly = path(w, up, from.z);
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const under = (x: number) => fly.z(x) <= ground(from.x + x * ux, from.y + x * uy);
    const root = fly.down(to.z);
    const plane = root > 0 ? root : Infinity;
    const end = Math.min(plane, 2 * s.dist) + 300;
    let x = 4;
    while (x < end && !under(x)) x += 4;
    let lo = x - 4;
    let hi = Math.min(x, end);
    for (let i = 0; i < 8 && x < end; i++) {
      const m = (lo + hi) / 2;
      if (under(m)) hi = m;
      else lo = m;
    }
    const p = { x: from.x + hi * ux, y: from.y + hi * uy };
    const ok = fly.time(hi) <= w.life && !(hi < s.dist - 10 && plane - hi > tol);
    return { ...p, ok, over: ok && hi > Math.min(plane, s.dist + s.along / 2) + tol };
  });
}

export type Pt = { x: number; y: number };

const turn = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

function chain(pts: Pt[]) {
  const h: Pt[] = [];
  for (const p of pts) {
    while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
    h.push(p);
  }
  h.pop();
  return h;
}

export function zone(pts: Pt[], r: number) {
  if (!pts.length || r <= 0) return [];
  const all = pts
    .flatMap((p) =>
      Array.from({ length: 16 }, (_, i) => ({
        x: p.x + r * Math.cos((i * Math.PI) / 8),
        y: p.y + r * Math.sin((i * Math.PI) / 8),
      })),
    )
    .sort((a, b) => a.x - b.x || a.y - b.y);
  return [...chain(all), ...chain(all.reverse())];
}

export function blast(s: Shell, hit: number) {
  if (!(hit <= s.dmg)) return 0;
  const k = hit <= s.low ? 0 : Math.pow((hit - s.low) / (s.dmg - s.low), 1 / s.fall);
  const r = s.r[1] - k * (s.r[1] - s.r[0]);
  return Math.sqrt(Math.max(0, r ** 2 - (s.off - 1.8) ** 2));
}

export function solve(w: Weapon, from: Spot, to: Spot, high: boolean): Solution {
  const g = G * w.gs;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  let bearing = deg(Math.atan2(dy, dx)) + 90;
  if (bearing < 0) bearing += 360;
  const v = speed(w, dist);
  const dh = to.z - from.z;
  let angle: number;
  let tof: number;
  if (w.dec) {
    const th = lob(w, dist, dh, high);
    angle = th - rad(w.tilt);
    tof = path(w, th, 0).time(dist);
  } else {
    const p = Math.sqrt(v ** 4 - g * (g * dist ** 2 + 2 * (dh - w.lift) * v ** 2));
    angle = Math.atan((v ** 2 + (high ? p : -p)) / (g * dist)) - rad(w.tilt);
    const sin = Math.sin(angle);
    let t = v * sin + Math.sqrt(v ** 2 * sin ** 2 + 2 * g * -dh);
    if (isNaN(t)) t = v * sin + Math.sqrt(v ** 2 * sin ** 2);
    tof = t / g;
  }
  if (!(deg(angle) >= w.limits[0] && deg(angle) <= w.limits[1])) angle = NaN;
  if (!(tof <= w.life)) angle = NaN;
  const moa = rad(w.shell.moa / 60);
  const across = Math.max(0, Math.sin(moa) * v * tof);
  const along = Math.abs(
    (v ** 2 * Math.sin(2 * (angle - moa / 2)) - v ** 2 * Math.sin(2 * (angle + moa / 2))) / g,
  );
  return { dist, bearing, dh, angle, tof, across, along };
}

export function aim(w: Weapon, angle: number) {
  if (isNaN(angle)) return "";
  const d = deg(angle);
  if (w.unit === "mil") return (d / (360 / 6400)).toFixed(0);
  if (w.unit === "deg") return d.toFixed(1);
  let a = Math.floor(d);
  let m = Math.round((d - a) * 60);
  if (m === 60) {
    a += 1;
    m = 0;
  }
  return `${a}°${String(m).padStart(2, "0")}'`;
}
