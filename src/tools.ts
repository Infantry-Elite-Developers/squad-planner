import { tr } from "./i18n";

export type ToolId =
  | "pan"
  | "select"
  | "place"
  | "arrow"
  | "route"
  | "strike"
  | "brush"
  | "mark"
  | "cmd"
  | "fire"
  | "calc"
  | "eraser";

const DRAWS: ToolId[] = ["arrow", "route", "strike", "brush", "mark", "cmd", "fire"];
export const draws = (t: ToolId) => DRAWS.includes(t);

export type ToolInfo = { id: ToolId; name: string; hint: string };

export const TOOLS: ToolInfo[] = [
  {
    id: "pan",
    name: tr("Перемещение"),
    hint: tr("Двигать карту и значки, выделять отряды"),
  },
  {
    id: "select",
    name: tr("Выделение"),
    hint: tr("Выделить рамкой значки и линии"),
  },
  { id: "arrow", name: tr("Стрелка"), hint: tr("Прямая стрелка направления") },
  {
    id: "route",
    name: tr("Маршрут"),
    hint: tr("Путь отряда по точкам, со временем в пути"),
  },
  {
    id: "strike",
    name: tr("Удар"),
    hint: tr("Изогнутая стрелка атаки по точкам"),
  },
  {
    id: "brush",
    name: tr("Кисть"),
    hint: tr("Свободное рисование от руки на карте"),
  },
  {
    id: "mark",
    name: tr("Метка"),
    hint: tr("Пинг на карте, мигает 3 секунды, в онлайне его видят все"),
  },
  {
    id: "cmd",
    name: tr("Абилки командира"),
    hint: tr("Зона абилки командира в размерах из игры"),
  },
  {
    id: "fire",
    name: tr("Зона огня"),
    hint: tr("Зона обстрела: миномёты, ракеты или сектор"),
  },
  {
    id: "calc",
    name: tr("Миномёт"),
    hint: tr("Прицел для миномёта и арты: азимут, дальность и угол с учётом высот"),
  },
  {
    id: "eraser",
    name: tr("Ластик"),
    hint: tr("Удалить значок или линию кликом"),
  },
];
