import { open } from "../server/db.ts";

const db = open(
  new URL("e2e.db", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"),
);
const week = Date.now() + 7 * 864e5;
const sid = (id: string, name: string) =>
  db.login({ id, name, avatar: null }, false, true, week, `e2e-${name.toLowerCase()}`);
console.log(JSON.stringify({ a: sid("1", "Alpha"), b: sid("2", "Bravo") }));
db.close();
