export type MoveClass = "inf" | "logi" | "truck" | "jeep" | "moto" | "wheel" | "track" | "tank" | "heli" | "boat";

export type MoveInfo = { id: MoveClass; name: string; short: string; kmh: number; start: number };

export const MOVES: MoveInfo[] = [
  { id: "inf", name: "Пехота (бег + спринт)", short: "Пех", kmh: 16, start: 0 },
  { id: "logi", name: "Логистика", short: "Лог", kmh: 50, start: 15 },
  { id: "truck", name: "Грузовик / пехотка", short: "Груз", kmh: 50, start: 15 },
  { id: "jeep", name: "Джип / MRAP", short: "Джип", kmh: 60, start: 10 },
  { id: "moto", name: "Мотоцикл", short: "Мото", kmh: 70, start: 5 },
  { id: "wheel", name: "БТР / колёсная броня", short: "БТР", kmh: 50, start: 15 },
  { id: "track", name: "БМП / МТЛБ", short: "БМП", kmh: 38, start: 15 },
  { id: "tank", name: "Танк", short: "Танк", kmh: 33, start: 20 },
  { id: "heli", name: "Вертолёт", short: "Верт", kmh: 180, start: 45 },
  { id: "boat", name: "Лодка", short: "Лодка", kmh: 40, start: 10 },
];

export const moveInfo = (id: MoveClass) => MOVES.find((m) => m.id === id) ?? MOVES[1];

export const eta = (len: number, id: MoveClass) => {
  const m = moveInfo(id);
  return len / (m.kmh / 3.6) + m.start;
};

export const fmtTime = (sec: number) => {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
