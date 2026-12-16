import { useEffect, type RefObject } from "react";

export function useDismiss(
  box: RefObject<HTMLElement | null>,
  open: boolean,
  setOpen: (v: boolean) => void,
) {
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => {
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
  }, [box, open, setOpen]);
}
