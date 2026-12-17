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

function load(): Notice[] {
  if (cache) return cache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(v)
      ? v.filter((n) => typeof n?.id === "string" && typeof n?.text === "string")
      : [];
  } catch {
    cache = [];
  }
  return cache;
}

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
  save([{ id: crypto.randomUUID(), at: Date.now(), read: false, ...n }, ...load()]);
}

export function markRead(pick: (n: Notice) => boolean = () => true) {
  const list = load();
  if (!list.some((n) => !n.read && pick(n))) return;
  save(list.map((n) => (!n.read && pick(n) ? { ...n, read: true } : n)));
}

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const useNotices = () => useSyncExternalStore(subscribe, load);
