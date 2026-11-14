export const GRID_STEP = 300;
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export const colLabel = (i: number) => ABC[i] ?? "?";

const keypad = (x: number, y: number, size: number) =>
  (2 - Math.floor(y / size)) * 3 + Math.floor(x / size) + 1;

export function gridRef(x: number, y: number) {
  const col = Math.floor(x / GRID_STEP);
  const row = Math.floor(y / GRID_STEP);
  const cx = x - col * GRID_STEP;
  const cy = y - row * GRID_STEP;
  const sub = GRID_STEP / 3;
  const k1 = keypad(cx, cy, sub);
  const k2 = keypad(cx % sub, cy % sub, sub / 3);
  return `${colLabel(col)}${row + 1}-${k1}-${k2}`;
}
