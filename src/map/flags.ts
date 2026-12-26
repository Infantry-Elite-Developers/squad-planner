const INKS = ["#7ee36b", "#c792ff", "#ff9a4d", "#3fd9c8", "#ff7ab8", "#f2efe6"];

export const inkOf = (step: number) => INKS[(step - 1) % INKS.length];

export function ringOf(steps: number[]) {
  const part = 100 / steps.length;
  return `linear-gradient(90deg, ${steps
    .map((s, i) => `${inkOf(s)} ${Math.round(i * part)}% ${Math.round((i + 1) * part)}%`)
    .join(", ")})`;
}

export type Box = { x: number; y: number; w: number; h: number };
export type Sign = { pin: Box; text: Box; rank: number };

const meet = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function readable<T extends Sign>(signs: T[]) {
  const shown = new Set<T>();
  for (const s of [...signs].sort((a, b) => a.rank - b.rank)) {
    const busy = signs.some((o) => o !== s && meet(s.text, o.pin));
    if (!busy && ![...shown].some((o) => meet(s.text, o.text))) shown.add(s);
  }
  return shown;
}
