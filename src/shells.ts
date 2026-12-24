export type Band = "all" | "most" | "over-half" | "half" | "third" | "quarter" | "few";

const STEPS: [number, Band][] = [
  [0.8, "most"],
  [0.6, "over-half"],
  [0.4, "half"],
  [0.28, "third"],
  [0.18, "quarter"],
  [0.08, "few"],
];

export function band(k: number, n: number): Band | null {
  if (n <= 0 || k <= 0) return null;
  if (k >= n) return "all";
  const r = k / n;
  return STEPS.find(([min]) => r >= min)?.[1] ?? null;
}
