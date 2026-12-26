import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { format } from "prettier";
import { read } from "./source.ts";

const root = new URL("../", import.meta.url);
const file = new URL("src/data/weapons.json", root);
const layersFile = new URL("src/data/layers.json", root);
const known = new URL("tools/game-layers.json", root);
const RETIRED = ["Belaya"];

type Nums = {
  src: string;
  v: number;
  moa: number;
  gs: number;
  life: number;
  dmg: number;
  low: number;
  r: [number, number];
  off: number;
  fall: number;
  dec: number;
  decT: number;
};
type Raw = {
  gunName: string;
  muzzleVelocity: number;
  moa: number;
  projectileInfo?: {
    projGravScale: number;
    initialLifespan: number;
    acceleration: number;
    accelerationTimeout: number;
    explosiveBaseDmg: number;
    explosiveMinDmg: number;
    explosiveDmgInnerRad: number;
    explosiveDmgOuterRad: number;
    explodeDistBefore: number;
    explosiveDmgFalloff: number;
  };
};

const LABEL: Record<keyof Omit<Nums, "src">, string> = {
  v: "скорость снаряда",
  moa: "разброс",
  gs: "гравитация",
  life: "время жизни снаряда",
  dmg: "урон",
  low: "наименьший урон",
  r: "радиусы урона",
  off: "взрыв до цели",
  fall: "спад урона",
  dec: "торможение",
  decT: "время торможения",
};

const round = (x: number) => Math.round(x * 1000) / 1000;

function nums(src: string, g: Raw): Nums {
  const p = g.projectileInfo!;
  const acc = p.acceleration / 100;
  const r = [p.explosiveDmgOuterRad, p.explosiveDmgInnerRad]
    .map((x) => round(x / 100))
    .sort((a, b) => a - b) as [number, number];
  return {
    src,
    v: round(g.muzzleVelocity / 100),
    moa: round(g.moa),
    gs: round(p.projGravScale),
    life: round(p.initialLifespan),
    dmg: round(p.explosiveBaseDmg),
    low: round(p.explosiveMinDmg),
    r,
    off: round(p.explodeDistBefore / 100),
    fall: round(p.explosiveDmgFalloff),
    dec: acc < 0 ? round(-acc) : 0,
    decT: acc < 0 ? round(p.accelerationTimeout) : 0,
  };
}

const found = new Map(read<Raw[]>("_guns").map((g) => [g.gunName, g]));
const ids = read<string[]>("_layers");

const game = ids
  .filter((id) => !id.endsWith("_WP") && !RETIRED.some((m) => id.startsWith(`${m}_`)))
  .sort();
if (game.length < 100) throw new Error(`only ${game.length} layers in the data, format changed?`);

const old = JSON.parse(readFileSync(file, "utf8")) as Record<string, Nums>;
const next: Record<string, Nums> = {};
const shifts: string[] = [];
for (const [id, cur] of Object.entries(old)) {
  const g = found.get(cur.src);
  if (!g?.projectileInfo) {
    next[id] = cur;
    shifts.push(`- ${id}: нет в данных игры (${cur.src}), оставил старые цифры`);
    continue;
  }
  next[id] = nums(cur.src, g);
  for (const k of Object.keys(LABEL) as (keyof typeof LABEL)[]) {
    const a = JSON.stringify(cur[k]);
    const b = JSON.stringify(next[id][k]);
    if (a !== b) shifts.push(`- ${id}: ${LABEL[k]} ${a} → ${b}`);
  }
}

const style = { parser: "json", printWidth: 100 };
writeFileSync(file, await format(JSON.stringify(next, null, 2), style));

const seen: string[] = existsSync(known) ? JSON.parse(readFileSync(known, "utf8")) : [];
writeFileSync(known, await format(JSON.stringify(game), style));
const ours = Object.values(
  JSON.parse(readFileSync(layersFile, "utf8")) as Record<string, { layers: { id: string }[] }>,
).flatMap((m) => m.layers.map((l) => l.id));
const have = (id: string) => {
  const cut = id.indexOf("_");
  return ours.some((o) => o.startsWith(id.slice(0, cut)) && o.endsWith(id.slice(cut)));
};
const fresh = seen.length ? game.filter((id) => !seen.includes(id)) : [];
const lost = seen.filter((id) => !game.includes(id));
const missing = game.filter((id) => !have(id));

const out: string[] = [];
if (shifts.length) out.push("**Орудия**", "", ...shifts, "");
if (fresh.length || lost.length || missing.length) {
  out.push("**Слои в игре**", "");
  if (fresh.length) out.push(`- появились: ${fresh.join(", ")}`);
  if (lost.length) out.push(`- пропали: ${lost.join(", ")}`);
  if (missing.length) out.push(`- нет у нас: ${missing.join(", ")}`);
}
console.log(out.join("\n").trim());
