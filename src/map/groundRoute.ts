import type { Heights } from "../heights.ts";
import type { Point } from "./coords.ts";
import { nearestOpen, timeField, trace, variants, type Speeds } from "./field.ts";
import { decodeGround, type Ground } from "./ground.ts";
import type { EndpointIssue, Mobility, Route } from "./navigation.ts";
import { groundSpeeds } from "./pace.ts";

const LAUNCH = 60;

export async function openGround(file: ArrayBuffer): Promise<Ground | null> {
  const head = new Uint8Array(file, 0, Math.min(2, file.byteLength));
  if (head[0] !== 0x1f || head[1] !== 0x8b) return decodeGround(file);
  const plain = new Response(file).body!.pipeThrough(new DecompressionStream("gzip"));
  return decodeGround(await new Response(plain).arrayBuffer());
}

const launched = (route: Route, seconds: number): Route => {
  const share = Math.min(1, route.metres / LAUNCH);
  const extra = seconds * share;
  return {
    ...route,
    arrivals: route.arrivals?.map(
      (time) => time + extra * Math.min(1, route.seconds ? (time * 10) / route.seconds : 1),
    ),
    seconds: route.seconds + extra,
  };
};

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
  const gain = mobility.acceleration ?? 0;
  return {
    route: fastest && launched(fastest, gain),
    startIssue,
    finishIssue,
    alternatives: () => {
      const back = field && timeField(speeds, finish);
      return back
        ? variants(field, back)
            .slice(1)
            .map((route) => launched(route, gain))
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
