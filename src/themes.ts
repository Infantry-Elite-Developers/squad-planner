import { tr } from "./i18n";
import { oneOf, writePref } from "./prefs";

export const THEMES = ["classic", "newyear", "chinchilla"] as const;
export type Theme = (typeof THEMES)[number];
export const isTheme = oneOf<Theme>(...THEMES);
export const isPicked = (v: unknown): v is Theme | null => v === null || isTheme(v);
export const seasonTheme = (): Theme =>
  Date.now() < Date.UTC(2027, 0, 15) ? "newyear" : "classic";
const ICONS: Record<Theme, string> = {
  classic: "/favicon.svg",
  newyear: "/favicon-newyear.svg",
  chinchilla: "/favicon-chinchilla.svg",
};
const NAMES: Record<Theme, string> = {
  classic: tr("Классическая"),
  newyear: tr("Новогодняя"),
  chinchilla: "Chin Chilla",
};
export const themeIcon = (t: Theme) => ICONS[t];
export const themeName = (t: Theme) => NAMES[t];
export function themeFromLink() {
  const url = new URL(location.href);
  const t = url.searchParams.get("theme");
  if (t === null) return;
  if (isTheme(t)) writePref("theme", t);
  url.searchParams.delete("theme");
  history.replaceState(null, "", url);
}
