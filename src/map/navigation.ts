import { heightAt, type Heights } from "../heights.ts";
import type { Point } from "./coords.ts";
import type { Surface } from "./navigationSurfaces.ts";
import type { Obstructions } from "./navigationObstacles.ts";
import type { MaterialAt } from "./navigationMaterials.ts";

export type Mobility = {
  kmh: number;
  mode?: "air" | "water";
  swimKmh?: number;
  uphill: number;
  downhill: number;
  start: number;
  acceleration?: number;
  shifts?: { seconds: number; thresholds: number[] };
  offRoad?: number;
  fordingDepth?: number;
  clearance?: number;
  runningGear?: 0 | 1 | 2;
};
export type Route = { points: Point[]; arrivals?: number[]; metres: number; seconds: number };

export function withLaunch(route: Route, mobility: Mobility): Route {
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

export function routePosition({ points, arrivals, seconds }: Route, time: number): Point {
  if (time <= 0 || !seconds) return points[0];
  if (time >= seconds) return points[points.length - 1];
  let lo = 0;
  let hi = points.length - 1;
  if (arrivals) {
    if (time <= arrivals[0]) return points[0];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (arrivals[mid] <= time) lo = mid;
      else hi = mid;
    }
  }
  const start = arrivals?.[lo] ?? 0;
  const fraction = (time - start) / ((arrivals?.[hi] ?? seconds) - start);
  const a = points[lo];
  const b = points[hi];
  return { x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction };
}
export type EndpointIssue = "water" | "obstacle" | "land";
type Entry = { id: number; score: number };

class Queue {
  private items: Entry[] = [];

  push(entry: Entry) {
    let i = this.items.length;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.items[parent].score <= entry.score) break;
      this.items[i] = this.items[parent];
      i = parent;
    }
    this.items[i] = entry;
  }

  pop(): Entry | undefined {
    const first = this.items[0];
    const last = this.items.pop();
    if (!last || !this.items.length) return first;
    let i = 0;
    while (2 * i + 1 < this.items.length) {
      let child = 2 * i + 1;
      if (this.items[child + 1]?.score < this.items[child].score) child++;
      if (this.items[child].score >= last.score) break;
      this.items[i] = this.items[child];
      i = child;
    }
    this.items[i] = last;
    return first;
  }
}

export function inside({ x, y }: Point, border: [number, number][]) {
  if (border.length < 3) return true;
  let within = false;
  for (let i = 0, j = border.length - 1; i < border.length; j = i++) {
    const [a, b] = border[i];
    const [c, d] = border[j];
    if (b > y !== d > y && x < a + ((y - b) * (c - a)) / (d - b)) within = !within;
  }
  return within;
}

function impassableWater(terrain: Surface | undefined, mobility: Mobility) {
  return (
    !mobility.swimKmh &&
    (terrain === "water" ||
      (typeof terrain === "object" && terrain.depth > (mobility.fordingDepth ?? 0)))
  );
}

function navigableWater(terrain: Surface | undefined) {
  return terrain === "water" || (typeof terrain === "object" && terrain.depth >= 0.35);
}

export function endpointIssue(
  point: Point,
  mobility: Mobility,
  surface?: (point: Point) => Surface,
  obstructed?: Obstructions,
): EndpointIssue | undefined {
  if (mobility.mode === "air") return;
  const terrain = surface?.(point);
  if (mobility.mode === "water") return navigableWater(terrain) ? undefined : "land";
  if (impassableWater(terrain, mobility)) return "water";
  if (obstructed?.(point, point)) return "obstacle";
}

export function spawnOrigin(base: Point, available: (point: Point) => boolean): Point | undefined {
  if (available(base)) return base;
  for (let radius = 4; radius <= 48; radius += 4) {
    for (let i = 0; i < 16; i++) {
      const angle = (i * Math.PI) / 8;
      const point = { x: base.x + Math.cos(angle) * radius, y: base.y + Math.sin(angle) * radius };
      if (available(point)) return point;
    }
  }
}

