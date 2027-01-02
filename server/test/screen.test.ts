import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { layerNames } from "../../src/screen/names.ts";
import { cellOf, findPanel, readLayer } from "../../src/screen/panel.ts";
import type { Frame } from "../../src/screen/types.ts";
import glyphs from "../screen/glyphs.json" with { type: "json" };
import icons from "../screen/icons.json" with { type: "json" };
import { loadShapes, type Shapes } from "../../src/screen/shapes.ts";
import { findOwn } from "../../src/screen/icon.ts";
import { readFrame } from "../../src/screen/read.ts";
import { follow, moved, START, stand, type Memory } from "../../src/screen/follow.ts";
import type { Reading } from "../../src/screen/read.ts";
import { gridRef, pointFromGrid } from "../../src/map/grid.ts";
import { mapsInfo } from "../../src/map/maps.ts";

loadShapes({ fonts: glyphs as unknown as Shapes["fonts"], icons });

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

const own = (f: Frame) => findOwn(f, findPanel(f)!.map);

const YELLOW = [255, 255, 0];
const TINTS = {
  team: [0, 187, 255],
  squad: [128, 221, 35],
  command: [255, 195, 0],
  "fireteam b": [195, 118, 219],
  "fireteam c": [91, 233, 216],
};
const OWN = 28;
const OTHER = OWN / 1.2;

type Put = { icon: keyof typeof icons; turn?: number; tint?: number[]; size?: number; dx?: number };

async function paint({ icon, turn = 0, tint = YELLOW, size = OWN }: Put) {
  const bits = Buffer.from(icons[icon], "base64");
  const rgba = Buffer.alloc(64 * 64 * 4);
  for (let i = 0; i < 64 * 64; i++)
    if ((bits[i >> 3] >> (7 - (i & 7))) & 1) rgba.set([...tint, 255], i * 4);
  const raw = { width: 64, height: 64, channels: 4 as const };
  const turned = await sharp(rgba, { raw }).rotate(turn, { background: "#0000" }).png().toBuffer();
  const side = Math.round(size * ((await sharp(turned).metadata()).width! / 64));
  return { input: await sharp(turned).resize(side, side).png().toBuffer(), side };
}

async function place(f: Frame, list: Put[]): Promise<Frame> {
  const field = await sharp({
    create: { width: 60, height: 50, channels: 4, background: "#8f7f66" },
  })
    .png()
    .toBuffer();
  const layers = await Promise.all(
    list.map(async (one) => {
      const { input, side } = await paint(one);
      return { input, left: 1317 + (one.dx ?? 0) - (side >> 1), top: 644 - (side >> 1) };
    }),
  );
  const data = await sharp(Buffer.from(f.data), {
    raw: { width: f.width, height: f.height, channels: 4 },
  })
    .composite([{ input: field, left: 1287, top: 619 }, ...layers])
    .raw()
    .toBuffer();
  return { ...f, data: new Uint8ClampedArray(data) };
}

const drive = (f: Frame, icon: keyof typeof icons, turn: number) => place(f, [{ icon, turn }]);

test("the player's own gun is found on both game maps", async () => {
  for (const [name, x, y] of [
    ["caps-gun", 1317, 644],
    ["m-gun", 1468, 577],
  ] as const) {
    const o = own(await load(name));
    assert.equal(o?.kind, "gun", name);
    assert.equal(o?.icon, "deployable_hellcannon", name);
    assert.ok(Math.hypot(o!.x - x, o!.y - y) < 4, `${name} ${o!.x} ${o!.y}`);
  }
});

test("a player on foot or in a car is not at a gun", async () => {
  for (const name of ["m-foot-far", "m-foot-g5", "m-foot-g4"])
    assert.notEqual(own(await load(name))?.kind, "gun", name);
  const f = await load("caps-gun");
  for (const icon of [
    "map_truck_logistics",
    "map_jeep_turret",
    "map_tank",
    "map_trackedifv",
  ] as const)
    for (const turn of [0, 90, 200])
      assert.equal(own(await drive(f, icon, turn))?.kind, "other", `${icon} ${turn}`);
  for (const turn of [0, 75, 200])
    assert.equal(
      own(await drive(f, "deployable_mortars", turn))?.icon,
      "deployable_mortars",
      `mortar ${turn}`,
    );
});

