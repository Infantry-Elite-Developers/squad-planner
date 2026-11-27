import { tr } from "./i18n";
export type MoveClass =
  | "inf"
  | "logi"
  | "truck"
  | "jeep"
  | "moto"
  | "wheel"
  | "track"
  | "tank"
  | "heli"
  | "boat";

export type MoveInfo = {
  id: MoveClass;
  name: string;
  short: string;
  kmh: number;
  start: number;
};

export const MOVES: MoveInfo[] = [
  {
    id: "inf",
    name: tr("Пехота (бег + спринт)"),
    short: tr("Пех"),
    kmh: 16,
    start: 0,
  },
  { id: "logi", name: tr("Логистика"), short: tr("Лог"), kmh: 50, start: 15 },
  {
    id: "truck",
    name: tr("Грузовик / пехотка"),
    short: tr("Груз"),
    kmh: 50,
    start: 15,
  },
  {
    id: "jeep",
    name: tr("Джип / MRAP"),
    short: tr("Джип"),
    kmh: 60,
    start: 10,
  },
  { id: "moto", name: tr("Мотоцикл"), short: tr("Мото"), kmh: 70, start: 5 },
  {
    id: "wheel",
    name: tr("БТР / колёсная броня"),
    short: tr("БТР"),
    kmh: 50,
    start: 15,
  },
  { id: "track", name: tr("БМП / МТЛБ"), short: tr("БМП"), kmh: 38, start: 15 },
  { id: "tank", name: tr("Танк"), short: tr("Танк"), kmh: 33, start: 20 },
  { id: "heli", name: tr("Вертолёт"), short: tr("Верт"), kmh: 180, start: 45 },
  { id: "boat", name: tr("Лодка"), short: tr("Лодка"), kmh: 40, start: 10 },
];
export const moveInfo = (id: MoveClass) =>
  MOVES.find((m) => m.id === id) ?? MOVES[1];
const NO_TERRAIN_PENALTY = new Set<MoveClass>(["inf", "heli", "boat"]);
export const moveKmh = (id: MoveClass, mapK = 1) => {
  const m = moveInfo(id);
  return NO_TERRAIN_PENALTY.has(id) ? m.kmh : m.kmh * mapK;
};
const TURN_SEC: Record<MoveClass, number> = {
  inf: 0,
  heli: 0,
  moto: 2.5,
  jeep: 3.5,
  boat: 5,
  wheel: 5,
  logi: 6,
  truck: 6,
  track: 6,
  tank: 7,
};
const ACCEL_SEC: Record<MoveClass, number> = {
  inf: 0,
  heli: 0,
  moto: 2,
  jeep: 3,
  boat: 4,
  wheel: 5,
  logi: 6,
  truck: 6,
  track: 6,
  tank: 8,
};
export const turnSec = (id: MoveClass) => TURN_SEC[id] ?? 0;
export const accelSec = (id: MoveClass) => ACCEL_SEC[id] ?? 0;
export const eta = (len: number, id: MoveClass, mount = true, mapK = 1) => {
  const m = moveInfo(id);
  return len / (moveKmh(id, mapK) / 3.6) + (mount ? m.start : 0);
};

export const fmtTime = (sec: number) => {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
