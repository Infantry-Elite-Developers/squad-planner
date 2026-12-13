import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../../", import.meta.url);

const files = (dir: string): URL[] =>
  readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? files(`${dir}${e.name}/`)
      : /\.tsx?$/.test(e.name)
        ? [new URL(`${dir}${e.name}`, root)]
        : [],
  );

test("every interface string has an english translation", () => {
  const en = JSON.parse(
    readFileSync(new URL("src/data/en.json", root), "utf8"),
  ) as Record<string, string>;
  const missing = new Set<string>();
  for (const f of [...files("src/"), ...files("shared/")])
    for (const m of readFileSync(f, "utf8").matchAll(
      /\btr\(\s*"((?:[^"\\]|\\.)*)"/g,
    ))
      if (!(JSON.parse(`"${m[1]}"`) in en)) missing.add(m[1]);
  assert.deepEqual([...missing], []);
});

test("translations keep every placeholder of the original string", () => {
  const vars = (s: string) =>
    [...s.matchAll(/\{(\w+)\}/g)]
      .map((m) => m[1])
      .sort()
      .join();
  const bad: string[] = [];
  for (const name of ["en", "uk"]) {
    const dict = JSON.parse(
      readFileSync(new URL(`src/data/${name}.json`, root), "utf8"),
    ) as Record<string, string>;
    for (const [k, v] of Object.entries(dict))
      if (vars(k) !== vars(v)) bad.push(`${name}: ${k}`);
  }
  assert.deepEqual(bad, []);
});

test("russian and ukrainian vehicle names say mrap, not jeep", () => {
  const sources = [
    ...files("src/"),
    new URL("src/data/uk.json", root),
    new URL("src/data/ru.json", root),
  ];
  const jeep = sources.filter((f) =>
    /джип|джіп/i.test(readFileSync(f, "utf8")),
  );
  assert.deepEqual(jeep, []);
});
