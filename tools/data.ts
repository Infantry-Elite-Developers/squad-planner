import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { changes, mapOf, newcomers, type Deck, type Folder, type Layer } from "./game/changes.ts";

const root = new URL("../", import.meta.url);
const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : "";
};
const [before, after, patch, build, report] = ["before", "after", "patch", "build", "report"].map(
  flag,
);
if (!before || !after || !patch || !build) {
  console.log(
    "usage: npm run data -- --before <folder> --after <folder> --patch 10.7.1 --build 27578323 [--report file]",
  );
  process.exit(1);
}

const at = (folder: string) => pathToFileURL(resolve(folder) + "/");
const open = (folder: string): Folder =>
  new Map(
    readdirSync(at(folder))
      .filter((f) => /^[^_].*\.json$/.test(f))
      .map((f) => {
        const l = JSON.parse(readFileSync(new URL(f, at(folder)), "utf8")) as Layer;
        return [l.Name, l];
      }),
  );
const json = <T>(url: URL) => JSON.parse(readFileSync(url, "utf8")) as T;
const node = (script: string, ...rest: string[]) =>
  execFileSync(process.execPath, [fileURLToPath(new URL(script, root)), ...rest], {
    cwd: fileURLToPath(root),
    env: { ...process.env, GAME_DATA: resolve(after) },
    stdio: ["ignore", "pipe", "inherit"],
  })
    .toString()
    .trim();
const say = (text: string) => {
  console.log(text);
  if (report) writeFileSync(report, text + "\n");
};

const c = changes(open(before), open(after));
const maps = json<Record<string, { layers: { id: string }[] }>>(
  new URL("src/data/layers.json", root),
);
const stop = [
  ...json<string[]>(new URL("_problems.json", at(after))),
  ...(c.gone.length ? [`пропали слои: ${c.gone.join(", ")}`] : []),
  ...c.added.filter((id) => !mapOf(id, maps)).map((id) => `слой на незнакомой карте: ${id}`),
];
if (stop.length) {
  say([`Патч ${patch}: данные сами не обновил, нужен человек.`, ...stop].join("\n- "));
  process.exit(3);
}

const byMap = new Map<string, string[]>();
for (const id of [...c.ground, ...c.added]) {
  const map = mapOf(id, maps)!;
  byMap.set(map, [...(byMap.get(map) ?? []), id]);
}
for (const [map, ids] of byMap) node("tools/layers.ts", map, ...ids);
if (byMap.size) node("tools/zones.ts", ...byMap.keys());
const decks = new URL("src/data/units.json", root);
const old = json<Deck[]>(decks);
node("tools/units.ts");
node("tools/factions.ts");
const guns = node("tools/weapons.ts");
const garage = newcomers(old, json<Deck[]>(decks));
writeFileSync(new URL("src/data/game.json", root), JSON.stringify({ patch, build }) + "\n");
node("node_modules/prettier/bin/prettier.cjs", "--write", "--log-level", "warn", "src/data");

const line = (title: string, ids: string[]) =>
  ids.length ? [`- ${title}: ${ids.join(", ")}`] : [];
const lines = [
  ...line("новые слои", c.added),
  ...line("точки, зоны или границы", c.ground),
  ...line("фракции на слоях", c.teams),
  ...line("новые деки", c.units.added),
  ...line("изменились деки", c.units.changed),
  ...line("убраны деки", c.units.gone),
  ...line("новая техника, проверить перевод названия", garage.names),
  ...line("новые значки техники, их нужно нарисовать", garage.icons),
  ...line("абилки командира, поправить руками в `src/cmd.ts`", c.abilities),
];
say(
  [
    `Данные на сайте обновлены до патча ${patch}.`,
    lines.length ? lines.join("\n") : guns ? "" : "В картах, деках и орудиях ничего не поменялось.",
    guns,
  ]
    .filter(Boolean)
    .join("\n\n"),
);
