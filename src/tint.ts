import { useEffect, useState } from "react";

const cache = new Map<string, Promise<string>>();

const bright = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  return Math.max(r, g, b) - Math.min(r, g, b) > 60;
};

export function tint(url: string, color: string) {
  const key = `${url}|${color}`;
  if (!cache.has(key))
    cache.set(
      key,
      fetch(url)
        .then((r) => r.text())
        .then((t) => {
          const out = t.replace(/#[0-9a-fA-F]{6}\b/g, (h) => (bright(h) ? color : h));
          return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(out)}`;
        }),
    );
  return cache.get(key)!;
}

export function useTint(url: string, color?: string) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!color) return;
    let on = true;
    tint(url, color)
      .then((s) => on && setSrc(s))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [url, color]);
  return color && src ? src : url;
}
