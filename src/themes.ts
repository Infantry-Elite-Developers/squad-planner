import { tr } from "./i18n";
import { oneOf } from "./prefs";

export const THEMES = ["classic", "newyear"] as const;
export type Theme = (typeof THEMES)[number];
export const isTheme = oneOf<Theme>(...THEMES);
export const isPicked = (v: unknown): v is Theme | null => v === null || isTheme(v);
export const seasonTheme = (): Theme =>
  Date.now() < Date.UTC(2027, 0, 15) ? "newyear" : "classic";
export const themeIcon = (t: Theme) => (t === "newyear" ? "/favicon-newyear.svg" : "/favicon.svg");
export const themeName = (t: Theme) => (t === "newyear" ? tr("Новогодняя") : tr("Классическая"));
