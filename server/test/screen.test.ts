import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { layerNames } from "../../src/screen/names.ts";
import { cellOf, findPanel, readLayer } from "../../src/screen/panel.ts";
import type { Frame } from "../../src/screen/types.ts";
import { mapsInfo } from "../../src/map/maps.ts";

const AT: Record<string, [number, number]> = {
  "caps-gun": [605, 40],
  "m-gun": [1020, 100],
  "m-foot-far": [1020, 100],
  "m-foot-g5": [1020, 100],
  "m-foot-g4": [1020, 100],
};

async function load(name: string, scale = 1): Promise<Frame> {
  const [left, top] = AT[name];
  const input = new URL(`./screen/${name}.webp`, import.meta.url);
  const full = await sharp({
    create: { width: 1920, height: 1080, channels: 4, background: "#20242a" },
  })
    .composite([{ input: await sharp(await readFile(input)).toBuffer(), left, top }])
    .png()
    .toBuffer();
  const width = Math.round(1920 * scale);
  const height = Math.round(1080 * scale);
  const data = await sharp(full).resize(width, height).ensureAlpha().raw().toBuffer();
  return { data: new Uint8ClampedArray(data), width, height };
}

const noise = (width: number, height: number): Frame => {
  const data = new Uint8ClampedArray(width * height * 4);
  let s = 7;
  for (let i = 0; i < data.length; i++) data[i] = (s = (s * 48271) % 2147483647) & 255;
  return { data, width, height };
};

const CELLS = {
  "caps-gun": "G4-2-4",
  "m-gun": "G4-2-4",
  "m-foot-far": "G4-1-2",
  "m-foot-g5": "G5-8-7",
  "m-foot-g4": "G4-2-1",
};

for (const scale of [1, 4 / 3, 2])
  test(`the player's cell and the layer are read from the game map at ${1080 * scale}p`, async () => {
    for (const [name, cell] of Object.entries(CELLS)) {
      const f = await load(name, scale);
      const p = findPanel(f);
      assert.equal(p?.cell, cell, name);
      assert.deepEqual(readLayer(f, p!), { map: "mutaha", layer: "Mutaha_AAS_v1" }, name);
    }
  });

test("a frame without the map gives nothing", () => {
  assert.equal(findPanel(noise(1920, 1080)), null);
  const black = { data: new Uint8ClampedArray(1920 * 1080 * 4), width: 1920, height: 1080 };
  assert.equal(findPanel(black), null);
});

test("only a full cell with three levels counts", () => {
  assert.equal(cellOf("N3:G4-2-4"), "G4-2-4");
  assert.equal(cellOf("PLAYERP05:A12-9-1"), "A12-9-1");
  for (const s of ["G4-2", ":G4-0-4", ":G4-2-44", "?4-2-4", ""]) assert.equal(cellOf(s), null, s);
});

test("the game's spelling of layer names is known", () => {
  const all = layerNames();
  const has = (name: string, map: string, layer: string | null) =>
    assert.ok(
      all.some((n) => n.name === name && n.map === map && n.layer === layer),
      name,
    );
  has("Mutaha AAS v1", "mutaha", "Mutaha_AAS_v1");
  has("Al Basrah AAS v3 CL", "albasrah", "AlBasrah_AAS_v3_CL");
  has("Sanxian RAAS v3 Community Layer", "sanxian", "Sanxian_RAAS_v3_CL");
  has("Logar RAAS v1", "logar_valley", "Logar_RAAS_v1");
  has("Tallil Outskirts AAS v1", "tallil_outskirts", "Tallil_AAS_v1");
  has("PacificProvingGrounds AAS v1", "pacificprovinggrounds", "PacificProvingGrounds_AAS_v1");
  has("Mutaha AAS v1 WP", "mutaha", "Mutaha_AAS_v1");
  has("Logar Seed v1", "logar_valley", null);
  for (const [map, info] of Object.entries(mapsInfo))
    for (const l of info.layers) assert.ok(all.some((n) => n.map === map && n.layer === l.id));
});
