import { readdirSync, readFileSync } from "node:fs";
import { brotliDecompressSync, gunzipSync } from "node:zlib";

export type V3 = [number, number, number];
export type Plane = [number, number, number, number];
export type Shape = { points: V3[]; planes: Plane[] };
export type Mesh = {
  name: string;
  box: number[];
  surface: string;
  shapes: Shape[];
  corners?: Float32Array;
  faces?: Uint32Array;
};
export type Pose = { at: V3; axes: [V3, V3, V3]; scale: V3 };
export type Body = { mesh: Mesh; pose: Pose; long?: boolean };
export type Spot = {
  x: number;
  y: number;
  low: number;
  high: number;
  bored?: boolean;
  nx: number;
  ny: number;
  half: number;
};
export type Strip = { mesh: Mesh; spots: Spot[]; painted?: boolean };
export const PAINT_RISE = 3;
export type Water = { outline: [number, number][]; z: number };
export type Solids = { bodies: Body[]; strips: Strip[]; waters: Water[]; sea?: number };

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

function facets(points: V3[]): Plane[] {
  const planes: Plane[] = [];
  const n = points.length;
  const seen = new Set<string>();
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      for (let k = j + 1; k < n; k++) {
        const c = cross(sub(points[j], points[i]), sub(points[k], points[i]));
        const l = Math.hypot(...c);
        if (l < 1) continue;
        const u: V3 = [c[0] / l, c[1] / l, c[2] / l];
        let above = 0;
        let below = 0;
        const d = u[0] * points[i][0] + u[1] * points[i][1] + u[2] * points[i][2];
        for (const p of points) {
          const side = u[0] * p[0] + u[1] * p[1] + u[2] * p[2] - d;
          if (side > 1.5) above++;
          else if (side < -1.5) below++;
          if (above && below) break;
        }
        if ((above && below) || (!above && !below)) continue;
        const s = above ? -1 : 1;
        const plane: Plane = [u[0] * s, u[1] * s, u[2] * s, d * s];
        const key = plane.map((v, q) => (q < 3 ? v.toFixed(2) : Math.round(v / 3))).join();
        if (!seen.has(key)) {
          seen.add(key);
          planes.push(plane);
        }
      }
  return planes;
}

function thin(points: V3[]) {
  const unique = [
    ...new Map(points.map((p) => [p.map((v) => Math.round(v / 2)).join(), p])).values(),
  ];
  if (unique.length <= 26) return unique;
  const pick = new Set<V3>();
  for (let a = 0; a < 8; a++)
    for (const lift of [-1, 0, 1]) {
      const d: V3 = [Math.cos((a * Math.PI) / 4), Math.sin((a * Math.PI) / 4), lift];
      let best = unique[0];
      let far = -Infinity;
      for (const p of unique) {
        const v = p[0] * d[0] + p[1] * d[1] + p[2] * d[2];
        if (v > far) [best, far] = [p, v];
      }
      pick.add(best);
    }
  return [...pick];
}

export function rim(points: [number, number][]): [number, number][] {
  const s = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]) => {
    const out: [number, number][] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-4) break;
        out.pop();
      }
      out.push(p);
    }
    out.pop();
    return out;
  };
  const hull = [...half(s), ...half(s.reverse())];
  return hull.length ? hull : points.slice(0, 1);
}

function pose(text: string): Pose {
  const [x, y, z, qx, qy, qz, qw, sx, sy, sz] = text.split(",").map(Number);
  const l = Math.hypot(qx, qy, qz, qw) || 1;
  const [a, b, c, w] = [qx / l, qy / l, qz / l, qw / l];
  return {
    at: [x, y, z],
    axes: [
      [1 - 2 * (b * b + c * c), 2 * (a * b + c * w), 2 * (a * c - b * w)],
      [2 * (a * b - c * w), 1 - 2 * (a * a + c * c), 2 * (b * c + a * w)],
      [2 * (a * c + b * w), 2 * (b * c - a * w), 1 - 2 * (a * a + b * b)],
    ],
    scale: [sx || 1e-3, sy || 1e-3, sz || 1e-3],
  };
}
export const apply = ({ at, axes, scale }: Pose, p: V3): V3 => {
  const [a, b, c] = [p[0] * scale[0], p[1] * scale[1], p[2] * scale[2]];
  return [0, 1, 2].map((i) => at[i] + a * axes[0][i] + b * axes[1][i] + c * axes[2][i]) as V3;
};
const vectors = (text: string) => text.split(" ").map((v) => v.split(",").map(Number) as V3);

