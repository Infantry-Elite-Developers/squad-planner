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

export function pointFromGrid(value: string) {
  const match = /^([A-Z])\s*(\d{1,2})(?:\s*[-– ]\s*([1-9]))?(?:\s*[-– ]\s*([1-9]))?$/i.exec(
    value.trim(),
  );
  if (!match || Number(match[2]) < 1) return;
  let x = ABC.indexOf(match[1].toUpperCase()) * GRID_STEP;
  let y = (Number(match[2]) - 1) * GRID_STEP;
  let size = GRID_STEP;
  for (const digit of match.slice(3).filter(Boolean)) {
    size /= 3;
    const key = Number(digit) - 1;
    x += (key % 3) * size;
    y += (2 - Math.floor(key / 3)) * size;
  }
  return { x: x + size / 2, y: y + size / 2 };
}
