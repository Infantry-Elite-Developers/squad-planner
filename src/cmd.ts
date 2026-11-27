import { tr } from "./i18n";
import type { Point } from "./map/coords";
import type { Teams } from "./units";

export type CmdKind = "arty" | "carpet" | "plane" | "uav" | "mortar";
export type CmdZone = {
  id: string;
  kind: CmdKind;
  a: Point;
  b: Point;
  v?: string;
};
export type FireKind = "fire" | "sector";
export type FireMode = "mortar" | "rocket" | "sector";
export type FireZone = {
  id: string;
  kind: FireKind;
  a: Point;
  b: Point;
  w?: number;
  pts?: Point[];
  c?: string;
  v?: "mortar" | "rocket";
};
export type Zone = CmdZone | FireZone;
export const isFire = (z: Zone): z is FireZone => z.kind === "fire" || z.kind === "sector";

export const CARPET_WIDTH = 150;
export const BUFFER = 25;
const STEP = 10;

type CmdInfo = { id: CmdKind; min: number; max: number; hint: string };

export const CMD: CmdInfo[] = [
  {
    id: "arty",
    min: 100,
    max: 300,
    hint: tr("Круг, диаметр 100-300 м, +25 м риска вокруг"),
  },
  {
    id: "carpet",
    min: 175,
    max: 450,
    hint: tr("Полоса 175-450 м, ширина 150 м, +25 м риска вокруг"),
  },
  {
    id: "plane",
    min: 20,
    max: 60,
    hint: tr("Заход 20-60 м по направлению стрелки"),
  },
  { id: "uav", min: 200, max: 500, hint: tr("Круг, диаметр 200-500 м") },
  { id: "mortar", min: 150, max: 150, hint: tr("Круг, диаметр 150 м") },
];

type Ability = {
  id: string;
  kind: CmdKind;
  name: string;
  short: string;
  icon: string;
};

export const ABILITIES: Ability[] = [
  {
    id: "arty",
    kind: "arty",
    name: "155mm Artillery, Static",
    short: tr("Арта"),
    icon: "T_tactical_artillery",
  },
  {
    id: "creep",
    kind: "carpet",
    name: "155mm Artillery, Creeping",
    short: tr("Ковёр"),
    icon: "T_tactical_artillery",
  },
  {
    id: "a10",
    kind: "plane",
    name: "A-10 Warthog Airstrike",
    short: "A-10",
    icon: "T_tactical_a10gunrun",
  },
  {
    id: "f18",
    kind: "plane",
    name: "F/A-18 Hornet Airstrike",
    short: "F/A-18",
    icon: "T_tactical_f18gunrun",
  },
  {
    id: "su25",
    kind: "plane",
    name: "Su-25 Grach Airstrike",
    short: "Su-25",
    icon: "T_tactical_su25gunrun",
  },
  {
    id: "jh7a",
    kind: "plane",
    name: "JH-7A Airstrike",
    short: "JH-7A",
    icon: "T_JH7A_AbilityIcon",
  },
  {
    id: "mq9",
    kind: "uav",
    name: "MQ-9 UAV Recon",
    short: "MQ-9",
    icon: "T_strategic_uav",
  },
  {
    id: "pchela",
    kind: "uav",
    name: "Pchela-1T UAV Recon",
    short: "Pchela-1T",
    icon: "T_strategic_uav_pchela",
  },
  {
    id: "f16",
    kind: "plane",
    name: "F-16 Falcon Airstrike",
    short: "F-16",
    icon: "T_tactical_f18gunrun",
  },
  {
    id: "tb2",
    kind: "uav",
    name: "TB-2 UAV Recon",
    short: "TB-2",
    icon: "T_strategic_uav",
  },
  {
    id: "ch4a",
    kind: "uav",
    name: "CH-4A UAV Recon",
    short: "CH-4A",
    icon: "T_strategic_uav",
  },
  {
    id: "mortar",
    kind: "mortar",
    name: "Heavy Mortar Barrage",
    short: tr("Миномёты"),
    icon: "T_tactical_mortarbarrage",
  },
];

