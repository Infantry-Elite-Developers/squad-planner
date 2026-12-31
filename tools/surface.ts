import {
  apply,
  isRoad,
  isWater,
  PAINT_RISE,
  rim,
  type Body,
  type Solids,
  type V3,
} from "./solids.ts";

export const FINE = 0.5;
export const SIDE = 64;
const CELLS = SIDE * SIDE;
const STEP_UP = 0.6;
const LEVEL = 0.05;
const BURIED = 0.3;
const HEAD = 1.9;
const VAULT = 1.3;
const POST = 1.6;
const TALL = 2.7;
const TREE =
  /tree|beech|siberian|euphratica|acacia|pine|spruce|birch|poplar|oak|palm|maple|aspen|cedar|willow|olive|walnut|almond/i;

const THIN = 1;
const SOFT = 2;
const ROAD = 4;
const DECK = 8;
export const BORED = 16;
const HOLE = 1.5;
const ROOF = 4;

export const OPEN = 0;
export const TOP = 1;
export const OVER = 2;
export const SHUT = 3;
export const LOW = 4;
export const NONE = 5;

export type Block = {
  below?: { level: Float32Array; state: Uint8Array; kind: Uint8Array; walls: Uint8Array };
  head: Int32Array;
  level: Float32Array;
  state: Uint8Array;
  kind: Uint8Array;
  walls: Uint8Array;
};
export type Surface = {
  cols: number;
  rows: number;
  block: (fx: number, fy: number) => Block | undefined;
  under: number;
  adrift: { x: number; y: number }[];
};

const BRIDGE = /bridge|overpass|viaduct|pontoon|causeway/i;
const NOT_DECK =
  /rail|wall|(?<!merged_bridge_)pillar|support|column|sign|light|debris|rubble|destroyed_piece/i;
const FENCE = /fence|hedge|railing/i;
const HARD_FENCE = /concrete|brick|stone|wall|hesco|metal_gate/i;

