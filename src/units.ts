import data from "./data/units.json";

export type Vehicle = { n: number; name: string; delay?: number };
export type Build = { n: number; name: string };
export type Deck = { vehicles: Vehicle[]; perks: string[]; fob: Build[] };
export type Unit = Deck & {
  faction: string;
  type: string;
  name: string;
  def?: Deck;
};
export type Team = { faction: string; type: string; def?: boolean };
export type Teams = { blue: Team; red: Team };

export const UNITS = data as unknown as Unit[];
export const UNIT_TYPES = [
  "Combined Arms",
  "Armored",
  "Mechanized",
  "Motorized",
  "Light Infantry",
  "Air Assault",
  "Amphibious",
  "Support",
];
export const FACTIONS = [...new Set(UNITS.map((u) => u.faction))];
export const NO_TEAMS: Teams = {
  blue: { faction: "", type: "" },
  red: { faction: "", type: "" },
};

export const findUnit = (faction: string, type: string) =>
  UNITS.find((u) => u.faction === faction && u.type === type);

const VEH: [RegExp, string][] = [
  [/RHIB Logi|boat logi/i, "T_map_boat_logistics"],
  [/RHIB|boat/i, "T_map_boat_openturret"],
  [/CAS/, "T_map_helicopter_lightcas"],
  [/Mi-?8|UH-?60|UH-?1|MRH90|SA330|CH146|\bZ-8[GJ]|Loach|Raven/i, "map_transporthelo"],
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
  [/M1A\d|T-?72|T-?90|T-?62|T-?64|Leopard|FV4034|ZTZ|M60T|ZTD05|Sprut|MGS/i, "map_tank"],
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

export const vehIcon = (name: string) => find(VEH, name, "map_jeep");
export const buildIcon = (name: string) => find(BUILD, name, "deployable_fob");
