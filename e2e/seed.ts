import { open } from "../server/db.ts";

const db = open(new URL("e2e.db", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"));
const week = Date.now() + 7 * 864e5;
const sid = (id: string, name: string) =>
  db.login({ id, name, avatar: null }, false, true, week, `e2e-${name.toLowerCase()}`, id === "1");
const many = (id: string, name: string) =>
  Array.from({ length: Number(process.argv[2] ?? 1) }, () => sid(id, name));
console.log(JSON.stringify({ a: many("1", "Alpha"), b: many("2", "Bravo") }));
db.close();
