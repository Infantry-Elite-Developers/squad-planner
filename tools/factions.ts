import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { format, resolveConfig } from "prettier";

type Unit = {
  factionID: string;
  defaultUnit: string;
  types: { unitType: string; unit: string }[];
};
type Team = { defaultFaction: string; defaultFactionUnit: string };
type Layer = {
  gamemode: string;
  teamConfigs: {
    team1: Team;
    team2: Team;
    factions: { team1Units: Unit[]; team2Units: Unit[] };
  };
};

const root = new URL("../", import.meta.url);
const cache = new URL("node_modules/.cache/zones/", root);
const file = new URL("src/data/layer_factions.json", root);
const maps = JSON.parse(readFileSync(new URL("src/data/layers.json", root), "utf8")) as Record<
  string,
  { layers: { id: string }[] }
>;

const team = (cfg: Team, list: Unit[]) => {
  const factions: Record<string, object> = {};
  for (const f of [...list].sort((a, b) => a.factionID.localeCompare(b.factionID)))
    factions[f.factionID] = {
      defaultUnit: f.defaultUnit,
      units: [f.defaultUnit, ...f.types.map((t) => t.unit)],
      unitTypes: Object.fromEntries(f.types.map((t) => [t.unit, t.unitType])),
    };
  return {
    defaultFaction: cfg.defaultFaction,
    defaultUnit: cfg.defaultFactionUnit,
    allowedFactions: Object.keys(factions),
    factions,
  };
};

const out: Record<string, object> = {};
const missing: string[] = [];
for (const [map, data] of Object.entries(maps))
  for (const { id } of data.layers) {
    const f = new URL(`${id}.json`, cache);
    if (!existsSync(f)) {
      if (id === "Anvil_TC_v1") {
        out[id] = JSON.parse(readFileSync(file, "utf8"))[id];
        continue;
      }
      missing.push(id);
      continue;
    }
    const L = JSON.parse(readFileSync(f, "utf8")) as Layer;
    const t = L.teamConfigs;
    if (!t.factions.team1Units.length || !t.factions.team2Units.length) {
      missing.push(id);
      continue;
    }
    out[id] = {
      id,
      map,
      gamemode: L.gamemode,
      team1: team(t.team1, t.factions.team1Units),
      team2: team(t.team2, t.factions.team2Units),
    };
  }
if (missing.length) {
  console.error(`no faction data for ${missing.join(", ")}; run npm run zones first`);
  process.exit(1);
}
const style = await resolveConfig(file);
writeFileSync(file, await format(JSON.stringify(out, null, 2), { ...style, parser: "json" }));
console.log(`layers: ${Object.keys(out).length}`);
