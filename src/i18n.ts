import en from "./data/en.json";
import ru from "./data/ru.json";

export type Lang = "ru" | "en";

const KEY = "sqp:lang";

const read = (): Lang => {
  try {
    return localStorage.getItem(KEY) === "en" ? "en" : "ru";
  } catch {
    return "ru";
  }
};

export const lang = read();
document.documentElement.lang = lang;
const dict: Record<string, string> = lang === "en" ? en : ru;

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
