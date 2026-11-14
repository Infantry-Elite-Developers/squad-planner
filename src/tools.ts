export type ToolId =
  | "pan"
  | "fob"
  | "hab"
  | "rally"
  | "enemy"
  | "arrow"
  | "route"
  | "eraser";

export type ToolInfo = { id: ToolId; name: string };

export const TOOL_GROUPS: ToolInfo[][] = [
  [{ id: "pan", name: "Перемещение" }],
  [
    { id: "fob", name: "FOB" },
    { id: "hab", name: "HAB" },
    { id: "rally", name: "Rally" },
    { id: "enemy", name: "Противник" },
  ],
  [
    { id: "arrow", name: "Стрелка" },
    { id: "route", name: "Маршрут" },
  ],
  [{ id: "eraser", name: "Ластик" }],
];

export const TOOLS = TOOL_GROUPS.flat();
