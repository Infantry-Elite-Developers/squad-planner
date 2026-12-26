type Point = { x: number; y: number };

const BOMB_STEP = 25;

export function bombDrops(a: Point, b: Point, count: number): Point[] {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return Array.from({ length: count }, (_, i) => ({
    x: a.x + ((b.x - a.x) * i * BOMB_STEP) / d,
    y: a.y + ((b.y - a.y) * i * BOMB_STEP) / d,
  }));
}

export function capsule(a: Point, b: Point, r: number): Point[] {
  const turn = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2;
  const cap = (c: Point, from: number) =>
    Array.from({ length: 17 }, (_, i) => {
      const t = from + (Math.PI * i) / 16;
      return { x: c.x + r * Math.cos(t), y: c.y + r * Math.sin(t) };
    });
  return [...cap(b, turn), ...cap(a, turn + Math.PI)];
}