export function buildSurface(
  { bodies, strips }: Solids,
  width: number,
  height: number,
  ground: (x: number, y: number) => number,
  kindOf: (surface: string, road: boolean) => number,
): Surface {
  const cols = Math.ceil(width / FINE);
  const rows = Math.ceil(height / FINE);
  const wide = Math.ceil(cols / SIDE);
  const tall = Math.ceil(rows / SIDE);
  const blocks = new Array<Block | undefined>(wide * tall);
  let room = 1 << 20;
  let count = 0;
  let lo = new Float32Array(room);
  let hi = new Float32Array(room);
  let next = new Int32Array(room);
  let body = new Int32Array(room);
  let mark = new Uint8Array(room);
  let kinds = new Uint8Array(room);
  const grow = () => {
    room *= 2;
    const bigger = <T extends Float32Array | Int32Array | Uint8Array>(from: T, to: T) => {
      to.set(from);
      return to;
    };
    lo = bigger(lo, new Float32Array(room));
    hi = bigger(hi, new Float32Array(room));
    next = bigger(next, new Int32Array(room));
    body = bigger(body, new Int32Array(room));
    mark = bigger(mark, new Uint8Array(room));
    kinds = bigger(kinds, new Uint8Array(room));
  };
  const open = (fx: number, fy: number) =>
    (blocks[Math.floor(fy / SIDE) * wide + Math.floor(fx / SIDE)] ??= {
      head: new Int32Array(CELLS).fill(-1),
      level: new Float32Array(CELLS),
      state: new Uint8Array(CELLS),
      kind: new Uint8Array(CELLS),
      walls: new Uint8Array(CELLS),
    });
  const put = (
    fx: number,
    fy: number,
    low: number,
    high: number,
    id: number,
    flags: number,
    kind: number,
  ) => {
    if (fx < 0 || fy < 0 || fx >= cols || fy >= rows) return;
    const b = open(fx, fy);
    const i = (fy % SIDE) * SIDE + (fx % SIDE);
    for (let s = b.head[i]; s >= 0 && body[s] === id; s = next[s])
      if (low <= hi[s] + 0.3 && high >= lo[s] - 0.3) {
        lo[s] = Math.min(lo[s], low);
        hi[s] = Math.max(hi[s], high);
        return;
      }
    if (count === room) grow();
    lo[count] = low;
    hi[count] = high;
    next[count] = b.head[i];
    body[count] = id;
    mark[count] = flags;
    kinds[count] = kind;
    b.head[i] = count++;
  };
  let id = 0;
  for (const one of bodies) solid(one, ++id, width, height, kindOf, put);
  for (const { mesh, spots, painted } of strips) {
    if (isWater(mesh)) continue;
    const kind = kindOf(mesh.surface, true);
    id++;
    for (let k = 0; k + 1 < spots.length; k++) {
      const [a, b] = [spots[k], spots[k + 1]];
      const bored = a.bored && b.bored;
      const along = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.35));
      const across = Math.max(1, Math.ceil(Math.max(a.half, b.half) / 0.35));
      for (let i = 0; i <= along; i++) {
        const t = i / along;
        const mix = (u: number, v: number) => u + (v - u) * t;
        const [x, y] = [mix(a.x, b.x), mix(a.y, b.y)];
        const [nx, ny, half] = [mix(a.nx, b.nx), mix(a.ny, b.ny), mix(a.half, b.half)];
        const rise = mix(a.high, b.high);
        for (let j = -across; j <= across; j++) {
          const px = x + (nx * half * j) / across;
          const py = y + (ny * half * j) / across;
          const [fx, fy] = [Math.floor(px / FINE), Math.floor(py / FINE)];
          if (fx < 0 || fy < 0 || fx >= cols || fy >= rows) continue;
          const g = ground((fx + 0.5) * FINE, (fy + 0.5) * FINE);
          const high = painted && rise > g && rise < g + PAINT_RISE ? g : rise;
          if (bored && high < g - LEVEL) {
            put(fx, fy, high - 0.3, high, id, ROAD | BORED, kind);
            continue;
          }
          if (high < g - 0.6) continue;
          if (high > g + LEVEL || Number.isNaN(g))
            put(fx, fy, high - 0.3, high, id, high > g + 1.5 ? ROAD | DECK : ROAD, kind);
          else {
            const b = open(fx, fy);
            const at = (fy % SIDE) * SIDE + (fx % SIDE);
            if (b.kind[at] && high < b.level[at]) continue;
            b.kind[at] = kind;
            b.level[at] = high;
          }
        }
      }
    }
  }

  const seen = new Uint8Array(count);
  const free = (head: number, z: number) => {
    for (let s = head; s >= 0; s = next[s]) if (hi[s] > z + LEVEL && lo[s] < z + HEAD) return false;
    return true;
  };
  let queue = new Int32Array(1 << 20);
  let tail = 0;
  const push = (fx: number, fy: number, span: number) => {
    if (tail === queue.length) {
      const bigger = new Int32Array(queue.length * 2);
      bigger.set(queue);
      queue = bigger;
    }
    queue[tail++] = fy * cols + fx;
    queue[tail++] = span;
  };
  const visit = (fx: number, fy: number, z: number) => {
    if (fx < 0 || fy < 0 || fx >= cols || fy >= rows) return;
    const b = blocks[Math.floor(fy / SIDE) * wide + Math.floor(fx / SIDE)];
    if (!b) return;
    const i = (fy % SIDE) * SIDE + (fx % SIDE);
    const g = ground((fx + 0.5) * FINE, (fy + 0.5) * FINE);
    if (!(b.walls[i] & 1)) {
      if (Math.abs(g - z) <= STEP_UP + 0.2 && free(b.head[i], g)) {
        b.walls[i] |= 1;
        push(fx, fy, -1);
      }
    }
    for (let s = b.head[i]; s >= 0; s = next[s])
      if (seen[s] || (hi[s] < g - BURIED && !(mark[s] & BORED))) continue;
      else if (Math.abs(hi[s] - z) <= STEP_UP && free(b.head[i], hi[s])) {
        seen[s] = 1;
        push(fx, fy, s);
      }
  };
  for (let r = 0; r < tall; r++)
    for (let c = 0; c < wide; c++) {
      if (!blocks[r * wide + c]) continue;
      for (const [dc, dr] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const [nc, nr] = [c + dc, r + dr];
        const edge = nc < 0 || nr < 0 || nc >= wide || nr >= tall;
        if (!edge && blocks[nr * wide + nc]) continue;
        for (let k = 0; k < SIDE; k++) {
          const fx = c * SIDE + (dc ? (dc < 0 ? 0 : SIDE - 1) : k);
          const fy = r * SIDE + (dr ? (dr < 0 ? 0 : SIDE - 1) : k);
          visit(fx, fy, ground((fx + 0.5) * FINE, (fy + 0.5) * FINE));
        }
      }
    }
  for (let head = 0; head < tail; head += 2) {
    const [cell, span] = [queue[head], queue[head + 1]];
    const fx = cell % cols;
    const fy = (cell - fx) / cols;
    const z = span < 0 ? ground((fx + 0.5) * FINE, (fy + 0.5) * FINE) : hi[span];
    visit(fx, fy, z);
    visit(fx - 1, fy, z);
    visit(fx + 1, fy, z);
    visit(fx, fy - 1, z);
    visit(fx, fy + 1, z);
  }

  const beneath = (
    b: Block,
    i: number,
    level: number,
    kind: number,
    state: number,
    walls: number,
  ) => {
    b.below ??= {
      level: new Float32Array(CELLS),
      state: new Uint8Array(CELLS).fill(NONE),
      kind: new Uint8Array(CELLS),
      walls: new Uint8Array(CELLS),
    };
    b.below.level[i] = level;
    b.below.kind[i] = kind;
    b.below.state[i] = state;
    b.below.walls[i] = walls;
  };
  let under = 0;
  const adrift: { x: number; y: number }[] = [];
  for (let n = 0; n < blocks.length; n++) {
    const b = blocks[n];
    if (!b) continue;
    for (let i = 0; i < CELLS; i++) {
      const fx = (n % wide) * SIDE + (i % SIDE);
      const fy = Math.floor(n / wide) * SIDE + Math.floor(i / SIDE);
      const g = ground((fx + 0.5) * FINE, (fy + 0.5) * FINE);
      let deck = -1;
      let top = -1;
      let lost = false;
      let bore = -1;
      for (let s = b.head[i]; s >= 0; s = next[s]) {
        if (mark[s] & BORED) {
          if (seen[s] && (bore < 0 || hi[s] > hi[bore])) bore = s;
          continue;
        }
        if (!seen[s]) {
          if (mark[s] & DECK && free(b.head[i], hi[s])) lost = true;
          continue;
        }
        if (mark[s] & (DECK | ROAD)) {
          const better = deck < 0 || (mark[s] & ROAD) - (mark[deck] & ROAD);
          if (better === true || better > 0) deck = s;
          else if (!better && (mark[s] & ROAD ? hi[s] > hi[deck] : hi[s] < hi[deck])) deck = s;
        }
        if (top < 0 || hi[s] < hi[top]) top = s;
      }
      if (lost && deck < 0) adrift.push({ x: (fx + 0.5) * FINE, y: (fy + 0.5) * FINE });
      const walked = (b.walls[i] & 1) !== 0;
      b.walls[i] = 0;
      if (bore >= 0) {
        if (hi[bore] > g - HOLE) {
          b.level[i] = hi[bore];
          b.kind[i] = kinds[bore];
          b.state[i] = TOP;
          continue;
        }
        beneath(b, i, hi[bore], kinds[bore], TOP, BORED);
      }
      const roofed = (z: number) => {
        for (let s = b.head[i]; s >= 0; s = next[s])
          if (lo[s] < z + TALL && hi[s] > z + HEAD && !(mark[s] & THIN)) return ROOF;
        return 0;
      };
      const best = deck >= 0 ? deck : walked ? -1 : top;
      if (best >= 0) {
        const over = !(hi[best] <= g + 1.5);
        if (over && walked) under++;
        b.level[i] = hi[best];
        b.kind[i] = kinds[best];
        b.state[i] = over && mark[best] & (DECK | ROAD) ? OVER : TOP;
        if (b.state[i] !== OVER) continue;
        let low = -1;
        for (let s = b.head[i]; s >= 0; s = next[s])
          if (seen[s] && hi[s] < hi[best] - HEAD && (low < 0 || hi[s] > hi[low])) low = s;
        if (low < 0 && !walked) continue;
        const z = low < 0 ? g : hi[low];
        beneath(b, i, z, low < 0 ? 0 : kinds[low], low < 0 ? OPEN : TOP, roofed(z));
        continue;
      }
      b.level[i] = g;
      if (walked) {
        b.walls[i] = roofed(g);
        continue;
      }
      let above = g;
      let flags = THIN | SOFT;
      for (let s = b.head[i]; s >= 0; s = next[s])
        if (hi[s] > g + LEVEL && lo[s] < g + HEAD) {
          above = Math.max(above, hi[s]);
          flags &= mark[s];
        }
      if (above === g) {
        b.walls[i] = 0;
        continue;
      }
      b.state[i] = above <= g + VAULT ? LOW : SHUT;
      b.walls[i] = flags & (THIN | SOFT);
    }
  }
  return {
    cols,
    rows,
    block: (fx, fy) => blocks[Math.floor(fy / SIDE) * wide + Math.floor(fx / SIDE)],
    under,
    adrift,
  };
}

