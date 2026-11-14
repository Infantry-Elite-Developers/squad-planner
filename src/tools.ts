export type ToolId = "pan" | "place" | "arrow" | "route" | "eraser";

export type ToolInfo = { id: ToolId; name: string };

export const TOOLS: ToolInfo[] = [
  { id: "pan", name: "Перемещение" },
  { id: "arrow", name: "Стрелка" },
  { id: "route", name: "Маршрут" },
  { id: "eraser", name: "Ластик" },
];
