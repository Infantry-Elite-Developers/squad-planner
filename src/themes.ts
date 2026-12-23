import { tr } from "./i18n";
import { oneOf } from "./prefs";

export const THEMES = ["classic", "newyear"] as const;
export type Theme = (typeof THEMES)[number];
export const isTheme = oneOf<Theme>(...THEMES);
export const themeName = (t: Theme) => (t === "newyear" ? tr("Новогодняя") : tr("Классическая"));
