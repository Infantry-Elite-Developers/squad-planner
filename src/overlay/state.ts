import type { Gun, Mark } from "../calc";
import type { Zone } from "../cmd";
import type { Placed } from "../objects";
import { MAPS, mapsInfo } from "../map/maps";
import { okGun, okMark, okObj, okZone, only } from "../valid";

export const modes = ["RAAS", "Invasion"] as const;
export type Mode = (typeof modes)[number];
export type Selection = {
  mapId: string;
  layerId: string;
  picked: number[];
  side: 0 | 1;
  mode: Mode;
};
export type Target = Mark & {
  c?: string;
  gun?: number;
  aim?: string;
  bearing?: number;
  dist?: number;
  valid?: boolean;
};
export type Plan = {
  picked: number[];
  side: 0 | 1;
  mapId: string;
  layerId: string;
  objects: Placed[];
  zones: Zone[];
  guns: (Gun & { radius: number; min: number })[];
  marks: Target[];
};

export type UpdateState = {
  version: string;
  status: "idle" | "dev" | "checking" | "current" | "error" | "downloading" | "ready";
  next?: string;
  percent?: number;
};

declare global {
  interface Window {
    overlay?: {
      checkUpdate: () => void;
      installUpdate: () => void;
      onUpdate: (callback: (state: UpdateState) => void) => () => void;
      points: (selection: Selection) => void;
      hide: () => void;
      openExternal: (url: string) => void;
      setAutostart: (enabled: boolean) => void;
      setHotkey: (value: string, pass: string) => Promise<boolean>;
      compact: (height: number, width?: number) => void;
      onState: (callback: (state: Plan | null) => void) => () => void;
    };
  }
}

export const storageKey = "sqp:overlay-state";
export const hotkeyLabel = (key: string) =>
  key.replace("CommandOrControl", "Ctrl").replace("Control", "Ctrl");
export const mapsFor = (mode: Mode) =>
  MAPS.filter((map) => mapsInfo[map.id]?.layers.some((l) => l.mode === mode));
export const layersFor = (id: string, mode: Mode) =>
  mapsInfo[id].layers.filter((l) => l.mode === mode);

export function selection(saved: Partial<Selection>): Selection {
  const mode = saved.mode === "Invasion" ? "Invasion" : "RAAS";
  const maps = mapsFor(mode);
  const mapId = (
    maps.find((m) => m.id === saved.mapId) ??
    maps.find((m) => m.id === "black_coast") ??
    maps[0]
  ).id;
  const layers = layersFor(mapId, mode);
  const layer = layers.find((l) => l.id === saved.layerId) ?? layers[0];
  const picked =
    layer.id === saved.layerId && Array.isArray(saved.picked)
      ? saved.picked.filter((i) => Number.isInteger(i) && mapsInfo[mapId].points[i])
      : [];
  return { mapId, mode, layerId: layer.id, picked, side: saved.side === 1 ? 1 : 0 };
}

export function readSelection() {
  try {
    return selection(JSON.parse(localStorage.getItem(storageKey) ?? "{}"));
  } catch {
    return selection({});
  }
}

export function readPlan(data: Plan): Plan | null {
  if (!data || !MAPS.some((map) => map.id === data.mapId)) return null;
  return {
    mapId: data.mapId,
    layerId: data.layerId,
    picked: Array.isArray(data.picked) ? data.picked : [],
    side: data.side === 1 ? 1 : 0,
    objects: only(data.objects, okObj),
    zones: only(data.zones, okZone),
    guns: Array.isArray(data.guns)
      ? data.guns.filter((g) => okGun(g) && Number.isFinite(g.radius) && Number.isFinite(g.min))
      : [],
    marks: Array.isArray(data.marks)
      ? data.marks.filter(
          (m) =>
            okMark(m) &&
            (m.aim === undefined || (typeof m.aim === "string" && m.aim.length <= 12)) &&
            (m.c === undefined || (typeof m.c === "string" && /^#[0-9a-f]{6}$/i.test(m.c))) &&
            (m.valid === undefined ||
              (typeof m.valid === "boolean" &&
                Number.isFinite(m.bearing) &&
                Number.isFinite(m.dist))),
        )
      : [],
  };
}
