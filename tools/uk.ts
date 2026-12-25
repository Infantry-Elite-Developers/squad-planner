import { readFileSync, writeFileSync } from "node:fs";
import { ukError } from "../shared/uk.ts";

const site = process.argv[2] ?? "https://elite.myftp.org";
const file = new URL("../src/data/uk.json", import.meta.url);
const read = (f: URL) => JSON.parse(readFileSync(f, "utf8")) as Record<string, string>;

const uk = read(file);
const known = new Set([
  ...Object.keys(uk),
  ...Object.keys(read(new URL("../src/data/en.json", import.meta.url))),
]);

const res = await fetch(`${site}/api/uk`);
if (!res.ok) throw new Error(`${site}/api/uk: ${res.status}`);
const edits = Object.entries((await res.json()) as Record<string, string>);

let n = 0;
for (const [key, value] of edits) {
  if (!known.has(key) || ukError(key, value) || uk[key] === value) continue;
  console.log(`${key}\n  было:  ${uk[key] ?? "нет перевода"}\n  стало: ${value}`);
  uk[key] = value;
  n++;
}
writeFileSync(file, JSON.stringify(uk, null, 2) + "\n");
console.log(`Правок на сайте: ${edits.length}, перенесено в uk.json: ${n}`);
