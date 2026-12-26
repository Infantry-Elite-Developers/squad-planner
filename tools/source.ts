import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const folder = process.env.GAME_DATA
  ? pathToFileURL(process.env.GAME_DATA.replace(/[\\/]*$/, "/"))
  : new URL("../node_modules/.cache/game/", import.meta.url);

export const read = <T>(name: string) =>
  JSON.parse(readFileSync(new URL(`${name}.json`, folder), "utf8")) as T;

export async function load<T>(id: string): Promise<T | null> {
  return existsSync(new URL(`${id}.json`, folder)) ? read<T>(id) : null;
}
