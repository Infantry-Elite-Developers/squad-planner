import { useSyncExternalStore } from "react";
import { SHA } from "./build";

let stale = false;
let busy = false;
let asked = Date.now();
const EVERY = 10 * 60 * 1000;
const subs = new Set<() => void>();

export function checkUpdate() {
  if (!SHA || stale || busy) return;
  busy = true;
  asked = Date.now();
  fetch("/version.json", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((v: { sha?: unknown } | null) => {
      if (typeof v?.sha !== "string" || !v.sha || v.sha === SHA) return;
      stale = true;
      subs.forEach((f) => f());
    })
    .catch(() => undefined)
    .finally(() => {
      busy = false;
    });
}

window.addEventListener("vite:preloadError", checkUpdate);

const look = () => {
  if (!document.hidden && Date.now() - asked >= EVERY) checkUpdate();
};
document.addEventListener("visibilitychange", look);
setInterval(look, 60 * 1000);

const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const useStale = () => useSyncExternalStore(sub, () => stale);
