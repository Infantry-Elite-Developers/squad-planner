import { useSyncExternalStore } from "react";

export type Notice = {
  id: string;
  text: string;
  at: number;
  read: boolean;
  ticket?: number;
  desk?: boolean;
};

const KEY = "sqp:notices";
const subs = new Set<() => void>();
let cache: Notice[] | null = null;

function read(): Notice[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v)
      ? v.filter((n) => typeof n?.id === "string" && typeof n?.text === "string")
      : [];
  } catch {
    return cache ?? [];
  }
}

const load = () => (cache ??= read());
const fresh = () => (cache = read());

function save(list: Notice[]) {
  cache = list.slice(0, 30);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    return;
  } finally {
    subs.forEach((f) => f());
  }
}

export function addNotice(n: { text: string; ticket?: number; desk?: boolean }) {
  save([{ id: crypto.randomUUID(), at: Date.now(), read: false, ...n }, ...fresh()]);
}

export function markRead(pick: (n: Notice) => boolean = () => true) {
  const list = fresh();
  if (!list.some((n) => !n.read && pick(n))) return;
  save(list.map((n) => (!n.read && pick(n) ? { ...n, read: true } : n)));
}

window.addEventListener("storage", (e) => {
  if (e.key !== KEY && e.key !== null) return;
  fresh();
  subs.forEach((f) => f());
});

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const useNotices = () => useSyncExternalStore(subscribe, load);
