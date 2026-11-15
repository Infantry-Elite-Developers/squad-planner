import data from "./data/units.json";

export type Vehicle = { n: number; name: string; delay?: number };
export type Unit = {
  faction: string;
  type: string;
  name: string;
  vehicles: Vehicle[];
  perks: string[];
};
export type Team = { faction: string; type: string };
export type Teams = { blue: Team; red: Team };

export const UNITS = data as Unit[];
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
