import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { decode, encode, HEIGHTS } from "../src/heights.ts";
import { origin } from "./origin.ts";
import { load } from "./source.ts";

const STEP = 2;
const UNIT = 0.1;
const ROOF = 1.5;
const FILES: Record<string, [string, string]> = {
  albasrah: ["L_AlBasrah_WP", "AlBasrah_AAS_v1"],
  anvil: ["Anvil_GEO", "Anvil_AAS_v1"],
  black_coast: ["Black_Coast_Geo", "BlackCoast_RAAS_v1"],
  chora: ["Chora", "Chora_RAAS_v1"],
  fallujah: ["L_FallujahCity_WP", "Fallujah_RAAS_v1"],
  fools_road: ["Fools_Road_Landscape_and_Geo", "FoolsRoad_RAAS_v1"],
  goosebay: ["Goose_Bay", "GooseBay_RAAS_v1"],
  gorodok: ["L_Gorodok_WP", "Gorodok_RAAS_v1"],
  harju: ["Harju_Landscape", "Harju_RAAS_v1"],
  jensens_range: ["Jensens_Range_Geo", ""],
  kamdesh: ["Kamdesh_Highlands", "Kamdesh_RAAS_v1"],
  kohat: ["Kohat_landscape", "Kohat_RAAS_v1"],
  kokan: ["Kokan_Valley_Landscape", "Kokan_RAAS_v1"],
  lashkar: ["Lashkar_GEO", "Lashkar_RAAS_v1"],
  logar_valley: ["Logar_Valley_landscape", "Logar_RAAS_v1"],
  manicouagan: ["Manicouagan_geo", "Manicouagan_RAAS_v1"],
  mestia: ["Mestia_Geo", "Mestia_RAAS_v1"],
  mutaha: ["L_Mutaha_WP", "Mutaha_RAAS_v1"],
  narva: ["L_Narva_WP", "Narva_RAAS_v1"],
  oskil_river: ["L_070_Landscape_OskilRiver_01", "OskilRiver_RAAS_v1"],
  pacificprovinggrounds: ["PacificProvingGrounds_Geo", ""],
  sanxian: ["L_070_Landscape_Sanxian_01", "Sanxian_RAAS_v1"],
  skorpo: ["Skorpo_Baselayer", "Skorpo_RAAS_v1"],
  sumari: ["Sumari_master", "Sumari_RAAS_v1"],
  tallil_outskirts: ["Tallil_Outskirts", "Tallil_RAAS_v1"],
  yehorivka: ["L_Yehorivka_WP", "Yehorivka_RAAS_v1"],
};

const [ground, roofs, ...only] = process.argv.slice(2);
if (!ground || !roofs) {
  console.log("usage: npm run heights -- <terrain folder> <roofs folder> [map...]");
  process.exit(1);
}
const MAPS = [
  ...readFileSync(new URL("../src/map/maps.ts", import.meta.url), "utf8").matchAll(
    /id: "(\w+)",[^}]*?width: (\d+),\s*height: (\d+)/g,
  ),
].map(([, id, width, height]) => ({ id, width: Number(width), height: Number(height) }));
const dir = (s: string) => pathToFileURL(s.replace(/[\\/]*$/, "/"));
const out = new URL(`../public/heights/${HEIGHTS}/`, import.meta.url);
mkdirSync(out, { recursive: true });
const dumps = readdirSync(dir(ground));

type Grid = { w: number; h: number; z: Float32Array };

function terrain(buf: Buffer, x0: number, y0: number, w: number, h: number): Grid {
  const z = new Float32Array(w * h).fill(NaN);
  for (let i = 0; i < buf.length;) {
    const f = Array.from({ length: 10 }, (_, k) => buf.readFloatLE(i + k * 4));
    const [px, py, pz, sx, sy, sz, tx, ty, tz, yaw] = f;
    const scale = buf.readFloatLE(i + 44);
    const size = buf.readInt32LE(i + 48);
    const at = i + 52;
    i = at + size;
    const count = buf.readInt32LE(at + 30);
    const n = Math.round(Math.sqrt(count));
    const end = at + 34 + count * 2;
    const lo = buf.readDoubleLE(end + 12);
    const k = (buf.readDoubleLE(end + 20) - lo) / 65535;
    const lift = (v: number) => (pz + ((v * k + lo) / 128 + tz) * sz) / 100;
    const [cos, sin] = [Math.cos((yaw * Math.PI) / 180), Math.sin((yaw * Math.PI) / 180)];
    const side = (n - 1) * scale;
    const corners = [0, side].flatMap((a) =>
      [0, side].map((b) => {
        const [u, v] = [(tx + a) * sx, (ty + b) * sy];
        return [px + u * cos - v * sin - x0, py + u * sin + v * cos - y0];
      }),
    );
    const span = (j: 0 | 1, max: number) => {
      const c = corners.map((p) => p[j] / (STEP * 100));
      return [Math.max(0, Math.ceil(Math.min(...c))), Math.min(max, Math.floor(Math.max(...c)))];
    };
    const [ax, bx] = span(0, w - 1);
    const [ay, by] = span(1, h - 1);
    const read = (c: number, r: number) => buf.readUInt16LE(at + 34 + (r * n + c) * 2);
    for (let y = ay; y <= by; y++)
      for (let x = ax; x <= bx; x++) {
        const dx = x0 + x * STEP * 100 - px;
        const dy = y0 + y * STEP * 100 - py;
        const c = ((dx * cos + dy * sin) / sx - tx) / scale;
        const r = ((dy * cos - dx * sin) / sy - ty) / scale;
        if (c < 0 || r < 0 || c > n - 1 || r > n - 1) continue;
        const [i0, j0] = [Math.min(Math.floor(c), n - 2), Math.min(Math.floor(r), n - 2)];
        const [a, b] = [c - i0, r - j0];
        const v =
          (read(i0, j0) * (1 - a) + read(i0 + 1, j0) * a) * (1 - b) +
          (read(i0, j0 + 1) * (1 - a) + read(i0 + 1, j0 + 1) * a) * b;
        const p = y * w + x;
        const got = lift(v);
        if (!(z[p] >= got)) z[p] = got;
      }
  }
  return { w, h, z };
}

