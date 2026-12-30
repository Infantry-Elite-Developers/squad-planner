import type { Heights } from "../heights.ts";
import type { Point } from "./coords.ts";
import { nearestOpen, timeField, trace, variants, type Speeds } from "./field.ts";
import { decodeGround, type Ground } from "./ground.ts";
import type { EndpointIssue, Mobility, Route } from "./navigation.ts";
import { groundSpeeds } from "./pace.ts";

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
) {
  const ground = await openGround(file);
  if (!ground) throw new Error("ground");
  const speeds = groundSpeeds(ground, heights, width, height, border, mobility);
  const startIssue = issue(ground, speeds, start);
  const finishIssue = issue(ground, speeds, finish);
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

function issue(ground: Ground, speeds: Speeds, p: Point): EndpointIssue | undefined {
  const open = nearestOpen(speeds, p);
  if (open !== undefined && speeds.at[open]) return;
  const i = Math.floor(p.y / ground.step) * ground.cols + Math.floor(p.x / ground.step);
  return ground.depth[i] ? "water" : "obstacle";
}
