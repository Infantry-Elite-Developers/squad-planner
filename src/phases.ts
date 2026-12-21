import { tr } from "./i18n";
export type Phase = { id: string; name: string };

export const FIRST: Phase[] = [{ id: "0", name: "" }];
export const MAX_PHASES = 9;

export const planKey = (mapId: string, ph: string) => (ph === "0" ? mapId : `${mapId}~${ph}`);
export const onMap = (key: string, mapId: string) => key === mapId || key.startsWith(`${mapId}~`);

export const phaseName = (list: Phase[], id: string) => {
  const i = list.findIndex((p) => p.id === id);
  return list[i]?.name || tr("Фаза {n}", { n: i + 1 });
};

export const dropPhases = <T>(rec: Record<string, T>, mapId: string) => {
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(rec)) if (!k.startsWith(`${mapId}~`)) out[k] = v;
  return out;
};