const BAND = 0.5;

function common(d: number[]) {
  const s = Float64Array.from(d).sort();
  let best = [0, 0];
  for (let i = 0, j = 0; j < s.length; j++) {
    while (s[j] - s[i] > BAND) i++;
    if (j - i > best[1] - best[0]) best = [i, j];
  }
  return s[(best[0] + best[1]) >> 1] ?? 0;
}

function roofed({ w, h, z }: Grid, old: (x: number, y: number) => number) {
  const spots: [number, number, number][] = [];
  const skip = Math.max(1, Math.round(Math.sqrt((w * h) / 20000)));
  for (let y = 0; y < h; y += skip)
    for (let x = 0; x < w; x += skip)
      if (!Number.isNaN(z[y * w + x])) spots.push([x * STEP, y * STEP, z[y * w + x]]);
  const fit = (dx: number, dy: number) => {
    const d = spots.map(([x, y, g]) => old(x + dx, y + dy) - g);
    const off = common(d);
    const err = d.reduce((sum, v) => sum + Math.min(Math.abs(v - off), 1), 0) / d.length;
    return { dx, dy, off, err };
  };
  let best = fit(0, 0);
  for (const step of [8, 4, 2, 1, 0.5])
    for (let moved = true; moved;) {
      moved = false;
      const { dx, dy } = best;
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const next = fit(dx + a * step, dy + b * step);
        if (next.err < best.err - 0.002) [best, moved] = [next, true];
      }
    }
  const full = new Float32Array(z);
  let [roof, edge] = [0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const was = old(x * STEP + best.dx, y * STEP + best.dy) - best.off;
      if (Number.isNaN(z[p])) {
        full[p] = was;
        edge++;
        continue;
      }
      let top = z[p];
      for (let j = Math.max(0, y - 2); j <= Math.min(h - 1, y + 2); j++)
        for (let i = Math.max(0, x - 2); i <= Math.min(w - 1, x + 2); i++)
          if (z[j * w + i] > top) top = z[j * w + i];
      if (was - top > ROOF) {
        full[p] = was;
        roof++;
      }
    }
  return { full, best, roof: roof / (w * h), edge: edge / (w * h) };
}

for (const { id, width, height } of MAPS) {
  if (only.length && !only.includes(id)) continue;
  const [name, layer] = FILES[id];
  const dump = dumps.find((f) => f === `${name}.gz` || f.endsWith(`~${name}.gz`));
  const file = new URL(`${id}.bin`, dir(roofs));
  const was = existsSync(file) ? decode(gunzipSync(readFileSync(file)), 1) : null;
  if (!dump || !was) {
    console.log(`${id}: нет ${dump ? "прежних высот" : name}`);
    continue;
  }
  const info = layer
    ? await load<{ mapTextureCorners: { location_x: number; location_y: number }[] }>(layer)
    : null;
  const { location_x: x0, location_y: y0 } = info
    ? origin(layer, info.mapTextureCorners)
    : { location_x: (-width * 100) / 2, location_y: (-height * 100) / 2 };
  const w = Math.ceil(width / STEP) + 1;
  const h = Math.ceil(height / STEP) + 1;
  const grid = terrain(gunzipSync(readFileSync(new URL(dump, dir(ground)))), x0, y0, w, h);
  const old = (x: number, y: number) => {
    const c = Math.min(Math.max((x / width) * was.fx, 0), was.w - 1);
    const r = Math.min(Math.max((y / height) * was.fy, 0), was.h - 1);
    return was.z[Math.round(r) * was.w + Math.round(c)] * was.k;
  };
  const { full, best, roof, edge } = roofed(grid, old);
  const low = full.reduce((a, b) => Math.min(a, b), Infinity);
  const packed = gzipSync(
    encode({
      w,
      h,
      fx: width / STEP,
      fy: height / STEP,
      k: UNIT,
      z: Uint16Array.from(full, (v) => Math.round((v - low) / UNIT)),
    }),
    { level: 9 },
  );
  writeFileSync(new URL(`${id}.bin`, out), packed);
  const pc = (v: number) => `${(v * 100).toFixed(1)}%`;
  console.log(
    `${id}: ${(packed.length / 1e6).toFixed(2)} МБ, сдвиг прежних ${best.dx}/${best.dy} м, ` +
      `расхождение ${best.err.toFixed(2)} м, крыши ${pc(roof)}, край ${pc(edge)}`,
  );
}