const ROAD = /road|asphalt|highway|street|runway|hovedvei|umerket_vei/i;
const NOT_ROAD =
  /barrier|roadside|rail|sign|block|fence|border|wall|curb|crossing|ditch|bank|lamp|light|cone/i;
export const isRoad = (name: string) => ROAD.test(name) && !NOT_ROAD.test(name);
export const isWater = (mesh: Mesh) =>
  /^waterplane|water_plane|^SM_env_river|oceanplane/i.test(mesh.name);
const OFF = /NoCollision|QueryOnly/;

function triangles(dir: URL) {
  const out = new Map<string, { box: number[]; corners: Float32Array; faces: Uint32Array }[]>();
  const text = readdirSync(dir)
    .filter((name) => /^triangles.*\.gz$/.test(name))
    .map((name) => gunzipSync(readFileSync(new URL(name, dir))).toString("utf8"))
    .join("\n");
  for (const line of text.split("\n")) {
    const [name, box, corners, faces] = line.split("\t");
    if (!faces) continue;
    const list = out.get(name) ?? [];
    list.push({
      box: box.split(",").map(Number),
      corners: Float32Array.from(corners.split(","), Number),
      faces: Uint32Array.from(faces.split(","), Number),
    });
    out.set(name, list);
  }
  return out;
}

function passable(dir: URL) {
  const out = new Map<string, { box: number[]; off: boolean[] }[]>();
  for (const line of gunzipSync(readFileSync(new URL("shapes.gz", dir)))
    .toString("utf8")
    .split("\n")) {
    const [name, box, flags] = line.trimEnd().split("\t");
    if (!flags) continue;
    const list = out.get(name) ?? [];
    list.push({ box: box.split(",").map(Number), off: flags.split(",").map((f) => OFF.test(f)) });
    out.set(name, list);
  }
  return out;
}

const closest = <T extends { box: number[] }>(list: T[] | undefined, box: number[]) =>
  list?.sort((a, b) => apart(a.box, box) - apart(b.box, box))[0];

export function readSolids(dir: URL, folder: string, x0: number, y0: number): Solids {
  const detailed = triangles(dir);
  const open = passable(dir);
  const out: Solids = { bodies: [], strips: [], waters: [] };
  for (const name of readdirSync(dir))
    if (name === `${folder}.br` || (name.startsWith(`${folder}-`) && name.endsWith(".br")))
      readFile(new URL(name, dir), detailed, open, x0, y0, out);
  bore(out);
  return out;
}

function bore({ bodies, strips }: Solids) {
  const pipes = bodies
    .filter(({ mesh }) => /tunnel|_tun_main/i.test(mesh.name))
    .map(({ mesh, pose }) => {
      const corners = mesh.corners ?? mesh.shapes.flatMap(({ points }) => points.flat());
      const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = 0; i < corners.length; i += 3)
        for (const [k, v] of apply(pose, [corners[i], corners[i + 1], corners[i + 2]]).entries()) {
          box[k] = Math.min(box[k], v / 100 - 1);
          box[k + 3] = Math.max(box[k + 3], v / 100 + 1);
        }
      return box;
    });
  for (const { mesh, spots } of strips)
    if (isRoad(mesh.name))
      for (const spot of spots)
        spot.bored = pipes.some(
          ([x, y, z, u, v, w]) =>
            spot.x > x && spot.y > y && spot.high > z && spot.x < u && spot.y < v && spot.high < w,
        );
}

