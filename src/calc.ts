import { useCallback, useEffect, useMemo } from "react";
import {
  CLOUD,
  OWN,
  WEAPONS,
  blast,
  own,
  ring,
  scatter,
  solve,
  weapon,
  zone,
  type Fall,
  type Own,
  type Solution,
  type Weapon,
} from "./ballistics";
import { heightAt, useHeights } from "./heights";
import { tr } from "./i18n";
import type { Point } from "./map/coords";
import { usePref } from "./prefs";

export type Mark = { id: string; n: number; x: number; y: number; name: string; hi?: boolean };
type Book = { w: Point | null; t: Mark[] };

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isPt = (v: unknown): v is Point =>
  !!v && typeof v === "object" && num((v as Point).x) && num((v as Point).y);
const isMark = (v: unknown): v is Mark =>
  isPt(v) &&
  typeof (v as Mark).id === "string" &&
  num((v as Mark).n) &&
  typeof (v as Mark).name === "string" &&
  ((v as Mark).hi === undefined || typeof (v as Mark).hi === "boolean");
const isBooks = (v: unknown): v is Record<string, Book> =>
  !!v &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  Object.values(v).every(
    (b: Book) =>
      !!b &&
      typeof b === "object" &&
      (b.w === null || isPt(b.w)) &&
      Array.isArray(b.t) &&
      b.t.every(isMark),
  );
const isGun = (v: unknown): v is string => v === "own" || WEAPONS.some((w) => w.id === v);
const isOwn = (v: unknown): v is Own =>
  !!v &&
  typeof v === "object" &&
  num((v as Own).v) &&
  (v as Own).v > 0 &&
  num((v as Own).gs) &&
  (v as Own).gs > 0 &&
  num((v as Own).moa) &&
  (v as Own).moa >= 0 &&
  ((v as Own).unit === "deg" || (v as Own).unit === "mil");

export const INKS = ["#ff4fd8", "#3ad1ff", "#b4ff39", "#ffd83d", "#ffffff"];
const isInk = (v: unknown): v is string => typeof v === "string" && INKS.includes(v);
const isBool = (v: unknown): v is boolean => typeof v === "boolean";

const EMPTY: Book = { w: null, t: [] };
export const NAME_MAX = 40;

export type Falls = {
  outer: Fall[];
  inner: Fall[];
  cloud: Fall[];
  past: [number, number] | null;
  short: [number, number] | null;
  hurt: Point[];
  graze: Point[];
};

export function arrival(w: Weapon, f?: Falls) {
  const c = f?.cloud ?? [];
  const n = w.salvo ?? 100;
  const part = (k: number) => Math.round((n * k) / (c.length || 1));
  const slope = part(c.filter((p) => !p.ok).length);
  const over = part(c.filter((p) => p.over).length);
  const hit = Math.max(0, n - slope - over);
  const k = (v: number) => (w.salvo ? String(v) : `${v}%`);
  const head = w.salvo
    ? tr("Из {n} ракет у цели {k}.", { n, k: hit })
    : tr("У цели {p}% снарядов.", { p: hit });
  const lines = [
    head,
    !slope
      ? ""
      : (f?.short?.[1] ?? 0) <= 30
        ? tr("Не долетят {k}, упрутся в рельеф прямо у орудия.", { k: k(slope) })
        : tr("Не долетят {k}, упрутся в рельеф в {d} м от орудия.", {
            k: k(slope),
            d: span(f?.short),
          }),
    over ? tr("Перелетят {k}, упадут в {d} м за целью.", { k: k(over), d: span(f?.past) }) : "",
  ];
  return {
    cut: hit < n,
    short: w.salvo ? tr("у цели {k} из {n}", { k: hit, n }) : tr("у цели {p}%", { p: hit }),
    count: w.salvo ? tr("{k} из {n}", { k: hit, n }) : `${hit}%`,
    long: lines.filter(Boolean).join(" "),
  };
}

const STEP = 10;

const span = (r?: [number, number] | null) =>
  !r ? "" : r[0] === r[1] ? String(r[0]) : `${r[0]}–${r[1]}`;

function spread(pts: Fall[], o: Point): [number, number] | null {
  const d = pts.map((p) => Math.hypot(p.x - o.x, p.y - o.y));
  if (!d.length) return null;
  return [Math.floor(Math.min(...d) / STEP) * STEP, Math.ceil(Math.max(...d) / STEP) * STEP];
}

export const arcHint = (high: boolean) =>
  high
    ? tr("Навесом: летит высоко и падает сверху, как мина")
    : tr("Настилом: летит низко, почти прямо в цель");

