import { tr } from "./i18n";
import type { Point } from "./map/coords";
import { bombDrops } from "./map/bombs";
import type { Team, Teams } from "./units";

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
  max?: number;
  hint?: string;
  kill?: number;
  hurt?: number;
  bombs?: number;
};

export const ABILITIES: Ability[] = [
  {
    id: "arty",
    kind: "arty",
    name: "155mm Artillery Static Barrage",
    short: tr("Арта"),
    icon: "T_tactical_artillery",
  },
  {
    id: "creep",
    kind: "carpet",
    name: "155mm Artillery Creeping Barrage",
    short: tr("Ковёр"),
    icon: "T_tactical_artillery",
  },
  {
    id: "arty152",
    kind: "arty",
    name: "152mm Artillery Static Barrage",
    short: tr("Арта"),
    icon: "T_tactical_artillery",
  },
  {
    id: "creep152",
    kind: "carpet",
    name: "152mm Artillery Creeping Barrage",
    short: tr("Ковёр"),
    icon: "T_tactical_artillery",
  },
  {
    id: "a10",
    kind: "plane",
    name: "A-10 Warthog Airstrike",
    short: "A-10",
    icon: "T_tactical_a10gunrun",
    kill: 9,
  },
  {
    id: "f18",
    kind: "plane",
    name: "F/A-18 Hornet Rocket Strike",
    short: "F/A-18",
    icon: "T_tactical_f18gunrun",
  },
  {
    id: "cf18",
    kind: "plane",
    name: "CF-18 Rocket Strike",
    short: "CF-18",
    icon: "T_tactical_f18gunrun",
  },
  {
    id: "su25",
    kind: "plane",
    name: "Su-25 Grach Rocket Airstrike",
    short: "Su-25",
    icon: "T_tactical_su25gunrun",
  },
  {
    id: "su25b",
    kind: "plane",
    name: "Su-25 Grach Precision Bombing",
    short: tr("Су-25 бомбы"),
    icon: "T_tactical_su25gunrun",
    max: 120,
    kill: 28,
    hurt: 57,
    bombs: 2,
    hint: tr(
      "Бомбы падают в начало линии: в красной зоне насмерть, до пунктира ранит. На склоне место сместится",
    ),
  },
  {
    id: "jh7a",
    kind: "plane",
    name: "JH-7A Rocket Airstrike",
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
    name: "F-16 Falcon Rocket Strike",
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

const NATO = ["arty", "creep"];
const EAST = ["arty152", "creep152"];

const FACTION_CMD: Record<string, string[]> = {
  USA: [...NATO, "a10", "mq9"],
  BAF: [...NATO, "a10", "mq9"],
  CAF: [...NATO, "a10", "mq9"],
  USMC: [...NATO, "a10", "mq9"],
  ADF: [...NATO, "f18", "mq9"],
  RGF: [...EAST, "su25", "pchela"],
  VDV: [...EAST, "su25", "pchela"],
  GFI: [...EAST, "su25", "pchela"],
  AFU: [...EAST, "su25", "su25b", "tb2"],
  TLF: [...EAST, "f16", "tb2"],
  PLA: [...EAST, "jh7a", "ch4a"],
  PLANMC: [...EAST, "jh7a", "ch4a"],
  PLAAGF: [...EAST, "jh7a", "ch4a"],
  WPMC: ["mortar", "f16"],
  IMF: ["mortar"],
  MEI: ["mortar"],
  CRF: ["mortar"],
};

const CAF_ARMORED = [...NATO, "cf18", "mq9"];
export const teamCmd = (t: Team) =>
  t.faction === "CAF" && t.type === "Armored" && !t.def
    ? CAF_ARMORED
    : (FACTION_CMD[t.faction] ?? []);

export const cmdSides = (teams: Teams) =>
  (["blue", "red"] as const).filter((s) => teams[s].faction);

export function cmdChoices(teams: Teams) {
  const sides = cmdSides(teams);
  if (!sides.length) return ABILITIES.map((a) => a.id);
  return sides.flatMap((s) => teamCmd(teams[s]).map((id) => `${s}:${id}`));
}

export const abilityInfo = (id: string) => ABILITIES.find((a) => a.id === id) ?? ABILITIES[0];
export const zoneAbility = (z: Pick<CmdZone, "kind" | "v">) =>
  ABILITIES.find((a) => a.id === z.v) ?? ABILITIES.find((a) => a.kind === z.kind)!;
export const abilityIcon = (id: string) => `/markers/cmd/${abilityInfo(id).icon}.webp`;

export const cmdInfo = (k: CmdKind) => CMD.find((c) => c.id === k)!;
export const abilityRange = (id: string) => {
  const a = abilityInfo(id);
  const k = cmdInfo(a.kind);
  return { ...k, max: a.max ?? k.max, hint: a.hint ?? k.hint };
};
export const sizeSteps = (ability: string) => {
  const { min, max } = abilityRange(ability);
  if (min === max) return [min];
  const mid1 = Math.round((min + (max - min) / 3) / 5) * 5;
  const mid2 = Math.round((min + ((max - min) * 2) / 3) / 5) * 5;
  return [...new Set([min, mid1, mid2, max])];
};
export const sizeOf = (ability: string, size: number) => {
  const steps = sizeSteps(ability);
  return steps.length < 2 ? steps[0] : steps.includes(size) ? size : 0;
};
export const isCircle = (k: CmdKind) => k === "arty" || k === "uav" || k === "mortar";

const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

export const zoneSize = (z: Pick<CmdZone, "kind" | "a" | "b">) =>
  dist(z.a, z.b) * (isCircle(z.kind) ? 2 : 1);

export function clampEnd(ability: string, a: Point, b: Point): Point {
  const { id, min, max } = abilityRange(ability);
  const k = isCircle(id) ? 2 : 1;
  const d = dist(a, b);
  const want = Math.min(Math.max(Math.round((d * k) / STEP) * STEP, min), max) / k;
  if (!d) return { x: a.x + want, y: a.y };
  return {
    x: a.x + ((b.x - a.x) * want) / d,
    y: a.y + ((b.y - a.y) * want) / d,
  };
}

export function stripCorners(a: Point, b: Point, width: number, pad = 0): Point[] {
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

export function strikeOf(z: Pick<CmdZone, "kind" | "a" | "b" | "v">) {
  const { kill = 10, hurt, bombs = 0 } = zoneAbility(z);
  const drops = bombDrops(z.a, z.b, bombs);
  return { a: z.a, b: drops.at(-1) ?? z.b, kill, hurt, drops };
}

export const zoneLabel = (z: Pick<CmdZone, "kind" | "a" | "b" | "v">) => {
  const s = Math.round(zoneSize(z));
  const name = zoneAbility(z).short;
  return z.kind === "carpet"
    ? `${name} ${s} x ${CARPET_WIDTH} ${tr("м")}`
    : `${name} ${s} ${tr("м")}`;
};
