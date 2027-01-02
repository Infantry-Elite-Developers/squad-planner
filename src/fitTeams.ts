import { tr } from "./i18n";
import { isFactionAllowedOnLayer, isUnitAllowedOnLayer } from "./layerFactions";
import type { Side } from "./objects";
import { UNIT_TYPES, findUnit, unitLabel, type Team, type Teams } from "./units";

export function fitTeam(t: Team, layer: string, side: Side, us: 0 | 1): Team {
  if (!t.faction) return t.type ? { ...t, type: "" } : t;
  if (!isFactionAllowedOnLayer(layer, side, t.faction, us)) return { ...t, faction: "", type: "" };
  const ok = (type: string) => {
    const u = findUnit(t.faction, type, layer);
    return !!u && isUnitAllowedOnLayer(layer, side, t.faction, type, u.id, us);
  };
  if (!t.type || ok(t.type)) return t;
  return { ...t, type: UNIT_TYPES.find(ok) ?? "" };
}

export const fitTeams = (teams: Teams, layer: string, us: 0 | 1): Teams => ({
  blue: fitTeam(teams.blue, layer, "blue", us),
  red: fitTeam(teams.red, layer, "red", us),
});

export function changedDecks(was: Teams, now: Teams, layer: string) {
  const out: string[] = [];
  for (const s of ["blue", "red"] as const) {
    const [a, b] = [was[s], now[s]];
    if (!a.faction || (a.faction === b.faction && a.type === b.type)) continue;
    const u = b.faction ? findUnit(b.faction, b.type, layer) : undefined;
    out.push(`${a.faction}: ${u ? unitLabel(b.type, u) : tr("нет")}`);
  }
  return out.join(", ");
}
