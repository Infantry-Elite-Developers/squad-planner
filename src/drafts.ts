import { planKey } from "./phases";
import { mainCode, type Saved, type Shared } from "./save";
import { MAPS } from "./map/maps";
import { only, okGun, okMark } from "./valid";

export type Draft = { time: number; plan: Shared };
const key = (owner: string, map: string) => "sqp:draft:" + owner + ":" + map;

export function readDrafts(owner: string) {
  const drafts: Draft[] = [];
  for (const map of MAPS) {
    try {
      const raw = localStorage.getItem(key(owner, map.id));
      if (!raw) continue;
      const d = JSON.parse(raw);
      if (d?.plan?.v === 1 && d.plan.m === map.id && Number.isFinite(d.time)) drafts.push(d);
    } catch {
      continue;
    }
  }
  return drafts.sort((a, b) => b.time - a.time);
}

export function storeDraft(owner: string, plan: Shared) {
  try {
    localStorage.setItem(key(owner, plan.m), JSON.stringify({ time: Date.now(), plan }));
    return true;
  } catch {
    return false;
  }
}

export function draftBook(owner: string, map: string): Pick<Shared, "mg" | "mt"> {
  try {
    const plan = JSON.parse(localStorage.getItem(key(owner, map)) ?? "null")?.plan;
    const mg = only(plan?.mg, okGun),
      mt = only(plan?.mt, okMark);
    return { mg: mg.length ? mg : undefined, mt: mt.length ? mt : undefined };
  } catch {
    return {};
  }
}

export function removeDraft(owner: string, map: string) {
  try {
    localStorage.removeItem(key(owner, map));
    return true;
  } catch {
    return false;
  }
}

export function readNotebook(owner: string, init: Saved | null) {
  try {
    const raw = sessionStorage.getItem("sqp:notebook:" + owner);
    const navigation = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    if (raw && (navigation?.type === "reload" || navigation?.type === "back_forward")) {
      const parsed = JSON.parse(raw);
      const guns = Object.fromEntries(MAPS.map(({ id }) => [id, only(parsed.guns?.[id], okGun)]));
      const marks = Object.fromEntries(
        MAPS.map(({ id }) => [id, only(parsed.marks?.[id], okMark)]),
      );
      return { guns, marks };
    }
    if (!init?.guns && !init?.marks && !localStorage.getItem("sqp:v1")) return null;
  } catch {
    return { guns: {}, marks: {} };
  }
  return { guns: {}, marks: {} };
}

export function migrateNotebooks(owner: string, init: Saved | null) {
  if (!init || init.notebooksMigrated) return;
  for (const { id } of MAPS) {
    const mg = init.guns?.[id],
      mt = init.marks?.[id];
    if (!mg?.length && !mt?.length) continue;
    const active = id === init.mapId;
    if (localStorage.getItem(key(owner, id))) continue;
    const phases = init.phases?.[id];
    const plan: Shared = {
      v: 1,
      m: id,
      l: active ? init.layerId : "",
      u: active ? mainCode(init.us) : 2,
      p: active ? init.picked : [],
      o: init.plans[id] ?? [],
      d: init.lines[id] ?? [],
      z: init.zones?.[id],
      mg,
      mt,
      gn: init.gnames?.[id],
      gc: init.gcols?.[id],
      t: active ? init.teams : undefined,
      hx: active ? init.own : undefined,
      f: phases?.map((phase) => {
        const k = planKey(id, phase.id);
        return { n: phase.name, o: init.plans[k] ?? [], d: init.lines[k] ?? [] };
      }),
    };
    if (!storeDraft(owner, plan)) throw new Error("storage");
  }
}
