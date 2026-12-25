export const UK_MAX = 1000;

const vars = (s: string) =>
  [...s.matchAll(/\{(\w+)\}/g)]
    .map((m) => m[0])
    .sort()
    .join(" ");

export function ukError(key: string, value: string): "vars" | "html" | null {
  if (/[<>]/.test(value)) return "html";
  return vars(key) === vars(value) ? null : "vars";
}
