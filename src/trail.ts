import { useEffect, useRef } from "react";

const MAX = 20;
const items: { at: number; text: string; n: number }[] = [];

export function note(text: string) {
  const t = text.replace(/\s+/g, " ").trim().slice(0, 120);
  const last = items[items.length - 1];
  if (last?.text === t) {
    last.n++;
    last.at = Date.now();
    return;
  }
  items.push({ at: Date.now(), text: t, n: 1 });
  if (items.length > MAX) items.shift();
}

const ago = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `-${s}с`;
  const m = Math.floor(s / 60);
  if (m < 60) return `-${m}м${String(s % 60).padStart(2, "0")}с`;
  return `-${Math.floor(m / 60)}ч${m % 60}м`;
};

export const trail = (now = Date.now()) =>
  items.map(
    (e) =>
      `${ago(now - e.at).padStart(7)}  ${e.text}${e.n > 1 ? ` ×${e.n}` : ""}`,
  );

const label = (el: Element) =>
  (
    el.getAttribute("aria-label") ||
    el.getAttribute("title") ||
    (el as HTMLElement).innerText ||
    ""
  )
    .split("\n")[0]
    .slice(0, 50);

const editable = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

const CLICKABLE =
  "button, a, [role=button], summary, input[type=checkbox], input[type=radio]";

export function track() {
  note(
    /^#[sp]=/.test(location.hash)
      ? "открыл сайт по ссылке на план"
      : "открыл сайт",
  );
  addEventListener(
    "click",
    (e) => {
      const el = (e.target as Element | null)?.closest?.(CLICKABLE);
      const t = el && label(el).trim();
      if (t) note(`нажал «${t}»`);
    },
    true,
  );
  addEventListener(
    "keydown",
    (e) => {
      if (e.repeat || ["Control", "Shift", "Alt", "Meta"].includes(e.key))
        return;
      const combo = e.ctrlKey || e.metaKey || e.altKey;
      const plain = e.key !== "Enter" && e.key !== "Escape";
      if (editable(e.target) && !combo && plain) return;
      const key =
        e.key === " "
          ? "Space"
          : e.key.length === 1
            ? e.key.toUpperCase()
            : e.key;
      const mods = [
        e.ctrlKey && "Ctrl",
        e.metaKey && "Cmd",
        e.altKey && "Alt",
        combo && e.shiftKey && "Shift",
      ];
      note(`клавиша ${[...mods, key].filter(Boolean).join("+")}`);
    },
    true,
  );
}

export function useTrail(state: Record<string, string | number>) {
  const prev = useRef<Record<string, string | number> | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = state;
    if (!p) return;
    for (const [k, v] of Object.entries(state))
      if (p[k] !== v) note(`${k}: ${p[k]} → ${v}`);
  });
}
