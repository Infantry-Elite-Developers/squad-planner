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