function readFile(
  file: URL,
  detailed: ReturnType<typeof triangles>,
  open: ReturnType<typeof passable>,
  x0: number,
  y0: number,
  out: Solids,
) {
  const text = brotliDecompressSync(readFileSync(file)).toString("utf8");
  const meshes = new Map<string, Mesh>();
  const off = new Set<string>();
  const shapesOf = (text: string): Shape[] =>
    text
      .split("|")
      .filter(Boolean)
      .map((s) => {
        const points = thin(vectors(s.slice(2)));
        return { points, planes: facets(points) };
      });
  let from = 0;
  while (from < text.length) {
    let end = text.indexOf("\n", from);
    if (end < 0) end = text.length;
    const line = text.slice(from, end);
    from = end + 1;
    const f = line.split("\t");
    if (f[0] === "G" && f[5]) {
      const box = f[5].split(",").map(Number);
      const exact =
        f[3] === "CTF_UseComplexAsSimple" ? closest(detailed.get(f[2]), box) : undefined;
      const skip = closest(open.get(f[2]), box)?.off;
      meshes.set(f[1], {
        name: f[2],
        box,
        surface: f[6] ?? "",
        shapes: exact ? [] : shapesOf(f[8] ?? "").filter((_, i) => !skip?.[i]),
        corners: exact?.corners,
        faces: exact?.faces,
      });
      if (OFF.test(f[4])) off.add(f[1]);
      continue;
    }
    if (f[0] === "V" && f[2] === "BlockingVolume") {
      const shapes = shapesOf(f[5] ?? "");
      if (shapes.length)
        out.bodies.push({
          mesh: { name: "BlockingVolume", box: [], surface: "", shapes },
          pose: poseIn(f[4], x0, y0),
        });
      continue;
    }
    const mesh = meshes.get(f[1]);
    if (!mesh || (f[0] !== "S" && f[0] !== "I")) continue;
    const blank = /^\/|^D|^None\/None/.test(f[2]);
    const passes = OFF.test(f[2]) || (blank && off.has(f[1]));
    if (f[0] === "S") {
      if (/gameplay_border|materialcube|editormesh/i.test(mesh.name) || (passes && !isWater(mesh)))
        continue;
      if (!isWater(mesh) && !mesh.shapes.length && !mesh.faces) continue;
      const painted = /^None\/None/.test(f[2]);
      if (isWater(mesh) || isRoad(mesh.name))
        out.strips.push({ mesh, spots: bend(mesh, f, x0, y0), painted });
      else if (!painted)
        out.bodies.push({ mesh: follow(mesh, f, x0, y0), pose: STILL, long: true });
    } else if (/oceanplane/i.test(mesh.name) && mesh.box[3] > 1e6) {
      out.sea = Number(f[4].split(",")[2]) / 100;
    } else if (isWater(mesh)) {
      for (const spot of f[4].split(";")) {
        const pose = poseIn(spot, x0, y0);
        const [ox, oy, oz, ex, ey] = mesh.box;
        const ring = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([u, v]) => apply(pose, [ox + u * ex, oy + v * ey, oz]));
        out.waters.push({ outline: ring.map(([x, y]) => [x / 100, y / 100]), z: ring[0][2] / 100 });
      }
    } else if (!passes && !/fog/i.test(f[3]) && (mesh.shapes.length || mesh.faces)) {
      for (const spot of f[4].split(";")) out.bodies.push({ mesh, pose: poseIn(spot, x0, y0) });
    }
  }
}

const apart = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0);

function poseIn(text: string, x0: number, y0: number): Pose {
  const p = pose(text);
  return { ...p, at: [p.at[0] - x0, p.at[1] - y0, p.at[2]] };
}

const STILL: Pose = {
  at: [0, 0, 0],
  axes: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  scale: [1, 1, 1],
};
const PIECE = 150;

function curve(mesh: Mesh, f: string[], x0: number, y0: number) {
  const p = poseIn(f[4], x0, y0);
  const [a, b, ta, tb] = vectors(f[5]);
  const turned = f[7] === "Y";
  const scales = f[6].split(",").map(Number);
  const [sa, ha, sb, hb] = turned ? [1, 0, 3, 2].map((k) => scales[k]) : scales;
  const [along, side, tall] = { X: [0, 1, 2], Y: [1, 0, 2], Z: [2, 0, 1] }[f[7]] ?? [0, 1, 2];
  const [A, B] = [apply(p, a), apply(p, b)];
  const turn = (v: V3) => sub(apply(p, v), p.at);
  const [TA, TB] = [turn(ta), turn(tb)];
  const long = Math.max(Math.hypot(B[0] - A[0], B[1] - A[1]), Math.hypot(...TA) / 2);
  const mix = (u: number, v: number, t: number) => Math.abs(u * (1 - t) + v * t);
  const shift = (f[8] ?? "0,0").split(",").map(Number);
  const [aside, lift] = turned ? [shift[1], shift[0]] : shift;
  const hand = turned ? -1 : 1;
  const at = (t: number) => {
    const h = [
      2 * t ** 3 - 3 * t ** 2 + 1,
      t ** 3 - 2 * t ** 2 + t,
      -2 * t ** 3 + 3 * t ** 2,
      t ** 3 - t ** 2,
    ];
    const g = [6 * t * t - 6 * t, 3 * t * t - 4 * t + 1, 6 * t - 6 * t * t, 3 * t * t - 2 * t];
    const blend = (w: number[]) =>
      [0, 1, 2].map((k) => w[0] * A[k] + w[1] * TA[k] + w[2] * B[k] + w[3] * TB[k]) as V3;
    const ahead = blend(g);
    const l = Math.hypot(...ahead) || 1;
    const front: V3 = [ahead[0] / l, ahead[1] / l, ahead[2] / l];
    const flat = Math.hypot(front[0], front[1]) || 1;
    const right: V3 = [(-front[1] / flat) * hand, (front[0] / flat) * hand, 0];
    const up = cross(front, right).map((v) => v * hand) as V3;
    return {
      spot: blend(h).map((v, k) => v + right[k] * aside + up[k] * lift) as V3,
      right,
      up,
      wide: mix(sa, sb, t) * Math.abs(p.scale[side]),
      high: mix(ha, hb, t) * Math.abs(p.scale[tall]),
    };
  };
  const way = sub(B, A);
  const apartFrom = (v: V3) => {
    const size = Math.hypot(...v) * Math.hypot(...way);
    return size > 1 ? Math.hypot(...cross(v, way)) / size : 0;
  };
  return { at, along, side, tall, long, bent: Math.max(apartFrom(TA), apartFrom(TB)) > 0.03 };
}

