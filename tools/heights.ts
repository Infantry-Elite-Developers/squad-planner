import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import sharp from "sharp";

const API = "https://squadcalc.app/api/img/maps/";
const PAUSE = 1500;
const STEP = 2;

const MAPS: Record<string, [string, number]> = {
  albasrah: ["albasrah", 0.087813952],
  anvil: ["anvil", 0.226426712],
  black_coast: ["blackcoast", 0.358381824],
  chora: ["chora", 0.982942589],
  fallujah: ["fallujah", 0.14797459],
  fools_road: ["foolsroad", 0.20168671],
  goosebay: ["goosebay", 0.274412178],
  gorodok: ["gorodok", 0.173697718],
  harju: ["harju", 0.229927482],
  jensens_range: ["jensen", 0.185722727],
  kamdesh: ["kamdesh", 0.387570609],
  kohat: ["kohat", 0.750167993],
  kokan: ["kokan", 0.174065564],
  lashkar: ["lashkar", 0.321048558],
  logar_valley: ["logar", 0.248098348],
  manicouagan: ["manicouagan", 0.403959641],
  mestia: ["mestia", 0.493831859],
  mutaha: ["mutaha", 0.112586966],
  narva: ["narva", 0.205154741],
  oskil_river: ["oskilriver", 0.174550165],
  pacificprovinggrounds: ["pacific", 0.317704444],
  sanxian: ["sanxian", 0.233953671],
  skorpo: ["skorpo", 2.086916336],
  sumari: ["sumari", 0.267739565],
  tallil_outskirts: ["tallil", 0.152035884],
  yehorivka: ["yehorivka", 0.485970247],
};

const root = new URL("../", import.meta.url);
const out = new URL("public/heights/", root);
const cache = new URL("node_modules/.cache/heights/", root);
mkdirSync(out, { recursive: true });
mkdirSync(cache, { recursive: true });
const only = process.argv.slice(2);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

let requests = 0;
async function png(dir: string) {
  const file = new URL(`${dir}.png`, cache);
  if (!existsSync(file)) {
    if (requests++) await wait(PAUSE);
    const res = await fetch(`${API}${dir}/heightmap.png`, {
      headers: { "user-agent": "squad-planner heights tool" },
    });
    if (!res.ok) return null;
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return readFileSync(file);
}

for (const [id, [dir, scale]] of Object.entries(MAPS)) {
  if (only.length && !only.includes(id)) continue;
  const src = await png(dir);
  if (!src) {
    console.log(`${id}: no heightmap`);
    continue;
  }
  const { data, info } = await sharp(src).raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info;
  const at = (x: number, y: number) => {
    const i = (y * STEP * W + x * STEP) * C;
    return 255 + data[i] - data[i + 2];
  };
  const w = Math.ceil(W / STEP);
  const h = Math.ceil(H / STEP);
  const head = Buffer.alloc(16);
  head.writeUInt16LE(w, 0);
  head.writeUInt16LE(h, 2);
  head.writeFloatLE(W / STEP, 4);
  head.writeFloatLE(H / STEP, 8);
  head.writeFloatLE(scale, 12);
  const body = Buffer.alloc(w * h * 2);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = (at(x, y) - (y ? at(x, y - 1) : 0)) & 0xffff;
      body[y * w + x] = d & 0xff;
      body[w * h + y * w + x] = d >> 8;
    }
  const file = gzipSync(Buffer.concat([head, body]), { level: 9 });
  writeFileSync(new URL(`${id}.bin`, out), file);
  console.log(`${id}: ${W}x${H} -> ${w}x${h}, ${(file.length / 1e6).toFixed(2)} MB`);
}
console.log(`requests: ${requests}`);
