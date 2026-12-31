import type { Heights } from "../heights.ts";
import type { Point } from "./coords.ts";
import { nearestOpen, timeField, trace, variants, type Speeds } from "./field.ts";
import { BRIDGE, decodeGround, KINDS, type Ground } from "./ground.ts";
import { inside, type EndpointIssue, type Mobility, type Route } from "./navigation.ts";
import { harjuRiver, mappedWaterSurface } from "./navigationSurfaces.ts";
import { groundSpeeds } from "./pace.ts";
import { repairRoadGaps } from "./groundRoads.ts";

function withLaunch(route: Route, mobility: Mobility): Route {
  const { points, metres } = route;
  const speed = mobility.kmh / 3.6;
  const arrivals = [...(route.arrivals ?? [0, route.seconds])];
  const firstLeg = Math.min(60, metres);
  let launchDistance = 0;
  let launchTime = 0;
  for (let i = 1; i < points.length && launchDistance < firstLeg; i++) {
    const a = points[i - 1];
    const b = points[i];
    const leg = Math.hypot(a.x - b.x, a.y - b.y);
    if (!leg) continue;
    const initial = Math.min(leg, firstLeg - launchDistance);
    launchDistance += initial;
    launchTime += (initial / leg) * (arrivals[i] - arrivals[i - 1]);
  }
  const launchSpeed = launchTime > 0 ? launchDistance / launchTime : speed;
  const acceleration = mobility.acceleration ?? 0;
  const rate = acceleration > 0 ? speed / acceleration : Infinity;
  const peak = Math.min(launchSpeed, Math.sqrt(2 * rate * metres));
  const extra = rate === Infinity ? 0 : peak / rate - (peak * peak) / (2 * rate * launchSpeed);
  const shift = mobility.shifts;
  const shiftTime = shift
    ? shift.seconds * shift.thresholds.filter((kmh) => kmh < peak * 3.6).length
    : 0;
  for (let i = 0; i < arrivals.length; i++) {
    const progress = launchTime > 0 ? Math.min(1, arrivals[i] / launchTime) : 1;
    arrivals[i] += mobility.start + progress * (extra + shiftTime);
  }
  return {
    points,
    arrivals,
    metres,
    seconds: route.seconds + mobility.start + extra + shiftTime,
  };
}

export async function openGround(file: ArrayBuffer): Promise<Ground | null> {
  const head = new Uint8Array(file, 0, Math.min(2, file.byteLength));
  if (head[0] !== 0x1f || head[1] !== 0x8b) return decodeGround(file);
  const plain = new Response(file).body!.pipeThrough(new DecompressionStream("gzip"));
  return decodeGround(await new Response(plain).arrayBuffer());
}

export async function planOnGround(
  file: ArrayBuffer,
  heights: Heights,
  width: number,
  height: number,
  border: [number, number][],
  mobility: Mobility,
  start: Point,
  finish: Point,
  options: { id?: string; fromBase?: boolean } = {},
) {
  const ground = await openGround(file);
  if (
    !ground ||
    ground.cols !== Math.ceil(width / ground.step) ||
    ground.rows !== Math.ceil(height / ground.step)
  )
    throw new Error("ground");
  if (options.id === "harju") applyHarjuCrossings(ground, width, height);
  if (options.id === "manicouagan") restoreManicouaganRoad(ground, width, height);
  repairRoadGaps(ground);
  const speeds = groundSpeeds(ground, heights, width, height, border, mobility);
  const startIssue = issue(ground, speeds, start, options.fromBase ? 48 : 0);
  const finishIssue = issue(ground, speeds, finish, 0);
  const field = startIssue || finishIssue ? null : timeField(speeds, start);
  const fastest = field && trace(field, finish);
  return {
    route: fastest && withLaunch(fastest, mobility),
    startIssue,
    finishIssue,
    alternatives: () => {
      const back = field && timeField(speeds, finish);
      return back
        ? variants(field, back)
            .slice(1)
            .map((route) => withLaunch(route, mobility))
        : [];
    },
  };
}