function follow(mesh: Mesh, f: string[], x0: number, y0: number): Mesh {
  const { at, along, side, tall, long, bent } = curve(mesh, f, x0, y0);
  const from = mesh.box[along] - mesh.box[along + 3];
  const size = mesh.box[along + 3] * 2 || 1;
  const parts = bent ? Math.max(1, Math.min(40, Math.ceil(long / PIECE))) : 1;
  const move = (v: V3): V3 => {
    const { spot, right, up, wide, high } = at((v[along] - from) / size);
    const [s, z] = [v[side] * wide, v[tall] * high];
    return [0, 1, 2].map((k) => spot[k] + right[k] * s + up[k] * z) as V3;
  };
  if (mesh.corners && mesh.faces) {
    const corners: number[] = [];
    const faces: number[] = [];
    const add = (tri: V3[]) => {
      const reach = Math.max(...tri.map((v) => v[along])) - Math.min(...tri.map((v) => v[along]));
      if (reach > (size / parts) * 1.01) {
        const far = (i: number) => Math.abs(tri[i][along] - tri[(i + 1) % 3][along]);
        const i = [0, 1, 2].reduce((best, k) => (far(k) > far(best) ? k : best), 0);
        const [a, b, c] = [tri[i], tri[(i + 1) % 3], tri[(i + 2) % 3]];
        const mid = a.map((v, k) => (v + b[k]) / 2) as V3;
        add([a, mid, c]);
        add([mid, b, c]);
        return;
      }
      for (const v of tri) {
        faces.push(corners.length / 3);
        corners.push(...move(v));
      }
    };
    const { corners: c, faces: q } = mesh;
    for (let i = 0; i < q.length; i += 3)
      add([0, 1, 2].map((k) => Array.from(c.subarray(q[i + k] * 3, q[i + k] * 3 + 3)) as V3));
    return { ...mesh, corners: Float32Array.from(corners), faces: Uint32Array.from(faces) };
  }
  const shapes = mesh.shapes.flatMap(({ points }) =>
    Array.from({ length: parts }, (_, k) => {
      const [near, far] = [from + (size * k) / parts, from + (size * (k + 1)) / parts];
      return slice(points, along, k ? near : -Infinity, k + 1 < parts ? far : Infinity);
    })
      .filter((piece) => piece.length > 3)
      .map((piece) => {
        const moved = thin(piece.map(move));
        return { points: moved, planes: facets(moved) };
      }),
  );
  return { ...mesh, shapes };
}

function slice(points: V3[], along: number, near: number, far: number) {
  const out = points.filter((p) => p[along] >= near && p[along] <= far);
  if (out.length === points.length) return out;
  for (const cut of [near, far])
    for (const a of points)
      for (const b of points)
        if (a[along] < cut && b[along] > cut) {
          const t = (cut - a[along]) / (b[along] - a[along]);
          out.push(a.map((v, k) => v + (b[k] - v) * t) as V3);
        }
  return out;
}

function bend(mesh: Mesh, f: string[], x0: number, y0: number): Spot[] {
  const { at, side, tall, long } = curve(mesh, f, x0, y0);
  const half = Math.abs(mesh.box[3 + side]) / 100;
  const middle = mesh.box[side] / 100;
  const count = Math.max(2, Math.min(60, Math.ceil(long / PIECE)));
  return Array.from({ length: count + 1 }, (_, i) => {
    const { spot, right, up, wide, high } = at(i / count);
    const [nx, ny] = right;
    return {
      x: spot[0] / 100 + nx * middle * wide,
      y: spot[1] / 100 + ny * middle * wide,
      low: (spot[2] + up[2] * (mesh.box[tall] - mesh.box[tall + 3]) * high) / 100,
      high: (spot[2] + up[2] * (mesh.box[tall] + mesh.box[tall + 3]) * high) / 100,
      nx,
      ny,
      half: half * wide,
    };
  });
}
