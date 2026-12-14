export type TileInfo = { minZ: number; maxZ: number; v?: number };

export const tileUrl = (id: string, t: TileInfo) =>
  `/tiles/${id}/{z}/{x}/{y}.webp${t.v ? `?v=${t.v}` : ""}`;
