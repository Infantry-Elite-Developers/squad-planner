type Box = { x: number; y: number; w: number; h: number };
export type Side = "right" | "left";
export type Tag = { x: number; y: number; w: number; h: number };

export const TAG_GAP = 22;
const PAD = 2;

const boxOf = (t: Tag, side: Side): Box => ({
  x: side === "right" ? t.x + TAG_GAP : t.x - TAG_GAP - t.w,
  y: t.y - t.h / 2,
  w: t.w,
  h: t.h,
});

const meet = (a: Box, b: Box) =>
  a.x < b.x + b.w + PAD && b.x < a.x + a.w + PAD && a.y < b.y + b.h + PAD && b.y < a.y + a.h + PAD;

const shared = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

export function arrange(main: Tag | null, small: Tag[], pins: Box[], view: Box) {
  const taken = [...pins];
  let side: Side = "right";
  if (main) {
    const cost = (s: Side) => {
      const b = boxOf(main, s);
      const out = b.x < view.x || b.x + b.w > view.x + view.w;
      return pins.reduce((sum, p) => sum + shared(b, p), out ? 1e6 : 0);
    };
    if (cost("left") < cost("right")) side = "left";
    taken.push(boxOf(main, side));
  }
  const rest = small.map((t): Side | null => {
    const free = (["right", "left"] as const).find((s) => !taken.some((b) => meet(boxOf(t, s), b)));
    if (free) taken.push(boxOf(t, free));
    return free ?? null;
  });
  return { main: side, rest };
}
