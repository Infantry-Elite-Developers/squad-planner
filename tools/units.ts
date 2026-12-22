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
};
type Veh = {
  n: number;
  name: string;
  delay?: number;
  icon: string;
  tickets: number;
  respawn: number;
  seats: number;
};
type SqUnit = {
  unitObjectName: string;
  factionID: string;
  displayName: string;
  type: string;
  characteristics?: string[];
  vehicles: SqVehicle[];
};
type Build = { n: number; name: string };
type Deck = { vehicles: Veh[]; perks: string[]; fob: Build[] };
type Old = Deck & {
  id: string;
  faction: string;
  type: string;
  name: string;
  size?: string;
  def?: Deck;
};

const root = new URL("../", import.meta.url);
const cache = new URL("node_modules/.cache/zones/", root);
const file = new URL("src/data/units.json", root);

const TANK_SEATS = 3;
const HIDDEN = [
  "NoSpecial",
  "HeavyGrenadier",
  "Pathfinder",
  "M27s",
  "None",
  "NoEmplacements",
  "EnemyIntel",
];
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
    if (res.status === 404 && id === "Anvil_TC_v1") {
      const layer = JSON.parse(readFileSync(new URL("src/data/layer_factions.json", root), "utf8"))[
        id
      ];
      add("|", id);
      for (const team of [layer.team1, layer.team2]) {
        for (const faction of Object.values(team.factions) as { units: string[] }[]) {
          for (const unit of faction.units) add(unit, id);
        }
      }
      continue;
    }
    if (!res.ok) continue;
    writeFileSync(f, await res.text());
  }
  const L = JSON.parse(readFileSync(f, "utf8"));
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
const fobOf = (id: string, faction: string, name: string, suffix: string) => {
  const same = old.find((o) => o.id === id);
  if (same) return same;
  const mine = old.filter((o) => o.faction === faction && !o.size);
  return (
    mine.find((o) => o.name === name) ?? mine.find((o) => o.type.replace(/\W/g, "") === suffix)
  );
};

const deck = (u: SqUnit, fob: Build[]): Deck => ({
  vehicles: u.vehicles.map((v) => ({
    n: v.count,
    name: v.type,
    ...(v.delay > 0 ? { delay: v.delay } : {}),
    icon: v.icon,
    tickets: v.ticketValue,
    respawn: v.respawnTime,
    seats: v.icon === "map_tank" ? TANK_SEATS : v.passengerSeats + v.driverSeats,
  })),
  perks: (u.characteristics ?? []).filter((c) => !HIDDEN.includes(c)).map((c) => PERKS[c] ?? c),
  fob,
});

const out = [];
for (const [key, u] of [...units].sort(([a], [b]) => a.localeCompare(b))) {
  const [faction, role, ...rest] = key.split("_");
  const r = ROLES[role];
  if (!r) continue;
  const suffix = rest.join("_");
  const id = [faction, suffix, r.size].filter(Boolean).join("_");
  const prev = fobOf(id, faction, u.displayName, suffix);
  const d = r.def && units.get(`${faction}_${r.def}_${suffix}`);
  out.push({
    id,
    faction,
    type: u.type,
    name: u.displayName,
    ...(r.size ? { size: r.size } : {}),
    ...where(key, r.size),
    ...deck(u, prev?.fob ?? []),
    ...(d ? { def: deck(d, prev?.def?.fob ?? prev?.fob ?? []) } : {}),
  });
}

const flat = (s: string) =>
  s.replace(
    /\{\n\s+([^{}[\]]*?)\n\s+\}/g,
    (_, body: string) => `{${body.split(/,\n\s+/).join(", ")}}`,
  );
writeFileSync(file, flat(JSON.stringify(out, null, 2)) + "\n");
writeFileSync(new URL("src/data/sizes.json", root), JSON.stringify(sizes, null, 2) + "\n");
const noFob = out.filter((u) => !u.fob.length).length;
console.log(
  `units: ${out.length}, factions: ${new Set(out.map((u) => u.faction)).size}, without FOB list: ${noFob}`,
);
