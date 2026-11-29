import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

type SqVehicle = {
  type: string;
  icon: string;
  count: number;
  delay: number;
  respawnTime: number;
  ticketValue: number;
  passengerSeats: number;
  driverSeats: number;
  spawnerSize?: string;
};
type Veh = {
  n: number;
  name: string;
  delay?: number;
  icon: string;
  tickets: number;
  respawn: number;
  seats: number;
  boat?: true;
};
type SqUnit = {
  unitObjectName: string;
  factionID: string;
  displayName: string;
  type: string;
  characteristics?: string[];
  vehicles: SqVehicle[];
  commanderAssets?: { delay: number; displayName: string }[];
};
type SqFaction = { factionID: string; defaultUnit: string; types: { unit: string }[] };
type SqTeams = {
  team1: { defaultFactionUnit: string };
  team2: { defaultFactionUnit: string };
  factions: { team1Units: SqFaction[]; team2Units: SqFaction[] };
};
type Build = { n: number; name: string };
type Cmd = { name: string; delay: number };
type Deck = { vehicles: Veh[]; perks: string[]; fob: Build[]; cmd?: Cmd[] };
type Old = Deck & { faction: string; type: string; name: string; size?: string; def?: Deck };

const root = new URL("../", import.meta.url);
const cache = new URL("node_modules/.cache/zones/", root);
const file = new URL("src/data/units.json", root);

const TANK_SEATS = 3;
const HIDDEN = ["NoSpecial", "HeavyGrenadier", "Pathfinder", "M27s", "None", "NoEmplacements", "EnemyIntel"];
const PERKS: Record<string, string> = {
  "HAB+": "+1 extra HAB available per FOB",
  "ATGM+": "+1 extra ATGM Emplacement available per FOB",
  "LOGI+": "+1 extra Logistics Vehicle",
  "HAT+": "+2 extra HAT kit roles",
  "UB32Technicals+": "Extra UB32 Technicals",
  AccessGMG: "GMG Emplacements available",
  "Mortar-": "-1 Mortar available per FOB",
  "Mortar+": "2 Mortars available per FOB",
  BuddyRally: "SL can place a rally point by right clicking another Rally Point on the map",
  NoATGM: "No ATGM Emplacements available",
  AccessATGM: "ATGM Emplacements available",
  FastHeliRespawn: "Faster Helicopter Respawn",
  VehicleCommander: "Commander can use vehicles to enable commander abilities",
  NoMortar: "No Mortar Emplacements available",
  "BM-21Grad+": "+1 extra BM-21 Grad",
  WeaponCrateHAB: "Can place a weaker but smaller HAB that allows rearming",
  AccessAA: "Anti-Air Emplacements available",
  AccessFieldGun: "Field Gun Emplacements available",
  CAS: "Access to Close Air Support helicopters",
  TunnelHAB: "Can place a hidden tunnel HAB",
  VBIED: "Improvised Explosive Vehicles available",
  OnlyLTV: "Only Light Tactical Vehicles available",
  NoUB32: "No UB32 Technicals",
  "HellCannon+": "Extra Hell Cannon",
};
const ICON: Record<string, string> = {
  T_map_apc_open_turret: "map_apc",
  T_map_helicopter_scout: "T_map_helicopter_lightcas",
  T_map_jeep_antiair: "map_truck_antiair",
  T_map_mgs: "map_ifv",
  T_map_trackedrecon: "map_trackedifv",
  T_map_truck_artillery: "map_jeep_artillery",
  T_map_wheeledrecon: "map_ifv",
  map_jeep_turret: "map_jeep",
  map_trackedjeep: "map_trackedapc",
};

const API = "https://squadcalc.app/api/get/layer?name=";
const VERSION = process.env.SQC_VERSION ?? "46.2.0";
const maps = JSON.parse(readFileSync(new URL("src/data/layers.json", root), "utf8")) as Record<
  string,
  { layers: { id: string }[] }
>;
mkdirSync(cache, { recursive: true });
let requests = 0;
const ROLES: Record<string, { size: string; def?: string }> = {
  LO: { size: "", def: "LD" },
  MO: { size: "M", def: "MD" },
  S: { size: "S" },
};
const SIZE: Record<string, string> = { LD: "", MD: "M" };
for (const [r, v] of Object.entries(ROLES)) SIZE[r] = v.size;
const units = new Map<string, SqUnit>();
const clean = (key: string) => key.replace(/\W+$/, "");
const ourId = (key: string) => {
  const [faction, role, ...rest] = key.split("_");
  return [faction, rest.join("_"), SIZE[role] ?? ""].filter(Boolean).join("_");
};
const teams: Record<string, [string[], string, boolean, boolean][]> = {};
const isDef = (key: string) => /_(LD|MD)_/.test(key);
const seen = new Map<string, Set<string>>();
const sizes: Record<string, string> = {};
const add = (key: string, layer: string) => seen.set(key, (seen.get(key) ?? new Set()).add(layer));
for (const id of Object.values(maps).flatMap((m) => m.layers.map((l) => l.id))) {
  const f = new URL(`${id}.json`, cache);
  if (!existsSync(f)) {
    if (requests++) await new Promise((r) => setTimeout(r, 1500));
    const res = await fetch(API + encodeURIComponent(id), {
      headers: { "x-app-version": VERSION, "user-agent": "squad-planner units tool" },
    });
    if (!res.ok) continue;
    writeFileSync(f, await res.text());
  }
  const L = JSON.parse(readFileSync(f, "utf8"));
  const tc = L.teamConfigs as SqTeams | undefined;
  if (tc?.factions)
    teams[id] = (["team1", "team2"] as const).map((t) => {
      const keys = [
        ...new Set(
          tc.factions[`${t}Units`].flatMap((x) => [x.defaultUnit, ...x.types.map((y) => y.unit)]).map(clean),
        ),
      ];
      return [
        [...new Set(keys.map((k) => ourId(k) + (isDef(k) ? "!" : "")))].sort(),
        ourId(clean(tc[t].defaultFactionUnit)),
        keys.filter(isDef).length * 2 > keys.length,
        !!L[`${t}boats`],
      ];
    });
  for (const side of ["team1Units", "team2Units"])
    for (const u of (L.units?.[side] ?? []) as SqUnit[]) {
      const key = u.unitObjectName.replace(/\W+$/, "");
      const size = SIZE[key.split("_")[1]];
      units.set(key, u);
      add(key.replace("_LD_", "_LO_").replace("_MD_", "_MO_"), id);
      add(`|${size}`, id);
      if (size) sizes[id] = size;
    }
}

