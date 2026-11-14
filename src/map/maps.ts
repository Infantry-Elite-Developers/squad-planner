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
    id: "albasrah",
    name: "Al Basrah",
    image: "/maps/albasrah.webp",
    width: 4000,
    height: 4000,
  },
  {
    id: "anvil",
    name: "Anvil",
    image: "/maps/anvil.webp",
    width: 3060,
    height: 3060,
  },
  {
    id: "black_coast",
    name: "Black Coast",
    image: "/maps/black_coast.webp",
    width: 4598,
    height: 4599,
  },
  {
    id: "chora",
    name: "Chora",
    image: "/maps/chora.webp",
    width: 4064,
    height: 4064,
  },
  {
    id: "fallujah",
    name: "Fallujah",
    image: "/maps/fallujah.webp",
    width: 3005,
    height: 3005,
  },
  {
    id: "fools_road",
    name: "Fool's Road",
    image: "/maps/fools_road.webp",
    width: 1774,
    height: 1774,
  },
  {
    id: "goosebay",
    name: "Goose Bay",
    image: "/maps/goosebay.webp",
    width: 4031,
    height: 4031,
  },
  {
    id: "gorodok",
    name: "Gorodok",
    image: "/maps/gorodok.webp",
    width: 4064,
    height: 4064,
  },
  {
    id: "harju",
    name: "Harju",
    image: "/maps/harju.webp",
    width: 4032,
    height: 4032,
  },
  {
    id: "jensens_range",
    name: "Jensen's Range",
    image: "/maps/jensens_range.webp",
    width: 4008,
    height: 4008,
  },
  {
    id: "kamdesh",
    name: "Kamdesh Highlands",
    image: "/maps/kamdesh.webp",
    width: 4032,
    height: 4032,
  },
  {
    id: "kohat",
    name: "Kohat Toi",
    image: "/maps/kohat.webp",
    width: 4617,
    height: 4617,
  },
  {
    id: "kokan",
    name: "Kokan",
    image: "/maps/kokan.webp",
    width: 2496,
    height: 2496,
  },
  {
    id: "lashkar",
    name: "Lashkar Valley",
    image: "/maps/lashkar.webp",
    width: 4334,
    height: 4334,
  },
  {
    id: "logar_valley",
    name: "Logar Valley",
    image: "/maps/logar_valley.webp",
    width: 1761,
    height: 1761,
  },
  {
    id: "manicouagan",
    name: "Manicouagan",
    image: "/maps/manicouagan.webp",
    width: 4031,
    height: 4031,
  },
  {
    id: "mestia",
    name: "Mestia",
    image: "/maps/mestia.webp",
    width: 2400,
    height: 2400,
  },
  {
    id: "mutaha",
    name: "Mutaha",
    image: "/maps/mutaha.webp",
    width: 2755,
    height: 2755,
  },
  {
    id: "narva",
    name: "Narva",
    image: "/maps/narva.webp",
    width: 2800,
    height: 2800,
  },
  {
    id: "pacificprovinggrounds",
    name: "Pacific Proving Grounds",
    image: "/maps/pacificprovinggrounds.webp",
    width: 4032,
    height: 4032,
  },
  {
    id: "sanxian",
    name: "Sanxian Islands",
    image: "/maps/sanxian.webp",
    width: 4600,
    height: 4600,
  },
  {
    id: "skorpo",
    name: "Skorpo",
    image: "/maps/skorpo.webp",
    width: 6849,
    height: 6869,
  },
  {
    id: "sumari",
    name: "Sumari Bala",
    image: "/maps/sumari.webp",
    width: 1300,
    height: 1300,
  },
  {
    id: "tallil_outskirts",
    name: "Tallil Outskirts",
    image: "/maps/tallil_outskirts.webp",
    width: 4680,
    height: 4680,
  },
  {
    id: "yehorivka",
    name: "Yehorivka",
    image: "/maps/yehorivka.webp",
    width: 6350,
    height: 6350,
  },
];
