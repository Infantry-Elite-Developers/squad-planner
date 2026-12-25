import { useSyncExternalStore } from "react";

type Sim = {
  t: number | null;
  playing: boolean;
  rate: number;
  max: number;
  mount: boolean;
  mapK: number;
};
let st: Sim = {
  t: null,
  playing: false,
  rate: 1,
  max: 0,
  mount: true,
  mapK: 1,
};
const subs = new Set<() => void>();
const emit = (next: Partial<Sim>) => {
  st = { ...st, ...next };
  subs.forEach((f) => f());
};
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const useSim = () => useSyncExternalStore(sub, () => st);

let raf = 0;
let last = 0;
const FRAME = 0.25;

const tick = (now: number) => {
  const dt = Math.min((now - last) / 1000, FRAME);
  last = now;
  const t = Math.min((st.t ?? 0) + dt * st.rate, st.max);
  const on = t < st.max;
  emit({ t, playing: on });
  if (on) raf = requestAnimationFrame(tick);
};

export const play = (max: number) => {
  if (!max) return;
  cancelAnimationFrame(raf);
  const t = st.t === null || st.t >= max ? 0 : st.t;
  emit({ t, max, playing: true });
  last = performance.now();
  raf = requestAnimationFrame(tick);
};

export const pause = () => {
  cancelAnimationFrame(raf);
  emit({ playing: false });
};

export const stop = () => {
  cancelAnimationFrame(raf);
  emit({ t: null, playing: false });
};

export const seek = (t: number, max: number) => emit({ t, max });
export const setMax = (max: number) => {
  if (st.max !== max) emit({ max });
};
export const setRate = (rate: number) => emit({ rate });
export const setMount = (mount: boolean) => emit({ mount });
export const setMapK = (mapK: number) => emit({ mapK });