function issue(ground: Ground, speeds: Speeds, p: Point, snap: number): EndpointIssue | undefined {
  const open = nearestOpen(speeds, p, snap);
  if (open !== undefined && speeds.at[open]) return;
  const i = Math.floor(p.y / ground.step) * ground.cols + Math.floor(p.x / ground.step);
  return ground.depth[i] ? "water" : "obstacle";
}

function applyHarjuCrossings(ground: Ground, width: number, height: number) {
  const crossings = mappedWaterSurface("harju", width, height);
  const { step, cols } = ground;
  const left = (Math.min(...harjuRiver.map(([x]) => x)) * width) / 1000;
  const right = (Math.max(...harjuRiver.map(([x]) => x)) * width) / 1000;
  const top = (Math.min(...harjuRiver.map(([, y]) => y)) * height) / 1000;
  const bottom = (Math.max(...harjuRiver.map(([, y]) => y)) * height) / 1000;
  for (let row = Math.floor(top / step); row * step < bottom; row++) {
    for (let col = Math.floor(left / step); col * step < right; col++) {
      const point = { x: (col + 0.5) * step, y: (row + 0.5) * step };
      const i = row * cols + col;
      if (crossings?.(point) === "bridge") {
        ground.kind[i] |= BRIDGE;
        ground.depth[i] = 0;
        ground.gap[i] = 255;
      } else if (
        inside({ x: (point.x * 1000) / width, y: (point.y * 1000) / height }, harjuRiver)
      ) {
        ground.kind[i] &= ~BRIDGE;
        ground.depth[i] = 254;
      }
    }
  }
}

const manicouaganRoad = [
  [228, 325],
  [309, 350],
  [384, 390],
  [427, 422],
  [497, 465],
  [562, 503],
  [632, 565],
  [656, 615],
  [635, 664],
  [583, 699],
  [511, 726],
  [443, 747],
  [390, 774],
  [341, 814],
  [331, 852],
  [341, 895],
  [368, 949],
  [387, 1016],
  [409, 1086],
  [433, 1153],
  [446, 1218],
  [433, 1298],
  [446, 1373],
  [486, 1440],
  [476, 1534],
  [473, 1604],
  [476, 1674],
  [465, 1741],
  [473, 1835],
] as const;

function restoreManicouaganRoad(ground: Ground, width: number, height: number) {
  const { step, cols, rows, kind, depth } = ground;
  const asphalt = KINDS.indexOf("asphalt");
  const gravel = KINDS.indexOf("gravel");
  const surfaces = new Set(["asphalt", "asphaltwet", "concrete", "brick", "gravel", "dirtgravel"]);
  const radius = 4;
  for (let i = 1; i < manicouaganRoad.length; i++) {
    const [from, to] = [manicouaganRoad[i - 1], manicouaganRoad[i]].map(([x, y]) => ({
      x: (x * width) / 4031,
      y: (y * height) / 4031,
    }));
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const lengthSq = dx * dx + dy * dy;
    const left = Math.max(0, Math.floor((Math.min(from.x, to.x) - radius) / step));
    const right = Math.min(cols - 1, Math.floor((Math.max(from.x, to.x) + radius) / step));
    const top = Math.max(0, Math.floor((Math.min(from.y, to.y) - radius) / step));
    const bottom = Math.min(rows - 1, Math.floor((Math.max(from.y, to.y) + radius) / step));
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) {
        const cell = row * cols + col;
        if (depth[cell] || surfaces.has(KINDS[kind[cell] & 63])) continue;
        const x = (col + 0.5) * step - from.x;
        const y = (row + 0.5) * step - from.y;
        const along = Math.max(0, Math.min(1, (x * dx + y * dy) / lengthSq));
        if (Math.hypot(x - along * dx, y - along * dy) <= radius)
          kind[cell] = (kind[cell] & 192) | (i <= 15 ? asphalt : gravel);
      }
    }
  }
}