export function useCalc(mapId: string, width: number, height: number, on: boolean) {
  const [books, setBooks] = usePref<Record<string, Book>>("calc", {}, isBooks);
  const [gun, setGun] = usePref("calcGun", "mortar", isGun);
  const [mine, setOwn] = usePref("calcOwn", OWN, isOwn);
  const [ink, setInk] = usePref("calcInk", INKS[0], isInk);
  const [fold, setFold] = usePref("calcFold", false, isBool);
  const heights = useHeights(mapId, on);
  const book = books[mapId] ?? EMPTY;
  const w = useMemo(() => (gun === "own" ? own(mine) : weapon(gun)), [gun, mine]);

  useEffect(() => {
    document.documentElement.style.setProperty("--sp-calc", ink);
  }, [ink]);

  const edit = useCallback(
    (f: (b: Book) => Book) => setBooks((all) => ({ ...all, [mapId]: f(all[mapId] ?? EMPTY) })),
    [mapId, setBooks],
  );

  const z = useCallback(
    (p: Point) => heightAt(heights, p.x, p.y, width, height),
    [heights, width, height],
  );

  const arc = useCallback((m: Mark) => (w.both ? (m.hi ?? w.high) : w.high), [w]);

  const fire = useCallback(
    (from: Point, to: Point, hi: boolean): Solution =>
      solve(w, { ...from, z: z(from) }, { ...to, z: z(to) }, hi),
    [w, z],
  );

  const shots = useMemo(() => {
    const out = new Map<string, Solution>();
    if (book.w) for (const t of book.t) out.set(t.id, fire(book.w, t, arc(t)));
    return out;
  }, [book, fire, arc]);

  const falls = useMemo(() => {
    const out = new Map<string, Falls>();
    if (!book.w) return out;
    const from = { ...book.w, z: z(book.w) };
    const ground = (x: number, y: number) => z({ x, y });
    for (const t of book.t) {
      const s = shots.get(t.id);
      if (!s) continue;
      const to = { ...t, z: z(t) };
      const outer = scatter(w, s, from, to, ground, ring(1));
      const cloud = scatter(w, s, from, to, ground, CLOUD);
      const down = [...outer, ...cloud].filter((p) => p.ok);
      const shell = w.shell;
      out.set(t.id, {
        outer,
        inner: scatter(w, s, from, to, ground, ring(Math.SQRT1_2)),
        cloud,
        past: spread(
          cloud.filter((p) => p.over),
          t,
        ),
        short: spread(
          cloud.filter((p) => !p.ok),
          book.w,
        ),
        hurt: shell.dmg ? zone(down, blast(shell, 100)) : [],
        graze: shell.dmg ? zone(down, blast(shell, 25)) : [],
      });
    }
    return out;
  }, [book, shots, w, z]);

  return {
    weapon: w,
    own: mine,
    setOwn,
    ink,
    setInk,
    fold,
    setFold,
    heights,
    gun: book.w,
    marks: book.t,
    shots,
    falls,
    fire,
    arc,
    z,
    pick: setGun,
    flip: (id: string) =>
      edit((b) => ({ ...b, t: b.t.map((t) => (t.id === id ? { ...t, hi: !arc(t) } : t)) })),
    place: (p: Point) => edit((b) => ({ ...b, w: p })),
    unplace: () => edit((b) => ({ ...b, w: null })),
    add: (p: Point) => {
      const id = crypto.randomUUID();
      edit((b) => ({
        ...b,
        t: [...b.t, { id, n: Math.max(0, ...b.t.map((t) => t.n)) + 1, ...p, name: "" }],
      }));
      return id;
    },
    move: (id: string, p: Point) =>
      edit((b) => ({ ...b, t: b.t.map((t) => (t.id === id ? { ...t, ...p } : t)) })),
    rename: (id: string, name: string) =>
      edit((b) => ({
        ...b,
        t: b.t.map((t) => (t.id === id ? { ...t, name: name.slice(0, NAME_MAX) } : t)),
      })),
    remove: (id: string) => edit((b) => ({ ...b, t: b.t.filter((t) => t.id !== id) })),
    clear: () => edit((b) => ({ ...b, t: [] })),
  };
}

export type Calc = ReturnType<typeof useCalc>;

export const heightsNote = (calc: Calc) =>
  calc.heights === undefined
    ? tr("Загружаю высоты карты…")
    : calc.heights
      ? tr("С учётом высот")
      : tr("Без высот: для этой карты их нет");