type Put = (
  fx: number,
  fy: number,
  low: number,
  high: number,
  id: number,
  flags: number,
  kind: number,
) => void;

function solid(
  { mesh, pose, long }: Body,
  id: number,
  width: number,
  height: number,
  kindOf: (surface: string, road: boolean) => number,
  put: Put,
) {
  const [x, y] = [pose.at[0] / 100, pose.at[1] / 100];
  if (x < -300 || y < -300 || x > width + 300 || y > height + 300) return;
  const road = isRoad(mesh.name);
  const deck = BRIDGE.test(mesh.name) && !NOT_DECK.test(mesh.name);
  const fence = FENCE.test(mesh.name) && !HARD_FENCE.test(mesh.name);
  const tree = TREE.test(mesh.name) && !/house|plane|_platform/i.test(mesh.name);
  const base = (tree ? THIN : 0) | (road ? ROAD : 0) | (deck ? DECK : 0) | (fence ? SOFT : 0);
  const kind = kindOf(mesh.surface, road);
  if (mesh.corners && mesh.faces) {
    const n = mesh.corners.length / 3;
    const w = new Float32Array(n * 3);
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < n; i++) {
      const p = apply(pose, [
        mesh.corners[i * 3],
        mesh.corners[i * 3 + 1],
        mesh.corners[i * 3 + 2],
      ]);
      w[i * 3] = p[0] / 100;
      w[i * 3 + 1] = p[1] / 100;
      w[i * 3 + 2] = p[2] / 100;
      left = Math.min(left, w[i * 3]);
      right = Math.max(right, w[i * 3]);
      top = Math.min(top, w[i * 3 + 1]);
      bottom = Math.max(bottom, w[i * 3 + 1]);
    }
    if (right < 0 || bottom < 0 || left > width || top > height) return;
    const flags = base | (!long && Math.hypot(right - left, bottom - top) <= POST ? THIN : 0);
    for (let f = 0; f < mesh.faces.length; f += 3)
      triangle(
        w,
        mesh.faces[f] * 3,
        mesh.faces[f + 1] * 3,
        mesh.faces[f + 2] * 3,
        width,
        height,
        (fx, fy, z) => put(fx, fy, z - 0.05, z, id, flags, kind),
      );
    return;
  }
  for (const shape of mesh.shapes) {
    const points = shape.points.map((v) => apply(pose, v).map((c) => c / 100) as V3);
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    let [low, high] = [Infinity, -Infinity];
    for (const [px, py, pz] of points) {
      [left, right] = [Math.min(left, px), Math.max(right, px)];
      [top, bottom] = [Math.min(top, py), Math.max(bottom, py)];
      [low, high] = [Math.min(low, pz), Math.max(high, pz)];
    }
    if (right < 0 || bottom < 0 || left > width || top > height) continue;
    const flags = base | (!long && Math.hypot(right - left, bottom - top) <= POST ? THIN : 0);
    const dir = pose.axes.map((a, i) => a[2] / pose.scale[i]);
    const planes = shape.planes.map(([a, b, c, d]) => {
      const n = pose.axes.map((axis, i) => [axis, pose.scale[i], [a, b, c][i]] as const);
      const gx = n.reduce((s, [axis, k, v]) => s + (axis[0] * v) / k, 0);
      const gy = n.reduce((s, [axis, k, v]) => s + (axis[1] * v) / k, 0);
      const speed = a * dir[0] + b * dir[1] + c * dir[2];
      const o = pose.axes.map(
        (axis, i) =>
          -(axis[0] * pose.at[0] + axis[1] * pose.at[1] + axis[2] * pose.at[2]) / pose.scale[i],
      );
      return [gx, gy, speed, d - (a * o[0] + b * o[1] + c * o[2])];
    });
    const at = (px: number, py: number, slack: number) => {
      let [from, to] = [low * 100, high * 100];
      for (const [gx, gy, speed, d] of planes) {
        const rest = d - gx * px * 100 - gy * py * 100;
        if (Math.abs(speed) < 1e-4) {
          if (rest < -slack) return;
        } else if (speed > 0) to = Math.min(to, (rest + slack) / speed);
        else from = Math.max(from, (rest + slack) / speed);
      }
      return from <= to ? [Math.max(low, from / 100), Math.min(high, to / 100)] : undefined;
    };
    const tight = Math.hypot(right - left, bottom - top) < 4 ? 0.15 : FINE;
    const [fromX, toX] = [Math.max(0, left), Math.min(width, right)];
    const [fromY, toY] = [Math.max(0, top), Math.min(height, bottom)];
    for (let r = Math.floor(fromY / tight); r <= toY / tight; r++)
      for (let c = Math.floor(fromX / tight); c <= toX / tight; c++) {
        const px = Math.max(left, Math.min(right, (c + 0.5) * tight));
        const py = Math.max(top, Math.min(bottom, (r + 0.5) * tight));
        const got = at(px, py, 1);
        if (got) put(Math.floor(px / FINE), Math.floor(py / FINE), got[0], got[1], id, flags, kind);
      }
    const ring = rim(points.map(([px, py]) => [px, py]));
    for (let i = 0; i < ring.length; i++) {
      const [px, py] = ring[i];
      const [qx, qy] = ring[(i + 1) % ring.length];
      const parts = Math.max(1, Math.ceil(Math.hypot(qx - px, qy - py) / 0.35));
      for (let k = 0; k < parts; k++) {
        const x = px + ((qx - px) * k) / parts;
        const y = py + ((qy - py) * k) / parts;
        const got = at(x, y, 2);
        if (got) put(Math.floor(x / FINE), Math.floor(y / FINE), got[0], got[1], id, flags, kind);
      }
    }
  }
}

