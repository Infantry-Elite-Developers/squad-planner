import { tr } from "./i18n";
export type ToolId =
  | "pan"
  | "select"
  | "place"
  | "arrow"
  | "route"
  | "strike"
  | "mark"
  | "cmd"
  | "fire"
  | "eraser";

export type ToolInfo = { id: ToolId; name: string };

export const TOOLS: ToolInfo[] = [
  { id: "pan", name: tr("Перемещение") },
  { id: "select", name: tr("Выделение") },
  { id: "arrow", name: tr("Стрелка") },
  { id: "route", name: tr("Маршрут") },
  { id: "strike", name: tr("Удар") },
  { id: "mark", name: tr("Метка") },
  { id: "cmd", name: tr("Абилки командира") },
  { id: "fire", name: tr("Зона огня") },
  { id: "eraser", name: tr("Ластик") },
];
