import { checkReports, type TicketInfo } from "./tactics";

const KEY = "sqp:tickets";
const SEEN = "sqp:ticket-seen";

export type Mine = { id: number; key: string };

function read<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    return;
  }
}

const mine = (): Mine[] =>
  read<Mine[]>(KEY, []).filter((t) => Number.isInteger(t?.id) && typeof t?.key === "string");

export function remember(t: Mine) {
  write(KEY, [t, ...mine().filter((x) => x.id !== t.id)].slice(0, 30));
  write(SEEN, { ...read<Record<string, string>>(SEEN, {}), [t.id]: "open" });
}

export const fetchMine = (): Promise<TicketInfo[]> => checkReports(mine());

export async function changed(): Promise<TicketInfo[]> {
  const list = await fetchMine();
  const seen = read<Record<string, string>>(SEEN, {});
  const fresh = list.filter((t) => seen[t.id] !== undefined && seen[t.id] !== t.status);
  write(SEEN, { ...seen, ...Object.fromEntries(list.map((t) => [t.id, t.status])) });
  return fresh;
}
