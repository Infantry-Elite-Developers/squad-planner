export type Frame = { data: Uint8ClampedArray; width: number; height: number };
export type Box = { x: number; y: number; w: number; h: number };
export type Gray = { v: Float32Array; w: number; h: number };
export type Layer = { map: string; layer: string | null };
