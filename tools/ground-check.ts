import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import borders from "../src/data/borders.json" with { type: "json" };
import { BRIDGE, decodeGround, FENCE, GAP, KINDS } from "../src/map/ground.ts";
import { groundSpeeds } from "../src/map/pace.ts";
import { createJudge, folderOf, movers } from "./judge.ts";
import { isRoad } from "./solids.ts";

const [solidsDir, reliefs, grids, id, starts = "14", goals = "24", seed = "7"] =
  process.argv.slice(2);
if (!id) {
  console.log(
    "usage: node tools/ground-check.ts <solids folder> <relief folder> <grid folder> <map>",
  );
  process.exit(1);
}
const plain = gunzipSync(readFileSync(new URL(`${id}-ground.bin`, folderOf(grids))));
const ground = decodeGround(new Uint8Array(plain).buffer)!;
const { cols, rows, step, kind, depth, gap, under } = ground;
const judge = createJudge(id, solidsDir, reliefs, ground);
const { land, solids, near, names, owner, hit, played } = judge;
const border = (borders as unknown as Record<string, [number, number][]>)[id] ?? [];

const problems = new Map<string, { n: number; x: number; y: number; name: string }>();
const note = (what: string, name: string, x: number, y: number) => {
  const key = `${what}|${Math.floor(x / 20)}|${Math.floor(y / 20)}`;
  const known = problems.get(key);
  if (known) known.n++;
  else problems.set(key, { n: 1, x, y, name });
};

let walked = 0;
let routes = 0;
let [driven, barred, cut] = [0, 0, 0];
for (const [who, mover] of Object.entries(movers)) {
  const speeds = groundSpeeds(ground, border, mover);
  for (const line of judge.ways(speeds, Number(starts), Number(goals), Number(seed))) {
    routes++;
    walked += judge.walk(line, who, (what, name, { x, y }) => note(`${who}: ${what}`, name, x, y));
  }
  if (who === "пешком") continue;
  const sums = judge.drives(who, speeds, (a, b, metres) =>
    note(
      `${who}: дорога рвётся`,
      `до ${b.x.toFixed(0)},${b.y.toFixed(0)} ${metres ? `${metres.toFixed(0)} м` : "нет пути"}`,
      a.x,
      a.y,
    ),
  );
  driven += sums.driven;
  barred += sums.barred;
  cut += sums.cut;
}

const HARD = new Set(["asphalt", "asphaltwet", "concrete", "brick"].map((k) => KINDS.indexOf(k)));
let road = 0;
let taken = 0;
let below = 0;
let buried = 0;
const lowerOf = new Map([...(under?.cell ?? [])].map((i, k) => [i, k]));
for (const { mesh, spots } of solids.strips) {
  if (!isRoad(mesh.name)) continue;
  for (let k = 0; k + 1 < spots.length; k++) {
    const x = (spots[k].x + spots[k + 1].x) / 2;
    const y = (spots[k].y + spots[k + 1].y) / 2;
    const z = (spots[k].high + spots[k + 1].high) / 2;
    if (x < 4 || y < 4 || x > cols * step - 4 || y > rows * step - 4) continue;
    if (!played(x, y)) continue;
    if (z < land(x, y) - 0.6 && !spots[k].bored) {
      buried += Math.hypot(spots[k + 1].x - spots[k].x, spots[k + 1].y - spots[k].y);
      continue;
    }
    const long = Math.hypot(spots[k + 1].x - spots[k].x, spots[k + 1].y - spots[k].y);
    road += long;
    const c = Math.floor(x / step);
    const r = Math.floor(y / step);
    let open = false;
    const typed = new Set<boolean>();
    let dry = false;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const n = (r + j) * cols + c + i;
        const low = spots[k].bored ? lowerOf.get(n) : undefined;
        const what = (low === undefined ? kind[n] : under!.kind[low]) & 31;
        if ((gap[n] & GAP) >= 14 || kind[n] & FENCE) open = true;
        typed.add(!HARD.has(what));
        if (kind[n] & BRIDGE || depth[n] <= 11) dry = true;
      }
    const found: string[] = [];
    for (const t of near(x, y)) {
      const q = hit([x, y, z + 1.2], [x, y, z - 0.6], t);
      if (q !== undefined) found.push(names[owner[t]].surface);
    }
    const roof = near(x, y).some((t) => hit([x, y, z + 1], [x, y, z + 40], t) !== undefined);
    if (kind[r * cols + c] & BRIDGE && roof && z < land(x, y) + 1.5) {
      below += long;
      const lanes = spots[k].bored ? [-3, -2, -1, 0, 1, 2, 3] : [-1, 0, 1];
      const clear = lanes.some((j) =>
        lanes.some((i) => {
          const n = (r + j) * cols + c + i;
          const low = lowerOf.get(n);
          if (low === undefined) return !(kind[n] & BRIDGE) && (gap[n] & GAP) >= 14;
          return (under!.gap[low] & GAP) >= 14 || under!.kind[low] & FENCE;
        }),
      );
      if (!clear) note("под мостом закрыто", mesh.name, x, y);
      continue;
    }
    const busy = [0.75, 1.5].some((up) =>
      Array.from({ length: 16 }, (_, k) => (k * Math.PI) / 8).some((turn) => {
        const [dx, dy] = [Math.cos(turn) * 2, Math.sin(turn) * 2];
        const parts = [x, x + dx].flatMap((u) => [y, y + dy].flatMap((v) => near(u, v)));
        return parts.some((t) => hit([x, y, z + up], [x + dx, y + dy, z + up], t) !== undefined);
      }),
    );
    if (!open) {
      if (busy || roof) taken += long;
      else note("дорога закрыта", mesh.name, x, y);
    }
    if (!dry && !(z < (solids.sea ?? -Infinity) - 0.3)) note("дорога в воде", mesh.name, x, y);
    if (/line/i.test(mesh.name) || found.some((surface) => /wood/i.test(surface))) continue;
    const wants = found.flatMap((surface) =>
      /dirt|gravel|sand|mud|snow|grass/i.test(surface)
        ? [true]
        : /asphalt|concrete|brick/i.test(surface)
          ? [false]
          : [],
    );
    if (wants.length && !wants.some((dirt) => typed.has(dirt)))
      note("не то покрытие", `${mesh.name} ${found.join(" ")}`, x, y);
  }
}
const totals = new Map<string, { n: number; spots: string[] }>();
for (const [key, { n, x, y, name }] of [...problems].sort((a, b) => b[1].n - a[1].n)) {
  const what = key.split("|")[0];
  const sum = totals.get(what) ?? { n: 0, spots: [] };
  sum.n++;
  if (sum.spots.length < 14) sum.spots.push(`${Math.round(x)},${Math.round(y)}×${n} ${name}`);
  totals.set(what, sum);
}
console.log(
  `${id}: маршрутов ${routes}, ${Math.round(walked / 1000)} км; дорог ${(road / 1000).toFixed(1)} км, занято предметами ${taken.toFixed(0)} м, под мостами ${below.toFixed(0)} м, в земле ${buried.toFixed(0)} м, проездов ${driven} (перекрыто в игре ${barred}, отрезано водой или скалами ${cut}); мест с ошибкой ${problems.size}`,
);
for (const [what, { n, spots }] of totals)
  console.log(`  ${what}: ${n}\n    ${spots.join("\n    ")}`);