test("the player's own gun is found in any colour the game gives it", async () => {
  const f = await load("caps-gun");
  for (const [name, tint] of Object.entries(TINTS))
    for (const icon of ["deployable_mortars", "deployable_hellcannon"] as const)
      for (const turn of [0, 75, 200]) {
        const o = own(await place(f, [{ icon, turn, tint }]));
        assert.equal(o?.icon, icon, `${name} ${icon} ${turn}`);
        assert.ok(Math.hypot(o!.x - 1317, o!.y - 644) < 2, `${name} ${o!.x} ${o!.y}`);
      }
});

test("a teammate's gun is smaller and never taken for the player's own", async () => {
  const f = await load("caps-gun");
  for (const [name, tint] of Object.entries(TINTS))
    for (const icon of ["deployable_mortars", "deployable_hellcannon"] as const)
      for (const turn of [0, 75, 200])
        assert.notEqual(
          own(await place(f, [{ icon, turn, tint, size: OTHER }]))?.kind,
          "gun",
          `${name} ${icon} ${turn}`,
        );
});

test("a teammate's truck is not a gun", async () => {
  const f = await load("caps-gun");
  for (const size of [OWN, OTHER])
    for (const turn of [0, 156, 207, 258])
      assert.notEqual(
        own(await place(f, [{ icon: "map_truck_logistics", turn, tint: TINTS.team, size }]))?.kind,
        "gun",
        `${size} ${turn}`,
      );
});

test("of two blue guns side by side the larger one is the player's", async () => {
  const f = await load("caps-gun");
  const gun = { icon: "deployable_mortars", tint: TINTS.team } as const;
  for (const dx of [-45, 45]) {
    const o = own(await place(f, [gun, { ...gun, dx, size: OTHER }]));
    assert.equal(o?.kind, "gun", `${dx}`);
    assert.ok(Math.abs(o!.x - 1317) < 2, `${dx} ${o!.x}`);
  }
});

test("a blue gun lands on its real place", async () => {
  const f = await place(await load("caps-gun"), [
    { icon: "deployable_mortars", tint: TINTS.team, turn: 75 },
  ]);
  const r = readFrame(f);
  assert.equal(r?.at?.rough, false);
  assert.ok(Math.hypot(r!.at!.x - 1917, r!.at!.y - 1146) < 3);
});

for (const scale of [1, 4 / 3, 2])
  test(`the gun lands on its real place at ${1080 * scale}p`, async () => {
    for (const name of ["caps-gun", "m-gun"]) {
      const r = readFrame(await load(name, scale));
      assert.equal(r?.at?.rough, false, name);
      const miss = Math.hypot(r!.at!.x - 1917, r!.at!.y - 1146);
      assert.ok(miss < 3, `${name} ${r!.at!.x} ${r!.at!.y}`);
    }
  });

test("without grid lines the gun goes to the middle of its cell", async () => {
  const f = await load("caps-gun");
  for (let y = 127; y < 1000; y++)
    for (let x = 635; x < 1845; x++) {
      if (Math.abs(x - 1317) < 30 && Math.abs(y - 644) < 25) continue;
      f.data.set([143, 127, 102], (y * f.width + x) * 4);
    }
  assert.deepEqual(readFrame(f)?.at, { ...pointFromGrid("G4-2-4")!, rough: true });
});

test("on foot there is no place to put a gun", async () => {
  for (const name of ["m-foot-far", "m-foot-g5", "m-foot-g4"])
    assert.equal(readFrame(await load(name))?.at, null, name);
});

const seen = (x: number, y: number, rough = false, layer = "Mutaha_AAS_v1"): Reading => ({
  cell: "G4-2-4",
  layer: { map: layer.startsWith("Mutaha") ? "mutaha" : "narva", layer },
  own: "gun",
  icon: "deployable_mortars",
  at: { x, y, rough },
});

function play(list: (Reading | null)[], open = "mutaha") {
  let memory: Memory = START;
  return list.map((r) => {
    const step = follow(memory, r, open);
    memory = step.memory;
    return step.act.do === "put" ? [step.act.at.x, step.act.at.y, step.act.rough] : step.act.do;
  });
}

test("the gun waits until the layer is known, then remembers it", () => {
  const blind = { ...seen(1917, 1146), layer: null };
  assert.deepEqual(play([blind, null, seen(1917, 1146)]), ["none", "none", [1917, 1146, false]]);
  assert.deepEqual(play([{ ...seen(0, 0), at: null, own: "other" }, blind]), [
    "none",
    [1917, 1146, false],
  ]);
});

