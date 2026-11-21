import type { Shared } from "./save";

export type Tactic = {
  id: string;
  map: string;
  layer: string;
  name: string;
  author: string | null;
  by: string | null;
  created: number;
  updated: number;
};

async function call<T>(url: string, method = "GET", body?: object): Promise<T> {
  const r = await fetch(url, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body && JSON.stringify(body),
  });
  if (r.status === 401) location.reload();
  if (!r.ok) throw new Error(String(r.status));
  return (r.status === 204 ? null : await r.json()) as T;
}

export const listTactics = (map: string) =>
  call<Tactic[]>(`/api/tactics?map=${encodeURIComponent(map)}`);
export const getTactic = (id: string) => call<Tactic & { plan: Shared }>(`/api/tactics/${id}`);
export const addTactic = (name: string, plan: Shared) =>
  call<Tactic>("/api/tactics", "POST", { name, plan });
export const editTactic = (id: string, patch: { name?: string; plan?: Shared }) =>
  call<Tactic>(`/api/tactics/${id}`, "PATCH", patch);
export const delTactic = (id: string) => call<null>(`/api/tactics/${id}`, "DELETE");
