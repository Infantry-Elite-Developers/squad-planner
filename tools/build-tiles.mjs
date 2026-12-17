import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { createServer } from "vite";

const TILE = 256;
const MIN_Z = -4;
const MAX_Z = 2;
const OFFSET = 4;
const POOL = 12;

globalThis.localStorage ??= {
  getItem: () => null,
  setItem() {},
  removeItem() {},
};
globalThis.window ??= globalThis;
globalThis.document ??= { documentElement: { lang: "ru" } };

const loadMaps = async () => {
  const srv = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const mod = await srv.ssrLoadModule("/src/map/maps.ts");
    return mod.MAPS;
  } finally {
    await srv.close();
  }
};

const runPool = async (tasks, limit) => {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, tasks.length) }, async () => {
      while (i < tasks.length) await tasks[i++]();
    }),
  );
};

const buildMap = async (m) => {
  const src = path.join("public", String(m.image).replace(/^\/+/, ""));
  try {
    await fs.access(src);
  } catch {
    console.warn(`skip ${m.id}: ${src}`);
    return null;
  }

  const meta = await sharp(src, { limitInputPixels: false }).metadata();
  if (!meta.width || !meta.height) return null;

  const maxZ = Math.max(
    MIN_Z,
    Math.min(MAX_Z, Math.floor(Math.log2(meta.width / m.width) + 0.65)),
  );
  const out = path.join("public", "tiles", m.id);
  await fs.rm(out, { recursive: true, force: true });

  let total = 0;
  for (let z = MIN_Z; z <= maxZ; z++) {
    const k = 2 ** z;
    const w = Math.max(1, Math.round(m.width * k));
    const h = Math.max(1, Math.round(m.height * k));
    const cols = Math.ceil(w / TILE);
    const rows = Math.ceil(h / TILE);

    const { data, info } = await sharp(src, { limitInputPixels: false })
      .resize(w, h, { fit: "fill", kernel: "lanczos3" })
      .ensureAlpha()
      .extend({
        top: 0,
        left: 0,
        right: cols * TILE - w,
        bottom: rows * TILE - h,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .raw()
      .toBuffer({ resolveWithObject: true });

    const zDir = path.join(out, String(z + OFFSET));
    const tasks = [];
    for (let x = 0; x < cols; x++) {
      const xDir = path.join(zDir, String(x));
      await fs.mkdir(xDir, { recursive: true });
      for (let y = 0; y < rows; y++) {
        const file = path.join(xDir, `${y}.webp`);
        tasks.push(() =>
          sharp(data, {
            raw: {
              width: info.width,
              height: info.height,
              channels: info.channels,
            },
          })
            .extract({
              left: x * TILE,
              top: y * TILE,
              width: TILE,
              height: TILE,
            })
            .webp({ quality: 92, smartSubsample: true, effort: 5 })
            .toFile(file),
        );
      }
    }
    await runPool(tasks, POOL);
    total += tasks.length;
  }

  console.log(`${m.id}: z=${MIN_Z}..${maxZ} (${total})`);
  return { minZ: MIN_Z, maxZ };
};

const maps = await loadMaps();
const only = process.argv.slice(2);
const file = path.join("src", "data", "tiles.json");
const old = JSON.parse(await fs.readFile(file, "utf8").catch(() => "{}"));
const manifest = only.length ? old : {};
for (const m of maps) {
  if (only.length && !only.includes(m.id)) continue;
  const info = await buildMap(m);
  if (info) manifest[m.id] = { ...info, v: (old[m.id]?.v ?? 1) + 1 };
}

await fs.writeFile(
  file,
  JSON.stringify(
    Object.fromEntries(
      maps.filter((m) => manifest[m.id]).map((m) => [m.id, manifest[m.id]]),
    ),
    null,
    2,
  ) + "\n",
);
