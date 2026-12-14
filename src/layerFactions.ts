import layerFactions from "./data/layer_factions.json";
import { oneSided } from "./layerRole";
import type { Side } from "./objects";

type FactionLayerEntry = {
  defaultUnit?: string | null;
  units?: string[];
  unitTypes?: Record<string, string>;
};

type TeamLayerEntry = {
  defaultFaction?: string | null;
  defaultUnit?: string | null;
  allowedFactions?: string[];
  factions?: Record<string, FactionLayerEntry>;
};

type LayerEntry = {
  gamemode?: string;
  team1?: TeamLayerEntry;
  team2?: TeamLayerEntry;
};

const MAP = layerFactions as Record<string, LayerEntry>;

function findLayerEntry(layer: string): LayerEntry | null {
  if (!layer) return null;
  if (MAP[layer]) return MAP[layer];
  const hit = Object.entries(MAP).find(([k]) => k.toLowerCase() === layer.toLowerCase());
  return hit ? hit[1] : null;
}

export function getSideEntry(layer: string, side: Side, us: 0 | 1 = 0): TeamLayerEntry | null {
  const entry = findLayerEntry(layer);
  if (!entry) return null;
  const swap = oneSided(entry.gamemode) && us === 1;
  const useTeam2 = side === "red" ? !swap : swap;
  return useTeam2 ? (entry.team2 ?? null) : (entry.team1 ?? null);
}

export function isFactionAllowedOnLayer(
  layer: string,
  side: Side,
  faction: string,
  us: 0 | 1 = 0,
): boolean {
  if (!faction) return true;
  const sideData = getSideEntry(layer, side, us);
  if (!sideData?.allowedFactions?.length) return true;
  return sideData.allowedFactions.includes(faction);
}

export function isUnitAllowedOnLayer(
  layer: string,
  side: Side,
  faction: string,
  unitType: string,
  unitId?: string,
  us: 0 | 1 = 0,
): boolean {
  if (!faction || !unitType) return true;
  const sideData = getSideEntry(layer, side, us);
  const fData = sideData?.factions?.[faction];
  if (!fData) return true;

  const compactType = unitType.replace(/\W/g, "").toLowerCase();
  const units = fData.units ?? [];
  const typeValues = Object.values(fData.unitTypes ?? {}).map((v) =>
    String(v).replace(/\W/g, "").toLowerCase(),
  );

  if (unitId) {
    const idCompact = unitId.replace(/\W/g, "").toLowerCase();
    if (
      units.some((u) => {
        const uClean = u
          .replace(/_(LO|LD|MO|MD)_/gi, "_")
          .replace(/\W/g, "")
          .toLowerCase();
        return u.toLowerCase() === unitId.toLowerCase() || uClean === idCompact;
      })
    ) {
      return true;
    }
  }

  if (typeValues.includes(compactType)) return true;

  if (
    units.some(
      (u) => u.toLowerCase().endsWith(`_${compactType}`) || u.toLowerCase().endsWith(compactType),
    )
  ) {
    return true;
  }

  return false;
}
