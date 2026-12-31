import { BRIDGE, FENCE, GAP, KINDS, TYPE, type Ground } from "./ground.ts";

const paved = new Set(["asphalt", "asphaltwet", "concrete", "brick"]);
const gravel = new Set(["gravel", "dirtgravel"]);
const repairable = new Set(["", "grass", "grasstall", "grasstall_rustle", "dirt"]);
const roadClass = KINDS.map((kind) => (paved.has(kind) ? 1 : gravel.has(kind) ? 2 : 0));
const canRepair = KINDS.map((kind) => repairable.has(kind));
const MAX_GAP_METRES = 4;
const MIN_CLEARANCE_DECIMETRES = 15;
const directions = [
  [1, 0],
  [0, 1],
  [1, 1],
  [-1, 1],
] as const;

export function repairRoadGaps({ step, cols, rows, kind, depth, gap }: Ground): number {
  const maxGap = Math.floor(MAX_GAP_METRES / step);
  if (!maxGap) return 0;
  const repairs = new Map<number, number>();
  const dryAndClear = (index: number) =>
    !depth[index] &&
    !(kind[index] & (BRIDGE | FENCE)) &&
    (gap[index] & GAP) >= MIN_CLEARANCE_DECIMETRES;
  const roadAt = (index: number) => roadClass[kind[index] & TYPE];
  for (let row = maxGap + 2; row < rows - maxGap - 2; row++) {
    for (let col = maxGap + 2; col < cols - maxGap - 2; col++) {
      const start = row * cols + col;
      const road = roadAt(start);
      if (!road || !dryAndClear(start)) continue;
      for (const [dx, dy] of directions) {
        const shift = dx + dy * cols;
        const across = dy - dx * cols;
        const first = start + shift;
        if (!canRepair[kind[first] & TYPE] || !dryAndClear(first)) continue;
        if (roadAt(start + across) !== road || roadAt(start - across) !== road) continue;
        const limit = Math.floor(maxGap / Math.hypot(dx, dy));
        for (let length = 1; length <= limit; length++) {
          const end = start + (length + 1) * shift;
          if (roadAt(end) === road && dryAndClear(end)) {
            if (roadAt(end + across) === road && roadAt(end - across) === road) {
              for (let offset = 1; offset <= length; offset++)
                repairs.set(start + offset * shift, kind[start] & TYPE);
            }
            break;
          }
          if (!canRepair[kind[end] & TYPE] || !dryAndClear(end)) break;
        }
      }
    }
  }
  for (const [index, surface] of repairs) kind[index] = (kind[index] & ~TYPE) | surface;
  return repairs.size;
}