function triangle(
  w: Float32Array,
  a: number,
  b: number,
  c: number,
  width: number,
  height: number,
  put: (fx: number, fy: number, z: number) => void,
) {
  const far = (i: number, j: number) =>
    Math.hypot(w[i] - w[j], w[i + 1] - w[j + 1], w[i + 2] - w[j + 2]);
  const parts = Math.max(1, Math.ceil(Math.max(far(a, b), far(b, c), far(a, c)) / 0.3));
  if (parts > 100) {
    const twice = (w[b] - w[a]) * (w[c + 1] - w[a + 1]) - (w[c] - w[a]) * (w[b + 1] - w[a + 1]);
    if (Math.abs(twice) < 1) return;
    const clamp = (k: 0 | 1, end: number, pick: (...v: number[]) => number) =>
      Math.floor(Math.max(0, Math.min(end, pick(w[a + k], w[b + k], w[c + k]))) / FINE);
    for (let fy = clamp(1, height, Math.min); fy <= clamp(1, height, Math.max); fy++)
      for (let fx = clamp(0, width, Math.min); fx <= clamp(0, width, Math.max); fx++) {
        const x = (fx + 0.5) * FINE - w[a];
        const y = (fy + 0.5) * FINE - w[a + 1];
        const u = (x * (w[c + 1] - w[a + 1]) - (w[c] - w[a]) * y) / twice;
        const v = ((w[b] - w[a]) * y - x * (w[b + 1] - w[a + 1])) / twice;
        if (u < 0 || v < 0 || u + v > 1) continue;
        put(fx, fy, w[a + 2] + u * (w[b + 2] - w[a + 2]) + v * (w[c + 2] - w[a + 2]));
      }
    return;
  }
  for (let i = 0; i <= parts; i++)
    for (let j = 0; j <= parts - i; j++) {
      const [u, v] = [i / parts, j / parts];
      const t = 1 - u - v;
      put(
        Math.floor((w[a] * t + w[b] * u + w[c] * v) / FINE),
        Math.floor((w[a + 1] * t + w[b + 1] * u + w[c + 1] * v) / FINE),
        w[a + 2] * t + w[b + 2] * u + w[c + 2] * v,
      );
    }
}
