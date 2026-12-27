import type { Point } from "./coords.ts";

export type SurfaceRates = readonly [wheel: number, track: number, foot: number, traction: number];
export type MaterialAt = (p: Point) => SurfaceRates | undefined;

const asphalt = [1, 1, 1, 1] as const;
const gravel = [0.83, 0.96, 0.97, 0.92] as const;
const grass = [0.56, 0.88, 0.94, 0.87] as const;
const materials: Record<string, SurfaceRates> = {
  asphalt,
  asphaltwet: [0.95, 0.98, 1, 0.9],
  concrete: asphalt,
  brick: asphalt,
  gravel,
  dirtgravel: gravel,
  dirt: [0.63, 0.88, 0.97, 0.91],
  cropfield: [0.71, 0.88, 0.9, 0.8],
  grass,
  grasstall: [0.5, 0.88, 0.91, 0.83],
  grasstall_rustle: [0.5, 0.88, 0.91, 0.76],
  leafs: grass,
  leafsnorustle: grass,
  sand: [0.45, 0.88, 0.85, 0.76],
  snow: [0.5, 0.88, 0.83, 0.73],
  snowwet: [0.45, 0.73, 0.78, 0.66],
  mud_light: [0.42, 0.67, 0.78, 0.69],
  mud_deep: [0.38, 0.58, 0.68, 0.58],
};

export const approximateMaterials = {
  asphalt,
  gravel,
  dirt: materials.dirt,
  cropfield: materials.cropfield,
  sand: materials.sand,
};

export function readMaterialGrid(buffer: ArrayBuffer, names: unknown): MaterialAt | undefined {
  if (!Array.isArray(names) || !names.length || !names.every((name) => typeof name === "string"))
    return;
  const view = new DataView(buffer);
  if (view.byteLength < 8) return;
  const step = view.getFloat32(0, true);
  const cols = view.getUint16(4, true);
  const rows = view.getUint16(6, true);
  if (
    !(step > 0) ||
    !Number.isFinite(step) ||
    !cols ||
    !rows ||
    view.byteLength !== 8 + cols * rows
  )
    return;
  const palette = names.map((name) => {
    const key = name
      .split(".")
      .at(-1)
      ?.toLowerCase()
      .replace(/^physmat_/, "");
    return key && Object.hasOwn(materials, key) ? materials[key] : undefined;
  });
  if (!palette.some(Boolean)) return;
  const grid = new Uint8Array(buffer, 8);
  return ({ x, y }) => {
    const col = Math.floor(x / step);
    const row = Math.floor(y / step);
    if (col < 0 || col >= cols || row < 0 || row >= rows) return;
    return palette[grid[row * cols + col] - 1];
  };
}
