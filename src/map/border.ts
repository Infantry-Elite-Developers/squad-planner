type Pt = [number, number];

const cross = (a: Pt, b: Pt, k: 0 | 1, v: number): Pt => {
  const t = (v - a[k]) / (b[k] - a[k]);
  const p: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  p[k] = v;
  return p;
};

export function fit(border: Pt[], width: number, height: number): Pt[] {
  const sides = [
    [0, 0, 1],
    [0, width, -1],
    [1, 0, 1],
    [1, height, -1],
  ] as const;
  let out = border;
  for (const [k, v, dir] of sides) {
    const ok = (p: Pt) => (p[k] - v) * dir >= 0;
    const next: Pt[] = [];
    out.forEach((p, i) => {
      const q = out[(i + out.length - 1) % out.length];
      if (ok(p) !== ok(q)) next.push(cross(q, p, k, v));
      if (ok(p)) next.push(p);
    });
    out = next;
  }
  return out;
}
