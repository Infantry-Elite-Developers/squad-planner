import layersData from "./data/layers.json";
import type { Side } from "./objects";

export type SideRole = "attack" | "defense";

type RawLayer = {
  id: string;
  mode?: string;
  mains?: [number, number][];
};

type RawMap = {
  layers?: RawLayer[];
};

const BY_ID = new Map<string, RawLayer>();
for (const m of Object.values(layersData as unknown as Record<string, RawMap>)) {
  for (const l of m.layers ?? []) {
    BY_ID.set(l.id.toLowerCase(), l);
  }
}

export const oneSided = (mode?: string) => mode === "Invasion" || mode === "Destruction";

export function getLayerInfo(layerId: string): RawLayer | null {
  if (!layerId) return null;
  return BY_ID.get(layerId.toLowerCase()) ?? null;
}

export function getSideRoleOnLayer(layerId: string, side: Side, us: 0 | 1 = 0): SideRole {
  const layer = getLayerInfo(layerId);
  if (!layer || !oneSided(layer.mode)) return "attack";

  const mains = layer.mains;
  if (!mains || mains.length < 2) {
    return side === "red" ? "defense" : "attack";
  }

  const attackerSide: Side = us === 0 ? "blue" : "red";
  return side === attackerSide ? "attack" : "defense";
}
