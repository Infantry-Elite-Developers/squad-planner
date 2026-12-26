import type { Raw, Thing } from "./raw.ts";

export type Vec = { x: number; y: number; z: number };
type Quat = Vec & { w: number };
export type Place = { at: Vec; turn: Quat; scale: Vec };

const HALF = Math.PI / 360;
const DEG = 180 / Math.PI;

function quat(pitch: number, yaw: number, roll: number): Quat {
  const [sp, cp] = [Math.sin(pitch * HALF), Math.cos(pitch * HALF)];
  const [sy, cy] = [Math.sin(yaw * HALF), Math.cos(yaw * HALF)];
  const [sr, cr] = [Math.sin(roll * HALF), Math.cos(roll * HALF)];
  return {
    x: cr * sp * sy - sr * cp * cy,
    y: -cr * sp * cy - sr * cp * sy,
    z: cr * cp * sy - sr * sp * cy,
    w: cr * cp * cy + sr * sp * sy,
  };
}

const mul = (a: Quat, b: Quat): Quat => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
});

function spin(q: Quat, v: Vec): Vec {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + q.y * tz - q.z * ty,
    y: v.y + q.w * ty + q.z * tx - q.x * tz,
    z: v.z + q.w * tz + q.x * ty - q.y * tx,
  };
}

const round = (deg: number) => {
  const a = ((((deg + 180) % 360) + 360) % 360) - 180;
  return a === -180 ? 180 : a;
};

export function angles(q: Quat) {
  const s = q.z * q.x - q.w * q.y;
  const yaw = Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z)) * DEG;
  if (Math.abs(s) > 0.49999)
    return { pitch: 90 * Math.sign(s), yaw: round(2 * Math.atan2(q.z, q.w) * DEG), roll: 0 };
  return {
    pitch: Math.asin(2 * s) * DEG,
    yaw,
    roll: Math.atan2(-2 * (q.w * q.x + q.y * q.z), 1 - 2 * (q.x * q.x + q.y * q.y)) * DEG,
  };
}

export const move = (p: Place, v: Vec): Vec => {
  const r = spin(p.turn, { x: v.x * p.scale.x, y: v.y * p.scale.y, z: v.z * p.scale.z });
  return { x: r.x + p.at.x, y: r.y + p.at.y, z: r.z + p.at.z };
};
export const aim = (p: Place, v: Vec): Vec =>
  spin(p.turn, { x: v.x * p.scale.x, y: v.y * p.scale.y, z: v.z * p.scale.z });

export function place(raw: Raw, c: Thing | null): Place {
  const l = raw.prop(c, "RelativeLocation");
  const r = raw.prop(c, "RelativeRotation");
  const s = raw.prop(c, "RelativeScale3D");
  const own: Place = {
    at: { x: l?.X ?? 0, y: l?.Y ?? 0, z: l?.Z ?? 0 },
    turn: quat(r?.Pitch ?? 0, r?.Yaw ?? 0, r?.Roll ?? 0),
    scale: { x: s?.X ?? 1, y: s?.Y ?? 1, z: s?.Z ?? 1 },
  };
  const up = c && raw.get(c.Properties?.AttachParent);
  if (!up) return own;
  const base = place(raw, up);
  return {
    at: move(base, own.at),
    turn: mul(base.turn, own.turn),
    scale: {
      x: base.scale.x * own.scale.x,
      y: base.scale.y * own.scale.y,
      z: base.scale.z * own.scale.z,
    },
  };
}
