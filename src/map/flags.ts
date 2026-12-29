const INKS = [
  "#7ee36b",
  "#c792ff",
  "#ff9a4d",
  "#3fd9c8",
  "#ff7ab8",
  "#f2efe6",
  "#7fb0ff",
  "#a9b86c",
];

export const inkOf = (step: number) => INKS[(step - 1) % INKS.length];

export function ringOf(steps: number[]) {
  const part = 100 / steps.length;
  return `linear-gradient(90deg, ${steps
    .map((s, i) => `${inkOf(s)} ${Math.round(i * part)}% ${Math.round((i + 1) * part)}%`)
    .join(", ")})`;
}

const LANES = [
  "#ff5d5d",
  "#4c8dff",
  "#3ccf6e",
  "#e6b422",
  "#d264e0",
  "#2fc4d6",
  "#ff8a3c",
  "#a3a9ff",
];

export const laneInk = (lane: number) => LANES[lane % LANES.length];
export const laneName = (lane: number) => String.fromCharCode(65 + lane);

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

const LAP = 4;
const REACH = 26;

export function spread(signs: Sign[]) {
  const off = signs.map(() => ({ x: 0, y: 0 }));
  const free = signs.map((s) => (s.rank > 0 ? 1 : 0));
  for (let turn = 0, moved = true; moved && turn < 60; turn++) {
    moved = false;
    signs.forEach(({ pin: a }, i) => {
      for (let j = i + 1; j < signs.length; j++) {
        const b = signs[j].pin;
        const parts = free[i] + free[j];
        if (!parts) continue;
        const dx = b.x + b.w / 2 + off[j].x - (a.x + a.w / 2 + off[i].x);
        const dy = b.y + b.h / 2 + off[j].y - (a.y + a.h / 2 + off[i].y);
        const lapX = (a.w + b.w) / 2 - LAP - Math.abs(dx);
        const lapY = (a.h + b.h) / 2 - LAP - Math.abs(dy);
        if (lapX < 0.5 || lapY < 0.5) continue;
        moved = true;
        const axis = lapX <= lapY ? "x" : "y";
        const push = (axis === "x" ? lapX : lapY) * ((axis === "x" ? dx : dy) < 0 ? -1 : 1);
        off[i][axis] -= (push * free[i]) / parts;
        off[j][axis] += (push * free[j]) / parts;
      }
    });
    for (const o of off) {
      const far = Math.hypot(o.x, o.y) / REACH;
      if (far > 1) {
        o.x /= far;
        o.y /= far;
      }
    }
  }
  return off;
}
