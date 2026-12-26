import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { guns } from "./guns.ts";
import { layer } from "./layer.ts";
import { Raw } from "./raw.ts";
import { Teams } from "./teams.ts";

const MODES = /_(AAS|RAAS|Invasion|TC|Destruction)_v\d+(_CL)?$/;
const RENAMED: [RegExp, string][] = [[/^Oskil_/, "OskilRiver_"]];

const [file, folder = "node_modules/.cache/game/"] = process.argv.slice(2);
if (!file) {
  console.log("usage: npm run game -- <raw.gz> [folder]");
  process.exit(1);
}
const out = new URL(pathToFileURL(folder.replace(/[\\/]*$/, "/")).href);
mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) if (f.endsWith(".json")) rmSync(new URL(f, out));

const raw = await Raw.read(file);
const teams = new Teams(raw);
const named = (re: RegExp) =>
  new Map(
    raw.paths
      .filter((p) => re.test(p) && MODES.test(p))
      .map((p) => [
        RENAMED.reduce((id, [from, to]) => id.replace(from, to), p.split("/").pop()!),
        p,
      ]),
  );
const maps = named(/\/(Gameplay_Layers|Maps\/Layers)\/[^/]+$/);
const infos = named(/\/(Gameplay_Layer_Data|GameplayLayerData)\/[^/]+$/);
const problems: string[] = [];
for (const [id, path] of maps) {
  const info = infos.get(id);
  if (!info) {
    problems.push(`${id}: нет описания слоя`);
    continue;
  }
  const { problems: odd, ...place } = layer(raw, path);
  problems.push(...odd.map((p) => `${id}: ${p}`));
  writeFileSync(
    new URL(`${id}.json`, out),
    JSON.stringify({ Name: id, ...teams.layer(info), ...place }),
  );
}
problems.push(...teams.problems);

const arms = JSON.parse(
  readFileSync(new URL("../../src/data/weapons.json", import.meta.url), "utf8"),
) as Record<string, { src: string }>;
const names = [...new Set(Object.values(arms).map((a) => a.src))];
const list = guns(raw, names);
for (const n of names) if (!list.some((g) => g.gunName === n)) problems.push(`нет орудия ${n}`);
writeFileSync(new URL("_guns.json", out), JSON.stringify(list));
writeFileSync(
  new URL("_layers.json", out),
  JSON.stringify([...maps.values()].map((p) => p.split("/").pop()).sort()),
);
writeFileSync(new URL("_problems.json", out), JSON.stringify(problems));
console.log(`слоёв: ${maps.size}, вопросов: ${problems.length}`);
for (const p of problems) console.log(`  ${p}`);
