import { useEffect, type RefObject } from "react";

export function useDismiss(
  box: RefObject<HTMLElement | null>,
  open: boolean,
  setOpen: (v: boolean) => void,
  keep?: string,
) {
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => {
      const t = e.target as Element | null;
      if (keep && t?.closest?.(keep)) return;
      if (
        e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", out, true);
    document.addEventListener("keydown", out);
    return () => {
      document.removeEventListener("pointerdown", out, true);
      document.removeEventListener("keydown", out);
    };
  }, [box, open, setOpen, keep]);
}

export function useEscape(close: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);
}