test("a gun from another map is not placed", () => {
  const step = follow(START, seen(1917, 1146), "narva");
  assert.deepEqual(step.act, { do: "open", map: "mutaha", layer: "Mutaha_AAS_v1" });
  assert.deepEqual(follow(step.memory, seen(1917, 1146), "mutaha").act.do, "put");
});

test("the same gun is not put again, so a hand move stays", () => {
  assert.deepEqual(play([seen(1917, 1146), seen(1918, 1148), seen(1917, 1146)]), [
    [1917, 1146, false],
    "none",
    "none",
  ]);
  assert.deepEqual(play([seen(1917, 1146), seen(1921, 1191)])[1], [1921, 1191, false]);
});

test("a rough place never replaces an exact one in the same cell", () => {
  assert.deepEqual(play([seen(1917, 1146, true), seen(1905, 1150)])[1], [1905, 1150, false]);
  assert.deepEqual(play([seen(1905, 1150), seen(1917, 1150, true)])[1], "none");
  assert.deepEqual(play([seen(1917, 1150, true), seen(1917, 1150)])[1], [1917, 1150, false]);
  assert.deepEqual(play([seen(1905, 1150), { ...seen(1983, 1150, true), cell: "G4-2-6" }])[1], [
    1983,
    1150,
    true,
  ]);
});

test("a new map forgets the old gun", () => {
  const r = play([seen(1917, 1146), seen(1917, 1146, false, "Mutaha_RAAS_v1")]);
  assert.deepEqual(r[1], [1917, 1146, false]);
});

test("a layer read only as a map does not forget the gun", () => {
  const vague = { ...seen(1917, 1146), layer: { map: "mutaha", layer: null } };
  assert.deepEqual(play([seen(1917, 1146), vague, seen(1917, 1146)]), [
    [1917, 1146, false],
    "none",
    "none",
  ]);
  assert.deepEqual(play([vague, seen(1917, 1146)]), [[1917, 1146, false], "none"]);
});

test("an exact place just over the cell edge survives a rough reading of that cell", () => {
  assert.deepEqual(play([seen(1933.9, 1150), seen(1916.7, 1150, true)])[1], "none");
});

test("a gun gone from the plan is put again", () => {
  const { memory } = follow(START, seen(1917, 1146), "mutaha");
  assert.equal(follow(memory, seen(1917, 1146), "mutaha", false).act.do, "put");
});

type Gun = Parameters<typeof stand>[0][number];
const gunAt = (id: string, x: number, y: number, more: Partial<Gun> = {}): Gun => ({
  id,
  x,
  y,
  w: "mortar",
  ...more,
});
const ctx = { claimed: "", followed: null, crews: {}, me: "1", kind: "mortar" };
const tube = "deployable_mortars";
const spot = (x: number, y: number, rough = false, icon = tube) => ({
  at: { x, y },
  rough,
  icon,
  cell: gridRef(x, y),
});

test("sitting at the second mortar picks it and leaves the first alone", () => {
  const guns = [gunAt("a", 1917, 1146, { at: [1917, 1146] }), gunAt("b", 1921, 1191)];
  assert.deepEqual(stand(guns, spot(1921.5, 1190.6), { ...ctx, claimed: "a", followed: "a" }), {
    id: "b",
    set: { x: 1921.5, y: 1190.6, w: "mortar", at: [1921.5, 1190.6] },
  });
  const known = [guns[0], gunAt("b", 1921, 1191, { at: [1921, 1191] })];
  assert.deepEqual(stand(known, spot(1921.5, 1190.6), { ...ctx, claimed: "a" }), { id: "b" });
});

test("mortars standing side by side stay two guns", () => {
  const guns = [gunAt("a", 1917, 1146, { at: [1917, 1146] })];
  assert.deepEqual(stand(guns, spot(1923, 1146), { ...ctx, claimed: "a", followed: "a" }), {
    id: null,
    set: { x: 1923, y: 1146, w: "mortar", at: [1923, 1146] },
  });
});

test("a gun put by hand nearby is moved to its real place, a far one is not", () => {
  const near = stand([gunAt("a", 1935, 1150)], spot(1917, 1146), ctx);
  assert.equal(near.id, "a");
  assert.equal(near.set?.x, 1917);
  assert.equal(stand([gunAt("a", 1990, 1150)], spot(1917, 1146), ctx).id, null);
});

