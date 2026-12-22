import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const API = "https://squadcalc.app/api/get/layer?name=";
const PAUSE = 1500;
const TRIES = 3;

const root = new URL("../", import.meta.url);
const cache = new URL("node_modules/.cache/zones/", root);
const args = process.argv.slice(2);
const fresh = args.includes("--fresh");
const at = args.indexOf("--report");
const report = at >= 0 ? args[at + 1] : "";

type Json = Record<string, unknown>;
const read = (f: string) => JSON.parse(readFileSync(new URL(f, root), "utf8"));
const snap = () => ({
  factions: read("src/data/layer_factions.json") as Record<string, Json>,
  units: read("src/data/units.json") as Json[],
});
const layers = Object.values(
  read("src/data/layers.json") as Record<string, { layers: { id: string }[] }>,
).flatMap((m) => m.layers.map((l) => l.id));

const run = (script: string, ...rest: string[]) =>
  execFileSync(process.execPath, [fileURLToPath(new URL(`tools/${script}`, root)), ...rest], {
    stdio: ["ignore", "pipe", "inherit"],
  }).toString();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const before = snap();
if (fresh) rmSync(cache, { recursive: true, force: true });
mkdirSync(cache, { recursive: true });

const gone: string[] = [];
let calls = 0;
for (const id of layers) {
  const f = new URL(`${id}.json`, cache);
  if (existsSync(f)) continue;
  for (let n = 1; ; n++) {
    if (calls++) await wait(PAUSE);
    const res = await fetch(API + encodeURIComponent(id), {
      headers: { "user-agent": "squad-planner data tool" },
    }).catch(() => null);
    if (res?.status === 404) {
      if (id !== "Anvil_TC_v1") gone.push(id);
      break;
    }
    const text = res?.ok ? await res.text() : "";
    try {
      JSON.parse(text);
      writeFileSync(f, text);
      break;
    } catch {
      if (n === TRIES) throw new Error(`${id}: ${res ? `HTTP ${res.status}` : "no answer"}`);
    }
  }
}

run("units.ts");
if (!gone.length) run("factions.ts");
const game = run("weapons.ts").trim();
execFileSync(
  process.execPath,
  [
    fileURLToPath(new URL("node_modules/prettier/bin/prettier.cjs", root)),
    "--write",
    "--log-level",
    "warn",
    "src/data/{layer_factions,units,sizes,weapons}.json",
  ],
  { cwd: fileURLToPath(root), stdio: "inherit" },
);
const after = snap();

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const byId = (list: Json[]) => new Map(list.map((x) => [x.id as string, x]));
function compare(a: Map<string, unknown>, b: Map<string, unknown>) {
  const added = [...b.keys()].filter((k) => !a.has(k));
  const lost = [...a.keys()].filter((k) => !b.has(k));
  const changed = [...b.keys()].filter((k) => a.has(k) && !same(a.get(k), b.get(k)));
  return { added, lost, changed };
}

const lines: string[] = [];
const list = (title: string, ids: string[]) => {
  if (ids.length) lines.push(`- ${title}: ${ids.sort().join(", ")}`);
};
if (game) lines.push(game, "");
if (gone.length) {
  lines.push("**Наши слои, которых больше нет в данных игры**", "");
  list("убрали или переименовали", gone);
  lines.push(
    "",
    "Фракции на слоях не обновлял, пока эти слои не убраны из `src/data/layers.json`.",
    "",
  );
}
const sections: [string, ReturnType<typeof compare>][] = [
  ["Деки", compare(byId(before.units), byId(after.units))],
  [
    "Фракции на слоях",
    compare(new Map(Object.entries(before.factions)), new Map(Object.entries(after.factions))),
  ],
];
for (const [title, c] of sections) {
  if (!c.added.length && !c.lost.length && !c.changed.length) continue;
  lines.push(`**${title}**`, "");
  list("изменились", c.changed);
  list("новые", c.added);
  list("пропали", c.lost);
  lines.push("");
}

const text = lines.join("\n").trim();
console.log(text || "Ничего не поменялось");
if (report) {
  const head = "Еженедельная проверка данных игры нашла изменения.";
  const tail = [
    "Проверь глазами миномётный режим и пару дек из списка, потом вливай. Сайт обновится сам после слияния.",
    "Новый слой добавляется руками: `npm run layers -- <карта> <слой>`, затем `npm run zones`.",
  ].join("\n\n");
  writeFileSync(report, [head, "", text, "", tail].join("\n") + "\n");
}
