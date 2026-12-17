import nums from "./data/weapons.json" with { type: "json" };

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

export type Group = "mortar" | "rocket" | "agl" | "own";

export type Weapon = {
  id: string;
  group: Group;
  name: string;
  who: string;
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

type Nums = {
  v: number;
  moa: number;
  gs: number;
  life: number;
  dmg: number;
  low: number;
  r: [number, number];
  off: number;
  fall: number;
  dec: number;
  decT: number;
};

const NUMS = nums as unknown as Record<string, Nums>;
const ARM = 0.1315;

type Opts = Partial<Pick<Weapon, "unit" | "high" | "both" | "tilt" | "salvo">> & { min?: number };

const gun = (
  id: string,
  group: Group,
  name: string,
  who: string,
  icon: string,
  limits: [number, number],
  lift: number,
  { min, ...o }: Opts = {},
): Weapon => {
  const n = NUMS[id];
  return {
    id,
    group,
    name,
    who,
    icon,
    unit: "deg",
    high: false,
    both: false,
    limits,
    lift,
    tilt: 0,
    shell: {
      v: n.v,
      min: min ?? Math.round(n.v * ARM),
      moa: n.moa,
      dmg: n.dmg,
      low: n.low,
      r: n.r,
      off: n.off,
      fall: n.fall,
    },
    gs: n.gs,
    life: n.life,
    dec: n.dec,
    decT: n.decT,
    ...o,
  };
};

const V = "vehicles/";
const D = "deployables/";
const WIDE: [number, number] = [-45, 135];
const TRIPOD: [number, number] = [-20, 60];
const AGS: [number, number] = [-13, 85];
const QLZ: [number, number] = [-14, 55];

export const WEAPONS: Weapon[] = [
  gun(
    "mortar",
    "mortar",
    "Миномёт 81/82 мм",
    "M252 · 2B14 · M1937 · L16 · PP-87 · 81mm",
    D + "deployable_mortars",
    [45, 88.875],
    1,
    { unit: "mil", high: true, min: 51 },
  ),
  gun(
    "tech-mortar",
    "mortar",
    "Technical Mortar",
    "MEI · WPMC",
    V + "map_jeep_artillery",
    WIDE,
    2.5,
    {
      high: true,
      both: true,
      tilt: 5,
      min: 51,
    },
  ),
  gun(
    "m121",
    "mortar",
    "M1064A3 M121",
    "USA · TLF (M113A2T M121)",
    V + "T_map_trackedapc_artillery",
    [-45, 85.3],
    3,
    { high: true, both: true, min: 340 },
  ),
  gun("hellcannon", "mortar", "Hell Cannon", "MEI", D + "deployable_hellcannon", [10, 90], 1.5, {
    high: true,
    both: true,
    min: 0,
  }),
  gun("ub32", "rocket", "UB-32", "IMF", D + "deployable_ub32rockets", [-25, 35], 1, {
    salvo: 32,
    min: 12,
  }),
  gun("tech-ub32", "rocket", "Technical UB32", "MEI · IMF", V + "map_jeep_artillery", WIDE, 2.5, {
    both: true,
    salvo: 32,
    min: 12,
  }),
  gun("brdm-ub32", "rocket", "BRDM-2 UB-32", "GFI", V + "map_jeep_turret", [-5, 60], 2.15, {
    both: true,
    salvo: 32,
    min: 12,
  }),
  gun("mtlb-ub32", "rocket", "MTLB 6MA UB-32", "GFI", V + "map_trackedapc", [-5, 60], 2.07, {
    both: true,
    salvo: 32,
    min: 12,
  }),
  gun("grad", "rocket", "BM21 Grad", "AFU · IMF", V + "T_map_truck_artillery", WIDE, 3, {
    both: true,
    salvo: 40,
    min: 100,
  }),
  gun(
    "mk19",
    "agl",
    "Mk19 / C16 / L134A1",
    "ADF · BAF · CAF · TLF · USA · USMC · WPMC",
    D + "deployable_GMG",
    TRIPOD,
    1,
  ),
  gun("m1151-mk19", "agl", "M1151 Mk19", "USA · USMC", V + "map_jeep", [-20, 30], 2.22),
  gun("matv-mk19", "agl", "M-ATV Mk19", "USA · USMC", V + "map_jeep", [-20, 30], 3.07),
  gun("m113-mk19", "agl", "M113 Mk19", "USA · TLF", V + "map_trackedjeep", [-15, 30], 2.56),
  gun("rhib-mk19", "agl", "RHIB Mk19", "USMC · WPMC", V + "T_map_boat_openturret", [-20, 30], 1.51),
  gun("m1117", "agl", "M1117", "WPMC", V + "map_jeep_turret", [-15, 30], 2.19),
  gun("aavp", "agl", "AAVP-7A1", "USMC", V + "map_trackedapc", [-15, 30], 3.01),
  gun("pars-mk19", "agl", "PARS III Mk19 RWS", "TLF", V + "map_apc", [-25, 40], 2.68),
  gun("tapv", "agl", "TAPV C16", "CAF", V + "map_jeep_turret", [-10, 45], 3.08),
  gun("btr4-ags", "agl", "BTR-4", "AFU", V + "map_ifv", [-5, 45], 3.4, {
    unit: "degMin",
    tilt: 0.73459689,
  }),
  gun("bmp1ts", "agl", "BMP-1TS", "AFU", V + "map_trackedifv", [-5, 45], 2.08),
  gun("bmp2m", "agl", "BMP-2M", "RGF", V + "map_trackedifv", [-5, 74], 2.04),
  gun("ags17", "agl", "AGS-17", "AFU · GFI · IMF · MEI · RGF · VDV", D + "deployable_GMG", AGS, 1, {
    both: true,
  }),
  gun("tigr-ags", "agl", "Tigr-M AGS-17", "VDV · RGF", V + "map_jeep", AGS, 2.58, { both: true }),
  gun("btrd-ags", "agl", "BTR-D AGS-17", "VDV", V + "map_trackedjeep", AGS, 1.99, { both: true }),
  gun("kozak-ags", "agl", "Kozak-2M1 AGS-17", "AFU", V + "map_jeep", AGS, 2.91, { both: true }),
  gun("tech-ags", "agl", "Technical AGS-17", "MEI · IMF", V + "map_jeep", AGS, 2.17, {
    both: true,
  }),
  gun("safir-ags", "agl", "Safir AGS-17", "GFI", V + "map_jeep", AGS, 1.87, { both: true }),
  gun("rhib-ags", "agl", "RHIB AGS-17", "VDV · AFU · RGF", V + "T_map_boat_openturret", AGS, 1.33, {
    both: true,
  }),
  gun("qlz87", "agl", "QLZ-87", "PLA · PLAAGF · PLANMC", D + "deployable_GMG", TRIPOD, 1),
  gun("csk-qlz", "agl", "CSK131 QLZ87", "PLA", V + "map_jeep", QLZ, 2.28),
  gun("lynx-qlz", "agl", "Lynx8x8 QLZ87", "PLA · PLAAGF · PLANMC", V + "map_jeep", QLZ, 1.83),
  gun("zsl92-qlz", "agl", "ZSL92A QLZ87", "PLA · PLAAGF", V + "map_apc", QLZ, 2.39),
  gun("zsd89-qlz", "agl", "ZSD89 QLZ87", "PLA · PLAAGF", V + "map_trackedjeep", QLZ, 1.98),
  gun(
    "zsl10-qlz",
    "agl",
    "ZSL10 QLZ87",
    "PLA · PLAAGF",
    V + "T_map_apc_open_turret",
    [-12.5, 67.5],
    2.53,
  ),
];

export type Own = { v: number; gs: number; moa: number; unit: "deg" | "mil" };

export const OWN: Own = { v: 110, gs: 1, moa: 50, unit: "deg" };

export const own = (o: Own): Weapon => ({
  id: "own",
  group: "own",
  name: "Хард режим",
  who: "",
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
  shell: { v: o.v, min: 0, moa: o.moa, dmg: 0, low: 0, r: [0, 0], off: 0, fall: 1 },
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
