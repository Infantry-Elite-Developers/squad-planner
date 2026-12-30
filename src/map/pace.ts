import { heightAt, type Heights } from "../heights.ts";
import { BRIDGE, DEEP_UNKNOWN, FENCE, KINDS, type Ground } from "./ground.ts";
import type { Speeds } from "./field.ts";
import type { Mobility } from "./navigation.ts";
import { materials } from "./navigationMaterials.ts";

const SPAN = 5;
const CLIFF = 0.9;
const CLIFF_ON_FOOT = 1.2;
const STEEP = 0.25;
const UNKNOWN_FORD = 0.25;
const ON_FOOT = 0.3;
const THROUGH_FENCE = 0.1;
const POCKET = 20_000;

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
  heights: Heights,
  width: number,
  height: number,
  border: [number, number][],
  mobility: Mobility,
): Speeds {
  const { step, cols, rows, kind, depth, gap } = ground;
  const at = new Float32Array(cols * rows);
  const inside = withinBorder(ground, border);
  const gear = mobility.runningGear ?? 0;
  const walks = gear === 2;
  const speed = mobility.kmh / 3.6;
  const swim = (mobility.swimKmh ?? 0) / 3.6;
  const ford = mobility.fordingDepth ?? 0.55;
  const clearance = walks ? ON_FOOT : (mobility.clearance ?? 0);
  const cliff = walks ? CLIFF_ON_FOOT : CLIFF;
  const rates = KINDS.map((name) => materials[name]?.[gear] ?? mobility.offRoad ?? 1);
  const height2 = (x: number, y: number) => heightAt(heights, x, y, width, height);
  for (let i = 0; i < at.length; i++) {
    if (!inside[i]) continue;
    const bridge = (kind[i] & BRIDGE) !== 0;
    const fence = (kind[i] & FENCE) !== 0;
    const tight = gap[i] < clearance * 10;
    if (tight && !fence) continue;
    let v = speed * (rates[kind[i] & 63] ?? 1);
    if (tight && !walks) v *= THROUGH_FENCE;
    if (!bridge && depth[i] === DEEP_UNKNOWN) v = swim ? Math.min(swim, v) : v * UNKNOWN_FORD;
    else if (!bridge && depth[i]) {
      const metres = depth[i] * 0.05;
      if (metres <= ford) v *= 1 - 0.6 * (metres / ford);
      else if (swim) v = swim;
      else continue;
      if (metres > ford) {
        at[i] = v;
        continue;
      }
    }
    if (!bridge) {
      const x = ((i % cols) + 0.5) * step;
      const y = (Math.floor(i / cols) + 0.5) * step;
      const across = height2(x + SPAN, y) - height2(x - SPAN, y);
      const along = height2(x, y + SPAN) - height2(x, y - SPAN);
      const grade = Math.hypot(across, along) / (2 * SPAN);
      if (grade > cliff) continue;
      v /= 1 + 1.5 * grade;
      if (grade > mobility.uphill) v *= STEEP;
    }
    at[i] = v;
  }
  closePockets(at, cols, rows, POCKET / step ** 2);
  return { step, cols, rows, at };
}

function closePockets(at: Float32Array, cols: number, rows: number, least: number) {
  const seen = new Uint8Array(at.length);
  const queue = new Int32Array(at.length);
  for (let start = 0; start < at.length; start++) {
    if (seen[start] || !at[start]) continue;
    let size = 1;
    queue[0] = start;
    seen[start] = 1;
    for (let head = 0; head < size; head++) {
      const i = queue[head];
      const col = i % cols;
      for (const next of [
        col ? i - 1 : -1,
        col < cols - 1 ? i + 1 : -1,
        i - cols,
        i + cols < cols * rows ? i + cols : -1,
      ]) {
        if (next < 0 || seen[next] || !at[next]) continue;
        seen[next] = 1;
        queue[size++] = next;
      }
    }
    if (size < least) for (let k = 0; k < size; k++) at[queue[k]] = 0;
  }
}
