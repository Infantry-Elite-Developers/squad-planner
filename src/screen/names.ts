import { MAPS, mapsInfo } from "../map/maps.ts";
import type { Layer } from "./types.ts";

export type LayerName = Layer & { name: string };

const EXTRA = ["Seed", "Skirmish", "Insurgency"].flatMap((m) => [1, 2, 3].map((v) => `${m} v${v}`));
const words = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2");

let list: LayerName[] | undefined;

export function layerNames(): LayerName[] {
  if (list) return list;
  list = [];
  for (const m of MAPS) {
    const layers = mapsInfo[m.id]?.layers ?? [];
    const own = layers[0]?.id.split("_")[0] ?? m.name;
    const heads = [...new Set([m.name, own, words(own)])];
    const tails = new Map<string, string | null>(EXTRA.map((t) => [t, null]));
    for (const l of layers) {
      const tail = l.id.slice(l.id.indexOf("_") + 1).replaceAll("_", " ");
      tails.set(tail, l.id);
      if (tail.endsWith(" CL")) tails.set(tail.replace(/ CL$/, " Community Layer"), l.id);
      else tails.set(`${tail} WP`, l.id);
    }
    for (const head of heads)
      for (const [tail, layer] of tails) list.push({ name: `${head} ${tail}`, map: m.id, layer });
  }
  return list;
}
