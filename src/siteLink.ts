import { isFactionAllowedOnLayer, isUnitAllowedOnLayer } from "./layerFactions";
import { getLayerInfo, oneSided } from "./layerRole";
import { mapsInfo } from "./map/maps";
import { UNIT_TYPES, findUnit, type Team } from "./units";

export type SiteLink = { map: string; layer: string; sided: boolean; us: 0 | 1; team?: Team };

export function readSiteLink(hash: string): SiteLink | null {
  const q = new URLSearchParams(hash.replace(/^#/, ""));
  const layer = q.get("layer");
  const map = Object.keys(mapsInfo).find((m) => mapsInfo[m].layers.some((l) => l.id === layer));
  if (!layer || !map) return null;
  const faction = q.get("faction") ?? "";
  const type = UNIT_TYPES.find((t) => t.replace(/\W/g, "") === q.get("unit")) ?? "";
  const sided = oneSided(getLayerInfo(layer)?.mode);
  const us = sided && q.get("side") === "2" ? 1 : 0;
  const unit = findUnit(faction, type, layer);
  const fits =
    unit &&
    isFactionAllowedOnLayer(layer, "blue", faction, us) &&
    isUnitAllowedOnLayer(layer, "blue", faction, type, unit.id, us);
  if (!q.has("faction") && !q.has("unit")) return { map, layer, sided, us };
  return { map, layer, sided, us, team: fits ? { faction, type } : { faction: "", type: "" } };
}
