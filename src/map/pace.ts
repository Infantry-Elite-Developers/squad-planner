import { BESIDE, DECK, RAMP as WAY_UP, reachable, type Speeds, type Tiers } from "./field.ts";
import { BRIDGE, FENCE, GAP, KINDS, OPEN_GAP, RAMP, TYPE, WALL, type Ground } from "./ground.ts";
import type { Mobility } from "./navigation.ts";
import { materials } from "./navigationMaterials.ts";

const CLIFF = 0.9;
const CLIFF_ON_FOOT = 1.2;
const STEEP = 0.25;
const THROUGH_FENCE = 0.1;
const POCKET = 20_000;

type Layers = Pick<Ground, "kind" | "depth" | "gap" | "slope">;

function withinBorder(ground: Ground, border: [number, number][]) {
  const { step, cols, rows } = ground;
  const inside = new Uint8Array(cols * rows);
  if (border.length < 3) return inside.fill(1);
  for (let r = 0; r < rows; r++) {
    const y = (r + 0.5) * step;
    const cuts: number[] = [];
    for (let i = 0, j = border.length - 1; i < border.length; j = i++) {
      const [ax, ay] = border[i];
      const [bx, by] = border[j];
      if (ay > y !== by > y) cuts.push(((bx - ax) * (y - ay)) / (by - ay) + ax);
    }
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const first = Math.max(0, Math.ceil(cuts[k] / step - 0.5));
      const last = Math.min(cols - 1, Math.floor(cuts[k + 1] / step - 0.5));
      if (first <= last) inside.fill(1, r * cols + first, r * cols + last + 1);
    }
  }
  return inside;
}

export function groundSpeeds(
  ground: Ground,
  border: [number, number][],
  mobility: Mobility,
): Speeds {
  const { step, cols, rows, under } = ground;
  const size = cols * rows;
  const at = new Float32Array(size + (under?.cell.length ?? 0));
  const inside = withinBorder(ground, border);
  const gear = mobility.runningGear ?? 0;
  const walks = gear === 2;
  const speed = mobility.kmh / 3.6;
  const swim = (mobility.swimKmh ?? 0) / 3.6;
  const ford = mobility.fordingDepth ?? 0.55;
  const requiredGap = Math.min(OPEN_GAP, (mobility.clearance ?? 0.8) * 10);
  const cliff = walks ? CLIFF_ON_FOOT : CLIFF;
  const rates = KINDS.map((name) => materials[name]?.[gear] ?? mobility.offRoad ?? 1);
  const pace = ({ kind, depth, gap, slope }: Layers, i: number, bridge: boolean) => {
    const fence = (kind[i] & FENCE) !== 0;
    const tight = !walks && (gap[i] & GAP) < requiredGap;
    if (walks ? kind[i] & WALL : tight && !fence) return 0;
    let v = speed * (rates[kind[i] & TYPE] ?? 1);
    if (tight) v *= THROUGH_FENCE;
    if (!bridge && depth[i]) {
      const metres = depth[i] * 0.05;
      if (metres > ford) return swim;
      v *= 1 - 0.6 * (metres / ford);
    }
    const grade = slope[i] / 20;
    if (grade > cliff) return 0;
    v /= 1 + 1.5 * grade;
    return grade > mobility.uphill ? v * STEEP : v;
  };
  for (let i = 0; i < size; i++)
    if (inside[i]) at[i] = pace(ground, i, (ground.kind[i] & BRIDGE) !== 0);
  if (under)
    for (const [k, i] of under.cell.entries()) if (inside[i]) at[size + k] = pace(under, k, false);
  const speeds = { step, cols, rows, at, tiers: tiersOf(ground) };
  closePockets(speeds, POCKET / step ** 2);
  return speeds;
}

function tiersOf({ cols, rows, kind, gap, under }: Ground): Tiers | undefined {
  if (!under) return;
  const size = cols * rows;
  const side = new Uint8Array(size);
  const lower = new Int32Array(size);
  const beside = (i: number) => {
    const c = i % cols;
    const r = (i - c) / cols;
    for (let y = Math.max(0, r - 2); y <= Math.min(rows - 1, r + 2); y++)
      for (let x = Math.max(0, c - 2); x <= Math.min(cols - 1, c + 2); x++)
        side[y * cols + x] ||= BESIDE;
  };
  for (const [k, i] of under.cell.entries()) {
    lower[i] = size + k;
    beside(i);
  }
  for (let i = 0; i < size; i++)
    if (kind[i] & BRIDGE) {
      beside(i);
      side[i] = DECK;
    }
  for (let i = 0; i < size; i++) if (gap[i] & RAMP && side[i] !== DECK) side[i] = WAY_UP;
  return { cell: under.cell, lower, side };
}

function closePockets(speeds: Speeds, least: number) {
  const { at, cols, rows, tiers } = speeds;
  const size = cols * rows;
  const seen = new Uint8Array(at.length);
  const queue = new Int32Array(at.length);
  for (let start = 0; start < at.length; start++) {
    if (seen[start] || !at[start]) continue;
    let count = 1;
    queue[0] = start;
    seen[start] = 1;
    const add = (next: number) => {
      if (seen[next] || !at[next]) return;
      seen[next] = 1;
      queue[count++] = next;
    };
    for (let head = 0; head < count; head++) {
      const node = queue[head];
      const i = node < size ? node : tiers!.cell[node - size];
      const col = i % cols;
      for (const next of [
        col ? i - 1 : -1,
        col < cols - 1 ? i + 1 : -1,
        i - cols,
        i + cols < size ? i + cols : -1,
      ]) {
        if (next < 0) continue;
        if (tiers && (node !== i || tiers.side[i] || tiers.side[next] === DECK))
          reachable(speeds, node, next).forEach(add);
        else add(next);
      }
    }
    if (count < least) for (let k = 0; k < count; k++) at[queue[k]] = 0;
  }
}
