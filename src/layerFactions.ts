import layerFactions from "./data/layer_factions.json";
import type { Side } from "./objects";

type TeamEntry = {
  defaultFaction?: string | null;
  defaultUnit?: string | null;
  allowedFactions?: string[];
  factions?: Record<
    string,
    {
      defaultUnit?: string | null;
      units?: string[];
      unitTypes?: Record<string, string>;
    }
  >;
};

type LayerEntry = {
  team1?: TeamEntry;
  team2?: TeamEntry;
};

const MAP = layerFactions as Record<string, LayerEntry>;

function getTeamData(layer: string, side: Side): TeamEntry | null {
  if (!layer) return null;
  const entry =
    MAP[layer] ??
    Object.entries(MAP).find(
      ([k]) => k.toLowerCase() === layer.toLowerCase(),
    )?.[1];
  if (!entry) return null;
  return side === "blue" ? (entry.team1 ?? null) : (entry.team2 ?? null);
}

export function isFactionAllowedOnLayer(
  layer: string,
  side: Side,
  faction: string,
): boolean {
  const teamData = getTeamData(layer, side);
  if (!teamData?.allowedFactions?.length) return true;
  return teamData.allowedFactions.includes(faction);
}

export function isUnitAllowedOnLayer(
  layer: string,
  side: Side,
  faction: string,
  unitType: string,
  unitId?: string,
): boolean {
  const teamData = getTeamData(layer, side);
  const fData = teamData?.factions?.[faction];
  if (!fData) return true;

  const compactType = unitType.replace(/\W/g, "");
  const allowedUnits = fData.units ?? [];
  const allowedTypes = Object.values(fData.unitTypes ?? {});

  if (unitId && allowedUnits.includes(unitId)) return true;
  if (allowedTypes.includes(compactType)) return true;
  if (fData.defaultUnit && fData.defaultUnit.endsWith(`_${compactType}`))
    return true;

  return allowedUnits.length === 0 && allowedTypes.length === 0;
}
export function firstAllowedFaction(layer: string, side: Side): string {
  const teamData = getTeamData(layer, side);
  return teamData?.defaultFaction || teamData?.allowedFactions?.[0] || "";
}
