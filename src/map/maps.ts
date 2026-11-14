import type { MapData } from "../data/types.ts";
import maps from "../data/layers.json";
export const mapsInfo = maps as unknown as Record<string, MapData>;
export type MapInfo = {
  id: string;
  name: string;
  image: string;
  width: number;
  height: number;
};
export const MAPS: MapInfo[] = [
  {
    id: "gorodok",
    name: "Gorodok",
    image: "/maps/gorodok.webp",
    width: 4064,
    height: 4064,
  },
  {
    id: "narva",
    name: "Narva",
    image: "/maps/narva.webp",
    width: 2800,
    height: 2800,
  },
  {
    id: "mutaha",
    name: "Mutaha",
    image: "/maps/mutaha.webp",
    width: 2755,
    height: 2755,
  },
  {
    id: "yehorivka",
    name: "Yehorivka",
    image: "/maps/yehorivka.webp",
    width: 6350,
    height: 6350,
  },
];
