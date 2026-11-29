import { tr } from "./i18n";
import data from "./data/units.json";
import sizes from "./data/sizes.json";
import teamData from "./data/teams.json";

export type Vehicle = {
  n: number;
  name: string;
  delay?: number;
  icon?: string;
  tickets?: number;
  respawn?: number;
  seats?: number;
  boat?: boolean;
};
export type Build = { n: number; name: string };
export type Cmd = { name: string; delay: number };
export type Deck = { vehicles: Vehicle[]; perks: string[]; fob: Build[]; cmd?: Cmd[] };
export type Unit = Deck & {
  id: string;
  faction: string;
  type: string;
  name: string;
  size?: string;
  only?: string[];
  not?: string[];
  def?: Deck;
};
export type Team = { faction: string; type: string; def?: boolean; layer?: string; team?: 0 | 1 };
export type Teams = { blue: Team; red: Team };

export const UNITS = data as unknown as Unit[];
export const UNIT_TYPES = [
  "Combined Arms",
  "Armored",
  "Mechanized",
  "Motorized",
  "Light Infantry",
  "Air Assault",
  "Amphibious Assault",
  "Support",
];
export const FACTIONS = [...new Set(UNITS.map((u) => u.faction))];

const FACTION_NAMES: Record<string, string> = {
  ADF: "Australian Defence Force",
  AFU: "Armed Forces of Ukraine",
  BAF: "British Armed Forces",
  CAF: "Canadian Armed Forces",
  CRF: "Canadian Resistance Forces",
  GFI: "Ground Forces of Iran",
  IMF: "Irregular Militia Forces",
  MEI: "Middle Eastern Insurgents",
  PLA: "People's Liberation Army",
  PLAAGF: "PLA Amphibious Ground Forces",
  PLANMC: "PLA Navy Marine Corps",
  RGF: "Russian Ground Forces",
  TLF: "Turkish Land Forces",
  USA: "United States Army",
  USMC: "United States Marine Corps",
  VDV: "Russian Airborne Forces",
  WPMC: "Western Private Military Contractors",
};

export const factionName = (f: string) =>
  FACTION_NAMES[f] ? `${tr(FACTION_NAMES[f])} (${f})` : f;
export const NO_TEAMS: Teams = {
  blue: { faction: "", type: "" },
  red: { faction: "", type: "" },
};

const SIZES: Record<string, string> = sizes;

const onLayer = (u: Unit, layer = "") =>
  u.size === SIZES[layer] && !u.not?.includes(layer) && (!u.only || u.only.includes(layer));

type TeamCfg = { units: Map<string, boolean>; def: string; defense: boolean; boats: boolean };
const TEAMS = teamData as { sets: string[][]; layers: Record<string, (string | number)[][]> };
const SETS = TEAMS.sets.map(
  (s) => new Map(s.map((x) => (x.endsWith("!") ? [x.slice(0, -1), true] : [x, false]))),
);

export const layerTeam = (layer: string | undefined, i: 0 | 1): TeamCfg | null => {
  const t = layer ? TEAMS.layers[layer]?.[i] : undefined;
  return t
    ? { units: SETS[t[0] as number], def: t[1] as string, defense: t[2] === 1, boats: t[3] === 1 }
    : null;
};

export const teamIndex = (layer: string | undefined, defense: boolean): 0 | 1 => {
  const a = layerTeam(layer, 0);
  const b = layerTeam(layer, 1);
  if (a && b && a.defense !== b.defense) return a.defense === defense ? 0 : 1;
  return defense ? 1 : 0;
};

export function resolveTeams(teams: Teams, layer: string, invasion: boolean, us: 0 | 1): Teams {
  if (invasion) {
    const blue = !!teams.blue.def;
    const red = teams.red.def ?? !blue;
    return {
      blue: { ...teams.blue, def: blue, layer, team: teamIndex(layer, blue) },
      red: { ...teams.red, def: red, layer, team: teamIndex(layer, red) },
    };
  }
  return {
    blue: { ...teams.blue, def: false, layer, team: us },
    red: { ...teams.red, def: false, layer, team: us === 0 ? 1 : 0 },
  };
}

export const findUnit = (faction: string, type: string, layer?: string, team?: 0 | 1) => {
  const id = `${faction}_${type.replace(/\W/g, "")}`;
  const cfg = team === undefined ? null : layerTeam(layer, team);
  return UNITS.find(
    (u) => (u.id === id || u.id === `${id}_${u.size}`) && (cfg ? cfg.units.has(u.id) : onLayer(u, layer)),
  );
};

export const layerDefault = (layer: string, team: 0 | 1) => {
  const cfg = layerTeam(layer, team);
  const u = cfg && UNITS.find((x) => x.id === cfg.def);
  if (!u) return null;
  const type = UNIT_TYPES.find((t) => findUnit(u.faction, t, layer, team)?.id === u.id);
  return type ? { faction: u.faction, type } : null;
};

export const unitLabel = (type: string, u: Unit) =>
  tr(
    UNITS.some((x) => x !== u && x.faction === u.faction && x.size === u.size && x.type === u.type)
      ? type
      : u.type,
  );

