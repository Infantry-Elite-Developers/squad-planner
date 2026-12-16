import { useEffect, useState } from "react";

export type Loss = { id: string; s: "blue" | "red"; k: string; at: number };

export const okLoss = (o: unknown): o is Loss => {
  const l = o as Loss;
  return (
    !!l &&
    typeof l.id === "string" &&
    (l.s === "blue" || l.s === "red") &&
    typeof l.k === "string" &&
    l.k.length <= 100 &&
    Number.isFinite(l.at)
  );
};

let skew = 0;
let asked: Promise<void> | null = null;

export const now = () => Date.now() + skew;

export function syncClock() {
  asked ??= (async () => {
    try {
      const t0 = Date.now();
      const r = await fetch("/api/health", { cache: "no-store" });
      const s = (await r.json()).now;
      if (typeof s === "number") skew = s - (t0 + Date.now()) / 2;
    } catch {
      asked = null;
    }
  })();
  return asked;
}

export function useNow(on: boolean) {
  const [, tick] = useState(0);
  useEffect(() => {
    syncClock().then(() => tick((x) => x + 1));
  }, []);
  useEffect(() => {
    if (!on) return;
    const i = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(i);
  }, [on]);
  return now();
}

export const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