const where = (key: string, size: string) => {
  const on = seen.get(key)!;
  const all = [...seen.get(`|${size}`)!];
  const off = all.filter((l) => !on.has(l));
  if (!off.length) return {};
  return on.size <= off.length ? { only: [...on].sort() } : { not: off.sort() };
};

const old = JSON.parse(readFileSync(file, "utf8")) as Old[];
const fobOf = (faction: string, name: string, suffix: string) => {
  const mine = old.filter((o) => o.faction === faction && !o.size);
  return mine.find((o) => o.name === name) ?? mine.find((o) => o.type.replace(/\W/g, "") === suffix);
};

const cmdOf = (u: SqUnit) =>
  u.commanderAssets?.length ? u.commanderAssets.map((a) => ({ name: a.displayName, delay: a.delay })) : undefined;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const deck = (u: SqUnit, fob: Build[], top?: Cmd[]): Deck => ({
  vehicles: u.vehicles.map((v) => ({
    n: v.count,
    name: v.type,
    ...(v.delay > 0 ? { delay: v.delay } : {}),
    icon: ICON[v.icon] ?? v.icon,
    tickets: v.ticketValue,
    respawn: v.respawnTime,
    seats: v.icon === "map_tank" ? TANK_SEATS : v.passengerSeats + v.driverSeats,
    ...(v.spawnerSize === "Boat" ? { boat: true as const } : {}),
  })),
  perks: (u.characteristics ?? []).filter((c) => !HIDDEN.includes(c)).map((c) => PERKS[c] ?? c),
  fob,
  ...(top && cmdOf(u) && !same(cmdOf(u), top) ? { cmd: cmdOf(u) } : {}),
});

const out = [];
for (const [key, u] of [...units].sort(([a], [b]) => a.localeCompare(b))) {
  const [faction, role, ...rest] = key.split("_");
  const r = ROLES[role];
  if (!r) continue;
  const suffix = rest.join("_");
  const prev = fobOf(faction, u.displayName, suffix);
  const d = r.def && units.get(`${faction}_${r.def}_${suffix}`);
  out.push({
    id: [faction, suffix, r.size].filter(Boolean).join("_"),
    faction,
    type: u.type,
    name: u.displayName,
    ...(r.size ? { size: r.size } : {}),
    ...where(key, r.size),
    ...deck(u, prev?.fob ?? []),
    ...(d ? { def: deck(d, prev?.def?.fob ?? prev?.fob ?? [], cmdOf(u)) } : {}),
    ...(cmdOf(u) ? { cmd: cmdOf(u) } : {}),
  });
}

const ids = new Set(out.map((u) => u.id));
const sets: string[][] = [];
const setOf = new Map<string, number>();
const layerTeams: Record<string, (string | number)[][]> = {};
let missing = 0;
for (const [layer, both] of Object.entries(teams).sort(([a], [b]) => a.localeCompare(b)))
  layerTeams[layer] = both.map(([list, def, defense, boats]) => {
    missing += list.filter((x) => !ids.has(x.replace(/!$/, ""))).length;
    const k = list.join(",");
    if (!setOf.has(k)) {
      setOf.set(k, sets.length);
      sets.push(list);
    }
    return [setOf.get(k)!, def, Number(defense), Number(boats)];
  });
writeFileSync(
  new URL("src/data/teams.json", root),
  `{
  "sets": [
${sets.map((s) => `    ${JSON.stringify(s)}`).join(",\n")}
  ],
  "layers": {
${Object.entries(layerTeams)
  .map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
  .join(",\n")}
  }
}
`,
);

const flat = (s: string) =>
  s.replace(/\{\n\s+([^{}[\]]*?)\n\s+\}/g, (_, body: string) => `{${body.split(/,\n\s+/).join(", ")}}`);
writeFileSync(file, flat(JSON.stringify(out, null, 2)) + "\n");
writeFileSync(new URL("src/data/sizes.json", root), JSON.stringify(sizes, null, 2) + "\n");
const noFob = out.filter((u) => !u.fob.length).length;
console.log(
  `units: ${out.length}, factions: ${new Set(out.map((u) => u.faction)).size}, without FOB list: ${noFob}, team sets: ${sets.length}, layers: ${Object.keys(layerTeams).length}, unknown units in teams: ${missing}`,
);