const VEH: [RegExp, string][] = [
  [/RHIB Logi|boat logi/i, "T_map_boat_logistics"],
  [/RHIB|boat/i, "T_map_boat_openturret"],
  [/CAS/, "T_map_helicopter_lightcas"],
  [
    /Mi-?8|UH-?60|UH-?1|MRH90|SA330|CH146|\bZ-8[GJ]|Loach|Raven/i,
    "map_transporthelo",
  ],
  [/Quad|Minsk|Bike/i, "map_motorcycle"],
  [/(MTLB|M113\w*|AAVC|BTR-DG|ZSD\w*) Logi/i, "T_map_trackedapc_logistics"],
  [/(Technical|LUVW|Safir|Modern Technical) Logi/i, "map_jeep_logistics"],
  [/Logi/i, "map_truck_logistics"],
  [/(LUVW|Light|CPV) Transport/i, "map_jeep_transport"],
  [/Transport|^CTM/i, "map_truck_transport"],
  [/M1064|M120|6MB/, "T_map_trackedapc_artillery"],
  [/BM-?21|Grad|UB32|Mortar/i, "map_jeep_artillery"],
  [/MTLB ZU23|ZSL10 AA/i, "map_antiair"],
  [/ZU-?23/i, "map_truck_antiair"],
  [
    /M1A\d|T-?72|T-?90|T-?62|T-?64|Leopard|FV4034|ZTZ|M60T|ZTD05|Sprut|MGS/i,
    "map_tank",
  ],
  [/TOW|Kornet|HJ8|Spandrel|SPG9/i, "map_jeep_antitank"],
  [/BMP-?3|M2A3|FV510|ZBD|BMD-?4/i, "map_trackedheavyifv"],
  [/BMP|BMD|ACV-15 IFV|FV107|TLAV|M7A3/i, "map_trackedifv"],
  [/MTLB|M113|FV432|ACV-15|BTR-D|BTR-ZD|BTR-MDM|AAVP|ZSD/i, "map_trackedapc"],
  [/BTR-?82|BTR-4|LAV|Coyote|ZBL08|PARS III IFV|Light FSV/i, "map_ifv"],
  [/BTR|M1126|M1117|PARS|ZSL10|BRDM|TAPV/i, "map_apc"],
];

const BUILD: [RegExp, string][] = [
  [/HMG|MG /i, "deployable_HMG"],
  [/AGL|AGS/i, "deployable_GMG"],
  [/ATGM/i, "deployable_anti_tank"],
  [/Mortar/i, "deployable_mortars"],
  [/HAB/i, "deployable_hab"],
  [/AA Gun/i, "deployable_AntiAirGun"],
  [/SPG|Field Gun/i, "deployable_anti_tank_gun"],
  [/UB32/i, "deployable_ub32rockets"],
  [/Hell/i, "deployable_hellcannon"],
];

const find = (rules: [RegExp, string][], name: string, def: string) =>
  rules.find(([re]) => re.test(name))?.[1] ?? def;

export const vehIcon = (v: Vehicle) => v.icon ?? find(VEH, v.name, "map_jeep");
export const buildIcon = (name: string) => find(BUILD, name, "deployable_fob");

export type Row = { key: string; label: string; type: string; n: number };

export const deckOf = (t: Team): Deck | null => {
  const u = findUnit(t.faction, t.type, t.layer, t.team);
  if (!u) return null;
  const cfg = t.team === undefined ? null : layerTeam(t.layer, t.team);
  const d = (cfg ? cfg.units.get(u.id) : t.def) && u.def ? u.def : u;
  return cfg && !cfg.boats && d.vehicles.some((v) => v.boat)
    ? { ...d, vehicles: d.vehicles.filter((v) => !v.boat) }
    : d;
};

export const rowsOf = (deck: Deck): Row[] => [
  ...deck.vehicles.map((v) => ({
    key: v.delay ? `${v.name} (${v.delay} мин)` : v.name,
    label: tr(v.name),
    type: vehIcon(v),
    n: v.n,
  })),
  ...deck.fob.map((b) => ({
    key: b.name,
    label: tr(b.name),
    type: buildIcon(b.name),
    n: b.n,
  })),
];

type Item = { id: string; type: string; side: string; name?: string };

export function resolveLabels(items: Item[], teams: Teams) {
  const names: Record<string, string> = {};
  const used: Record<string, number> = {};
  for (const side of ["blue", "red"] as const) {
    const deck = deckOf(teams[side]);
    if (!deck) continue;
    const rows = rowsOf(deck);
    const k = (r: Row) => `${side}|${r.key}`;
    const take = (r: Row, id: string) => {
      used[k(r)] = (used[k(r)] ?? 0) + 1;
      names[id] = r.label;
    };
    const rest: Item[] = [];
    for (const o of items) {
      if (o.side !== side) continue;
      const r = o.name ? rows.find((x) => x.key === o.name) : undefined;
      if (r) take(r, o.id);
      else if (!o.name) rest.push(o);
    }
    for (const o of rest) {
      const cand = rows.filter((x) => x.type === o.type);
      if (!cand.length) continue;
      take(
        cand.find((x) => (used[k(x)] ?? 0) < x.n) ?? cand[cand.length - 1],
        o.id,
      );
    }
  }
  return { names, used };
}
