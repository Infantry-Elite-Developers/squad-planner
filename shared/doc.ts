import * as Y from "yjs";

export type Item = { id: string };
export type Phase = { id: string; name: string };

export type Snap = {
  l: string;
  u: 0 | 1 | 2;
  p: number[];
  t: unknown;
  phases: Phase[];
  objs: Record<string, Item[]>;
  lines: Record<string, Item[]>;
  gn: Record<string, string>;
  gc: Record<string, string>;
  z: Item[];
  hx: Record<string, number>;
  mg: Item[];
  mt: Item[];
  ls: Item[];
};

export type Plan = {
  v: 1;
  m: string;
  l: string;
  u: 0 | 1 | 2;
  p: number[];
  o: Item[];
  d: Item[];
  f?: { n: string; o: Item[]; d: Item[] }[];
  t?: unknown;
  gn?: Record<string, string>;
  gc?: Record<string, string>;
  z?: Item[];
  hx?: Record<string, number>;
  mg?: Item[];
  mt?: Item[];
  ls?: Item[];
};

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

function sync(m: Y.Map<unknown>, next: Record<string, unknown>) {
  for (const k of [...m.keys()]) if (!(k in next)) m.delete(k);
  for (const [k, v] of Object.entries(next)) if (!same(m.get(k), v)) m.set(k, v);
}

const flat = (rec: Record<string, Item[]>) =>
  Object.fromEntries(
    Object.entries(rec).flatMap(([ph, list]) => list.map((o) => [`${ph}:${o.id}`, o])),
  );

const isItem = (v: unknown): v is Item =>
  !!v && typeof v === "object" && typeof (v as Item).id === "string";

const items = (m: Y.Map<unknown>) => [...m.values()].filter(isItem);

function group(m: Y.Map<unknown>) {
  const out: Record<string, Item[]> = {};
  for (const [k, v] of m.entries()) if (isItem(v)) (out[k.slice(0, k.indexOf(":"))] ??= []).push(v);
  return out;
}

const byId = (list: Item[]) => Object.fromEntries(list.map((o) => [o.id, o]));

export function write(doc: Y.Doc, s: Snap, origin?: unknown) {
  doc.transact(() => {
    sync(doc.getMap("meta"), { l: s.l, u: s.u, p: s.p, t: s.t ?? null });
    sync(
      doc.getMap("phases"),
      Object.fromEntries(s.phases.map((p, i) => [p.id, { n: p.name, o: i }])),
    );
    sync(doc.getMap("objs"), flat(s.objs));
    sync(doc.getMap("lines"), flat(s.lines));
    sync(doc.getMap("gn"), s.gn);
    sync(doc.getMap("gc"), s.gc);
    sync(doc.getMap("z"), byId(s.z));
    sync(doc.getMap("hx"), s.hx ?? {});
    sync(doc.getMap("mg"), byId(s.mg ?? []));
    sync(doc.getMap("mt"), byId(s.mt ?? []));
    sync(doc.getMap("ls"), byId(s.ls ?? []));
  }, origin);
}

export function read(doc: Y.Doc): Snap {
  const meta = doc.getMap<unknown>("meta");
  const [l, u, p] = [meta.get("l"), meta.get("u"), meta.get("p")];
  const phases = [...doc.getMap<{ n: string; o: number }>("phases").entries()]
    .filter(([, v]) => typeof v?.n === "string" && typeof v.o === "number")
    .sort(([a, x], [b, y]) => x.o - y.o || (a < b ? -1 : 1))
    .map(([id, v]) => ({ id, name: v.n }));
  return {
    l: typeof l === "string" ? l : "",
    u: u === 1 || u === 2 ? u : 0,
    p: Array.isArray(p) ? p.filter((n) => typeof n === "number") : [],
    t: meta.get("t") ?? null,
    phases: phases.length ? phases : [{ id: "0", name: "" }],
    objs: group(doc.getMap("objs")),
    lines: group(doc.getMap("lines")),
    gn: Object.fromEntries(doc.getMap<string>("gn").entries()),
    gc: Object.fromEntries(doc.getMap<string>("gc").entries()),
    z: items(doc.getMap("z")),
    hx: Object.fromEntries(doc.getMap<number>("hx").entries()),
    mg: items(doc.getMap("mg")),
    mt: items(doc.getMap("mt")),
    ls: items(doc.getMap("ls")),
  };
}

export function fromPlan(p: Plan): Snap {
  const fs = p.f ?? [{ n: "", o: p.o, d: p.d }];
  const ids = fs.map((_, i) => String(i));
  return {
    l: p.l,
    u: p.u,
    p: p.p,
    t: p.t ?? null,
    phases: fs.map((f, i) => ({ id: ids[i], name: f.n })),
    objs: Object.fromEntries(fs.map((f, i) => [ids[i], f.o])),
    lines: Object.fromEntries(fs.map((f, i) => [ids[i], f.d])),
    gn: p.gn ?? {},
    gc: p.gc ?? {},
    z: p.z ?? [],
    hx: p.hx ?? {},
    mg: p.mg ?? [],
    mt: p.mt ?? [],
    ls: p.ls ?? [],
  };
}

export function toPlan(m: string, s: Snap): Plan {
  const first = s.phases[0].id;
  return {
    v: 1,
    m,
    l: s.l,
    u: s.u,
    p: s.p,
    o: s.objs[first] ?? [],
    d: s.lines[first] ?? [],
    f:
      s.phases.length > 1
        ? s.phases.map((ph) => ({ n: ph.name, o: s.objs[ph.id] ?? [], d: s.lines[ph.id] ?? [] }))
        : undefined,
    t: s.t ?? undefined,
    gn: s.gn,
    gc: s.gc,
    z: s.z,
    hx: Object.keys(s.hx ?? {}).length ? s.hx : undefined,
    mg: s.mg?.length ? s.mg : undefined,
    mt: s.mt?.length ? s.mt : undefined,
    ls: s.ls?.length ? s.ls : undefined,
  };
}
