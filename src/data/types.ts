export type CapturePoint = {
  name: string;
  x: number;
  y: number;
  r: number;
};
export type Lane = {
  name: string;
  weight?: number;
  clusters: number[][];
};
export type CacheArea = {
  caches: number;
  area: [number, number][];
  spots: [number, number][];
};
export interface Layer {
  id: string;
  mode: "AAS" | "RAAS" | "Invasion" | "TC" | "Destruction";
  mains: [number, number][];
  lanes: Lane[];
  hex?: { r: number; cells: [number, number, number, number][] };
  phases?: CacheArea[][];
}
export interface MapData {
  points: CapturePoint[];
  layers: Layer[];
}
