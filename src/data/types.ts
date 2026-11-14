export type CapturePoint = {
  name: string;
  x: number;
  y: number;
  r: number;
};
export type Lane = {
  name: string;
  clusters: number[][];
};
export interface Layer {
  id: string;
  mode: "AAS" | "RAAS" | "Invasion";
  mains: [number, number][];
  lanes: Lane[];
}
export interface MapData {
  points: CapturePoint[];
  layers: Layer[];
}
