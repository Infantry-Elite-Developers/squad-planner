import { useEffect, useState } from "react";

const KEY = "sqp:ui";

function read(): Record<string, unknown> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export const readPref = (name: string) => read()[name];
export function writePref(name: string, value: unknown) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [name]: value }));
  } catch {
    return;
  }
}

export const isBool = (v: unknown): v is boolean => typeof v === "boolean";
export const isText = (v: unknown): v is string => typeof v === "string";
export const oneOf =
  <T extends string>(...list: T[]) =>
  (v: unknown): v is T =>
    list.includes(v as T);
export const isWords = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

export function usePref<T>(name: string, initial: T, ok: (v: unknown) => v is T) {
  const [value, setValue] = useState<T>(() => {
    const v = read()[name];
    return ok(v) ? v : initial;
  });
  useEffect(() => writePref(name, value), [name, value]);
  return [value, setValue] as const;
}
