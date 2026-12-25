import type { Zones } from "./shapes";

const files = import.meta.glob<{ default: Zones }>("../data/zones/*.json");

export async function loadZones(map: string): Promise<Zones> {
  const f = files[`../data/zones/${map}.json`];
  return f ? (await f()).default : {};
}
