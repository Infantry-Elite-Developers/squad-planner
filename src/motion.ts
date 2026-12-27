import { useEffect, useRef, useState } from "react";

export const CALM = matchMedia("(prefers-reduced-motion: reduce)");

const ease = (k: number) => 1 - (1 - k) ** 3;

export function useGlide(to: number[], ms: number, draw: (now: number[]) => void, redo: unknown) {
  const now = useRef<number[] | null>(null);
  const paint = useRef(draw);
  useEffect(() => {
    paint.current = draw;
  });
  const goal = to.join();
  useEffect(() => {
    const end = goal.split(",").map(Number);
    const from = now.current ?? [end[0], ...end.slice(1).map(() => 0)];
    const span = CALM.matches || from.join() === goal ? 0 : ms;
    const start = performance.now();
    let frame = 0;
    const step = (t: number) => {
      const k = span ? Math.min(1, Math.max(0, (t - start) / span)) : 1;
      now.current = from.map((v, i) => v + (end[i] - v) * ease(k));
      paint.current(now.current);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    step(start);
    return () => cancelAnimationFrame(frame);
  }, [goal, ms, redo]);
}

export function useLinger<T>(now: Map<number, T>, ms: number) {
  const [prev, setPrev] = useState(now);
  const [left, setLeft] = useState<Map<number, T>>(() => new Map());
  if (prev !== now) {
    setPrev(now);
    setLeft(new Map([...left, ...prev].filter(([k]) => !now.has(k))));
  }
  useEffect(() => {
    if (!left.size) return;
    const timer = setTimeout(() => setLeft(new Map()), ms);
    return () => clearTimeout(timer);
  }, [left, ms]);
  return [
    ...[...now].map(([key, item]) => ({ key, item, on: true })),
    ...[...left].filter(([k]) => !now.has(k)).map(([key, item]) => ({ key, item, on: false })),
  ].sort((a, b) => a.key - b.key);
}