test("a gun moved by hand after the game showed it is picked again without a jump", () => {
  const guns = [gunAt("a", 1930, 1146, { at: [1917, 1146] })];
  assert.deepEqual(stand(guns, spot(1917.4, 1146.3), ctx), { id: "a" });
});

test("a gun dragged far from where the game shows it goes back to the real place", () => {
  const guns = [gunAt("a", 2417, 1146, { at: [1917, 1146] })];
  assert.deepEqual(stand(guns, spot(1917, 1146), ctx), {
    id: "a",
    set: { x: 1917, y: 1146, w: "mortar", at: [1917, 1146] },
  });
  const crews = { a: [{ id: "7" }] };
  assert.equal(stand(guns, spot(1917, 1146), { ...ctx, crews }).id, null);
});

test("the sight says the gun was moved only after a move by hand", () => {
  assert.equal(moved(gunAt("a", 1917, 1146, { at: [1917, 1146] })), false);
  assert.equal(moved(gunAt("a", 1917, 1146)), false);
  assert.equal(moved(gunAt("a", 1930, 1146, { at: [1917, 1146] })), true);
});

test("a grenade launcher on a tripod stays the one of its faction", () => {
  const gmg = (guns: Gun[], more = {}) =>
    stand(guns, spot(1000, 1000, false, "deployable_GMG"), { ...ctx, ...more }).set?.w;
  assert.equal(gmg([gunAt("a", 1010, 1000, { w: "mk19" })]), "mk19");
  assert.equal(gmg([], { kind: "mk19" }), "mk19");
  assert.equal(gmg([], { faction: "USA" }), "mk19");
  assert.equal(gmg([], { faction: "CAF", kind: "ags17" }), "mk19");
  assert.equal(gmg([], { faction: "PLA" }), "qlz87");
  assert.equal(gmg([], { faction: "RGF" }), "ags17");
  assert.equal(gmg([]), "ags17");
});

test("a gun of a teammate is never moved", () => {
  const guns = [gunAt("a", 1935, 1150)];
  const crews = { a: [{ id: "7" }] };
  assert.equal(stand(guns, spot(1917, 1146), { ...ctx, crews }).id, null);
  assert.equal(stand(guns, spot(1917, 1146), { ...ctx, crews: { a: [{ id: "1" }] } }).id, "a");
});

test("the kind of the gun comes from the game", () => {
  const hell = "deployable_hellcannon";
  assert.equal(stand([], spot(1917, 1146, false, hell), ctx).set?.w, "hellcannon");
  const wrong = [gunAt("a", 1920, 1146)];
  const mine = { ...ctx, claimed: "a" };
  assert.deepEqual(stand(wrong, spot(1917, 1146, false, hell), mine).set?.w, "hellcannon");
  assert.equal(stand(wrong, spot(1917, 1146, false, hell), mine).id, "a");
  assert.equal(
    stand([], spot(0, 0, false, "deployable_GMG"), { ...ctx, kind: "qlz87" }).set?.w,
    "qlz87",
  );
  const custom = [gunAt("a", 1917, 1146, { w: "own" })];
  assert.equal(stand(custom, spot(1917, 1146, false, hell), mine).set?.w, "own");
});

test("a gun on wheels is moved, not copied", () => {
  const jeep = "map_jeep_artillery";
  const guns = [gunAt("a", 1000, 1000, { w: "tech-ub32", at: [1000, 1000] })];
  const r = stand(guns, spot(1917, 1146, false, jeep), { ...ctx, followed: "a", claimed: "a" });
  assert.equal(r.id, "a");
  assert.deepEqual(r.set, { x: 1917, y: 1146, w: "tech-ub32", at: [1917, 1146] });
});

test("a rough place picks a gun already in that cell and is corrected later", () => {
  const guns = [gunAt("a", 1905, 1150, { at: [1905, 1150] })];
  assert.deepEqual(stand(guns, spot(1916.6, 1150, true), ctx), { id: "a" });
  const fresh = stand([], spot(1916.6, 1150, true), ctx);
  assert.deepEqual(fresh, { id: null, set: { x: 1916.6, y: 1150, w: "mortar" } });
  assert.equal(stand([gunAt("b", 1916.6, 1150)], spot(1905, 1140), ctx).id, "b");
});
