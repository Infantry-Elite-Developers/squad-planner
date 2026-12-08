import type { LeafletEvent, Map } from "leaflet";

export type Preview = {
  ids: string[];
  src: string;
  dx: number;
  dy: number;
  rot?: number;
  by?: number;
};

export const preview = (map: Map, p: Preview) => map.fire("preview", p);

export const endPreview = (map: Map) => preview(map, { ids: [], src: "", dx: 0, dy: 0 });

export function onPreview(map: Map, fn: (p: Preview) => void) {
  const h = (e: LeafletEvent) => fn(e as unknown as Preview);
  map.on("preview", h);
  return () => {
    map.off("preview", h);
  };
}
