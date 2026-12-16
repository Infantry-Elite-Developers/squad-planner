const COLORS = [
  "#ffd166",
  "#3ddc97",
  "#c77dff",
  "#4cc9f0",
  "#ff7a59",
  "#f72585",
  "#f5f5f5",
  "#9ef01a",
];

const hash = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function colors(ids: Iterable<string>) {
  const out = new Map<string, string>();
  const used = new Set<number>();
  for (const id of [...new Set(ids)].sort()) {
    let i = hash(id) % COLORS.length;
    for (let k = 0; k < COLORS.length && used.has(i); k++) i = (i + 1) % COLORS.length;
    used.add(i);
    out.set(id, COLORS[i]);
  }
  return out;
}

let taken = new Map<string, string>();

export const share = (ids: Iterable<string>) => {
  taken = colors(ids);
};

export const color = (id: string) => taken.get(id) ?? COLORS[hash(id) % COLORS.length];
