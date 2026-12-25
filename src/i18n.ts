import en from "./data/en.json";
import ru from "./data/ru.json";
import uk from "./data/uk.json";

export type Lang = "ru" | "en" | "uk";

const KEY = "sqp:lang";

const saved = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

const read = (): Lang => {
  if (document.getElementById("overlay-root"))
    return localStorage.getItem("sqp:overlay-language") === "en" ? "en" : "ru";
  const l = saved();
  if (l === "en" || l === "uk" || l === "ru") return l;
  for (const x of navigator.languages?.length ? navigator.languages : [navigator.language]) {
    const c = x.toLowerCase().slice(0, 2);
    if (c === "uk") return "uk";
    if (c === "ru" || c === "be" || c === "kk") return "ru";
    if (c === "en") return "en";
  }
  return "en";
};

export const lang = read();
document.documentElement.lang = lang;
type Dict = Record<string, string>;
export const dicts: { ru: Dict; en: Dict; ukFile: Dict } = { ru, en, ukFile: uk };

const EDITS = "sqp:uk";

const ukEdits = async (): Promise<Dict> => {
  try {
    const r = await fetch("/api/uk", { signal: AbortSignal.timeout(1500) });
    if (!r.ok) throw new Error(String(r.status));
    const text = await r.text();
    const edits = JSON.parse(text) as Dict;
    try {
      localStorage.setItem(EDITS, text);
    } catch {
      return edits;
    }
    return edits;
  } catch {
    try {
      return JSON.parse(localStorage.getItem(EDITS) ?? "{}") as Dict;
    } catch {
      return {};
    }
  }
};

const dict: Dict = lang === "uk" ? { ...uk, ...(await ukEdits()) } : dicts[lang];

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