export function navigate(
  heights: Heights,
  width: number,
  height: number,
  border: [number, number][],
  mobility: Mobility,
  start: Point,
  finish: Point,
  surface?: (point: Point) => Surface,
  obstructed?: Obstructions,
  materialAt?: MaterialAt,
  avoid: Point[] = [],
): Route | null {
  const valid = (p: Point, terrain = surface?.(p)) =>
    p.x >= 0 &&
    p.y >= 0 &&
    p.x <= width &&
    p.y <= height &&
    inside(p, border) &&
    (mobility.mode === "air" ||
      (mobility.mode === "water" ? navigableWater(terrain) : !impassableWater(terrain, mobility)));
  if (!valid(start) || !valid(finish)) return null;
  if (mobility.mode === "air") {
    const metres = Math.hypot(finish.x - start.x, finish.y - start.y);
    const speed = mobility.kmh / 3.6;
    const gain = mobility.acceleration ?? 0;
    const launch = gain > 0 ? Math.min(speed, Math.sqrt((2 * speed * metres) / gain)) : speed;
    const extra = gain > 0 ? (launch / speed) * gain * (1 - launch / (2 * speed)) : 0;
    return { points: [start, finish], metres, seconds: metres / speed + extra };
  }
  if (mobility.mode !== "water" && (obstructed?.(start, start) || obstructed?.(finish, finish)))
    return null;
  if (start.x === finish.x && start.y === finish.y)
    return { points: [start], metres: 0, seconds: 0 };
  const step =
    obstructed || materialAt || surface
      ? Math.max(4, Math.ceil(Math.max(width, height) / 850))
      : Math.max(10, Math.ceil(Math.max(width, height) / 440));
  const cols = Math.floor(width / step) + 1;
  const rows = Math.floor(height / step) + 1;
  const first = cols * rows;
  const last = first + 1;
  const point = (id: number) => {
    if (id === first) return start;
    if (id === last) return finish;
    return { x: (id % cols) * step, y: Math.floor(id / cols) * step };
  };
  const elevation = ({ x, y }: Point) => heightAt(heights, x, y, width, height);
  const speed = mobility.kmh / 3.6;
  const swimSpeed = (mobility.swimKmh ?? 0) / 3.6;
  const floats = (terrain: Surface | undefined) =>
    swimSpeed > 0 &&
    (terrain === "water" ||
      (typeof terrain === "object" && terrain.depth > (mobility.fordingDepth ?? 0.55)));
  const maxSpeed = Math.max(speed, swimSpeed);
  const runningGear = mobility.runningGear ?? 0;
  const clearance = mobility.clearance ?? 0;
  const fallback = (terrain: Surface | undefined) =>
    terrain === "ground" || typeof terrain === "object" ? (mobility.offRoad ?? 1) : 1;
  const material = (p: Point, terrain: Surface | undefined) =>
    terrain === "bridge" || (typeof terrain === "object" && terrain.depth > 0)
      ? undefined
      : materialAt?.(p);
  const cost = (a: Point, b: Point) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy);
    if (!distance) return 0;
    if (mobility.mode !== "water" && obstructed?.(a, b)) return Infinity;
    const samples = Math.ceil(distance / 3);
    if (mobility.mode === "water") {
      for (let i = 1; i <= samples; i++) {
        if (!valid({ x: a.x + (dx * i) / samples, y: a.y + (dy * i) / samples })) return Infinity;
      }
      return distance / speed;
    }
    const sideX = (dy / distance) * clearance;
    const sideY = (dx / distance) * clearance;
    let previousSurface = surface?.(a);
    let previousMaterial = material(a, previousSurface);
    let z = elevation(a);
    let total = 0;
    for (let i = 1; i <= samples; i++) {
      const p = { x: a.x + (dx * i) / samples, y: a.y + (dy * i) / samples };
      const currentSurface = surface?.(p);
      if (!valid(p, currentSurface)) return Infinity;
      const currentMaterial = material(p, currentSurface);
      const next = elevation(p);
      const run = distance / samples;
      const swimming = floats(currentSurface);
      const wasSwimming = floats(previousSurface);
      if (swimming && wasSwimming) {
        total += run / swimSpeed;
        z = next;
        previousSurface = currentSurface;
        previousMaterial = currentMaterial;
        continue;
      }
      const rise =
        typeof currentSurface === "object" && typeof previousSurface === "object"
          ? currentSurface.elevation - previousSurface.elevation
          : next - z;
      const grade = currentSurface === "bridge" || previousSurface === "bridge" ? 0 : rise / run;
      const traction =
        runningGear === 2 ? 1 : Math.min(previousMaterial?.[3] ?? 1, currentMaterial?.[3] ?? 1);
      if (Math.abs(grade) > (grade < 0 ? mobility.downhill : mobility.uphill) * traction)
        return Infinity;
      if (
        clearance &&
        !swimming &&
        !wasSwimming &&
        currentSurface !== "bridge" &&
        previousSurface !== "bridge"
      ) {
        const left = { x: p.x - sideX, y: p.y + sideY };
        const right = { x: p.x + sideX, y: p.y - sideY };
        if (!valid(left) || !valid(right)) return Infinity;
        const crossSlope = Math.abs(elevation(left) - elevation(right)) / (2 * clearance);
        if (crossSlope > mobility.uphill * traction) return Infinity;
      }
      const waterDepth = Math.max(
        typeof currentSurface === "object" ? currentSurface.depth : 0,
        typeof previousSurface === "object" ? previousSurface.depth : 0,
      );
      const before = previousMaterial?.[runningGear] ?? fallback(previousSurface);
      const after = currentMaterial?.[runningGear] ?? fallback(currentSurface);
      const surfaceFactor =
        waterDepth > 0
          ? 0.8 - 0.4 * Math.min(1, waterDepth / (mobility.fordingDepth ?? waterDepth))
          : previousMaterial || currentMaterial
            ? 2 / (1 / before + 1 / after)
            : Math.min(before, after);
      const travelSpeed =
        swimming || wasSwimming
          ? Math.min(swimSpeed, speed * surfaceFactor)
          : speed * surfaceFactor;
      total +=
        (run * Math.hypot(1, grade) * (1 + Math.abs(grade) * (grade < 0 ? 1 : 2))) / travelSpeed;
      z = next;
      previousSurface = currentSurface;
      previousMaterial = currentMaterial;
    }
    return total;
  };
  const searchRadius = Math.max(
    12,
    Math.min(120, Math.hypot(finish.x - start.x, finish.y - start.y) / 9),
  );
  const distances = new Float64Array(last + 1).fill(Infinity);
  const previous = new Int32Array(last + 1).fill(-1);
  const visited = new Uint8Array(last + 1);
  const queue = new Queue();
  distances[first] = 0;
  queue.push({ id: first, score: 0 });

  let visits = 0;
  for (let entry = queue.pop(); entry; entry = queue.pop()) {
    const { id } = entry;
    if (visited[id]) continue;
    if (avoid.length && ++visits > 160_000) return null;
    if (id === last) {
      const points = [finish];
      let metres = 0;
      for (let next = id; previous[next] >= 0; next = previous[next]) {
        const a = point(next);
        const b = point(previous[next]);
        metres += Math.hypot(a.x - b.x, a.y - b.y);
        points.push(b);
      }
      points.reverse();
      const arrivals = [0];
      for (let i = 1; i < points.length; i++) {
        arrivals.push(arrivals[i - 1] + cost(points[i - 1], points[i]));
      }
      return withLaunch(
        { points, arrivals, metres, seconds: arrivals[arrivals.length - 1] },
        mobility,
      );
    }
    visited[id] = 1;
    const a = point(id);
    const relax = (next: number, b: Point) => {
      if (visited[next]) return;
      const penalty =
        avoid.length &&
        avoid.some((p) => Math.abs(p.x - b.x) < searchRadius && Math.abs(p.y - b.y) < searchRadius);
      const time = distances[id] + cost(a, b) * (penalty ? 3 : 1);
      if (time >= distances[next]) return;
      distances[next] = time;
      previous[next] = id;
      queue.push({ id: next, score: time + Math.hypot(finish.x - b.x, finish.y - b.y) / maxSpeed });
    };
    if (Math.hypot(finish.x - a.x, finish.y - a.y) <= step * 2) relax(last, finish);
    const x = Math.round(a.x / step);
    const y = Math.round(a.y / step);
    for (let row = y - 1; row <= y + 1; row++)
      for (let col = x - 1; col <= x + 1; col++)
        if (row >= 0 && row < rows && col >= 0 && col < cols)
          relax(row * cols + col, { x: col * step, y: row * step });
  }
  return null;
}

export function routeAlternatives(primary: Route, ...args: Parameters<typeof navigate>): Route[] {
  if (args[4].mode === "air" || primary.metres < 80 || primary.points.length < 8) return [];
  const routes = [primary];
  const samples = (route: Route) =>
    route.points.filter(
      (_, i, points) =>
        i >= points.length * 0.18 &&
        i <= points.length * 0.82 &&
        i % Math.max(1, Math.floor(points.length / 28)) === 0,
    );
  const radius = Math.max(
    12,
    Math.min(120, Math.hypot(args[5].x - args[6].x, args[5].y - args[6].y) / 9),
  );
  for (let i = 0; i < 2; i++) {
    args[10] = routes.flatMap(samples);
    const candidate = navigate(...args);
    if (!candidate || candidate.seconds > primary.seconds * 1.8) break;
    const segments = samples(candidate);
    const distinct = routes.every((route) =>
      segments.some((point) =>
        route.points.every((old) => Math.hypot(old.x - point.x, old.y - point.y) >= radius * 0.65),
      ),
    );
    if (!distinct) break;
    routes.push(candidate);
  }
  return routes.slice(1).sort((a, b) => a.seconds - b.seconds);
}
