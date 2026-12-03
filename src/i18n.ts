import en from "./data/en.json";
import ru from "./data/ru.json";
import uk from "./data/uk.json";

export type Lang = "ru" | "en" | "uk";

const KEY = "sqp:lang";

const read = (): Lang => {
  try {
    const l = localStorage.getItem(KEY);
    if (l === "en" || l === "uk" || l === "ru") return l;
    return navigator.language.toLowerCase().startsWith("uk") ? "uk" : "ru";
  } catch {
    return "ru";
  }
};

export const lang = read();
document.documentElement.lang = lang;
const dicts: Record<Lang, Record<string, string>> = { ru, en, uk };
const dict = dicts[lang];

export const locale = { ru: "ru-RU", en: "en-GB", uk: "uk-UA" }[lang];

export const tr = (s: string, vars: Record<string, string | number> = {}) => {
  let out = dict[s] ?? s;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
};

export const setLang = (l: Lang) => {
  if (l === lang) return;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    return;
  }
  location.reload();
};
