export type Ping = { x: number; y: number; color: string; ph: string; t: number };

const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);

export const hex = (v: unknown) => typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v);

export const okPing = (v: unknown): v is Ping => {
  const p = v as Ping;
  return !!p && num(p.x) && num(p.y) && num(p.t) && hex(p.color) && typeof p.ph === "string";
};