const CONV = ["arty", "creep"];

export const FACTION_CMD: Record<string, string[]> = {
  USA: [...CONV, "a10", "mq9"],
  BAF: [...CONV, "a10", "mq9"],
  CAF: [...CONV, "a10", "mq9"],
  USMC: [...CONV, "f18", "mq9"],
  ADF: [...CONV, "f18", "mq9"],
  RGF: [...CONV, "su25", "pchela"],
  VDV: [...CONV, "su25", "pchela"],
  GFI: [...CONV, "su25", "pchela"],
  AFU: [...CONV, "su25", "tb2"],
  TLF: [...CONV, "f16", "tb2"],
  PLA: [...CONV, "jh7a", "ch4a"],
  PLANMC: [...CONV, "jh7a", "ch4a"],
  PLAAGF: [...CONV, "jh7a", "ch4a"],
  WPMC: ["f16"],
  IMF: ["mortar"],
  MEI: ["mortar"],
};

export const cmdSides = (teams: Teams) =>
  (["blue", "red"] as const).filter((s) => teams[s].faction);

export function cmdChoices(teams: Teams) {
  const sides = cmdSides(teams);
  if (!sides.length) return ABILITIES.map((a) => a.id);
  return sides.flatMap((s) =>
    (FACTION_CMD[teams[s].faction] ?? []).map((id) => `${s}:${id}`),
  );
}

export const abilityInfo = (id: string) =>
  ABILITIES.find((a) => a.id === id) ?? ABILITIES[0];
export const zoneAbility = (z: Pick<CmdZone, "kind" | "v">) =>
  ABILITIES.find((a) => a.id === z.v) ??
  ABILITIES.find((a) => a.kind === z.kind)!;
export const abilityIcon = (id: string) =>
  `/markers/cmd/${abilityInfo(id).icon}.webp`;

export const cmdInfo = (k: CmdKind) => CMD.find((c) => c.id === k)!;
export const isCircle = (k: CmdKind) =>
  k === "arty" || k === "uav" || k === "mortar";

const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

export const zoneSize = (z: Pick<CmdZone, "kind" | "a" | "b">) =>
  dist(z.a, z.b) * (isCircle(z.kind) ? 2 : 1);

export function clampEnd(kind: CmdKind, a: Point, b: Point): Point {
  const { min, max } = cmdInfo(kind);
  const k = isCircle(kind) ? 2 : 1;
  const d = dist(a, b);
  const want =
    Math.min(Math.max(Math.round((d * k) / STEP) * STEP, min), max) / k;
  if (!d) return { x: a.x + want, y: a.y };
  return {
    x: a.x + ((b.x - a.x) * want) / d,
    y: a.y + ((b.y - a.y) * want) / d,
  };
}

export function stripCorners(
  a: Point,
  b: Point,
  width: number,
  pad = 0,
): Point[] {
  const d = dist(a, b) || 1;
  const ux = (b.x - a.x) / d;
  const uy = (b.y - a.y) / d;
  const nx = -uy * (width / 2);
  const ny = ux * (width / 2);
  const s = { x: a.x - ux * pad, y: a.y - uy * pad };
  const e = { x: b.x + ux * pad, y: b.y + uy * pad };
  return [
    { x: s.x + nx, y: s.y + ny },
    { x: e.x + nx, y: e.y + ny },
    { x: e.x - nx, y: e.y - ny },
    { x: s.x - nx, y: s.y - ny },
  ];
}

export const zoneLabel = (z: Pick<CmdZone, "kind" | "a" | "b" | "v">) => {
  const s = Math.round(zoneSize(z));
  const name = zoneAbility(z).short;
  return z.kind === "carpet"
    ? `${name} ${s} x ${CARPET_WIDTH} ${tr("м")}`
    : `${name} ${s} ${tr("м")}`;
};
