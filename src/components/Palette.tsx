import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { tr } from "../i18n";
import { GROUPS, OBJECTS, SIDES, iconUrl, type Side } from "../objects";
import { isWords, usePref } from "../prefs";

type Props = {
  side: Side;
  selected: string | null;
  recent: string[];
  onSide: (side: Side) => void;
  onSelect: (type: string) => void;
};

const PICK = SIDES.filter((s) => s.id === "blue" || s.id === "red");
const SHOWN = OBJECTS.filter((o) => GROUPS.some((g) => g.id === o.group));
const PATIENCE = 4000;
const ready = new Set<Side>();
const loads = new Map<Side, Promise<unknown>>();
const preload = (side: Side) => {
  if (!loads.has(side))
    loads.set(
      side,
      Promise.race([
        Promise.all(
          SHOWN.map((o) => {
            const img = new Image();
            img.src = iconUrl(o.id, side);
            return img.decode().catch(() => undefined);
          }),
        ),
        new Promise((done) => setTimeout(done, PATIENCE)),
      ]),
    );
  return loads.get(side)!;
};

export default function Palette({ side, selected, recent, onSide, onSelect }: Props) {
  const [shut, setShut] = usePref("groups", [] as string[], isWords);
  const [peek, setPeek] = useState<{ name: string; x: number; y: number } | null>(null);
  const wait = useRef(0);
  const [loaded, setLoaded] = useState(() => [...ready]);

  const show = (name: string, el: Element, delay: number) => {
    clearTimeout(wait.current);
    const r = el.getBoundingClientRect();
    const x = Math.min(Math.max(r.left + r.width / 2, 100), innerWidth - 100);
    wait.current = window.setTimeout(() => setPeek({ name, x, y: r.top }), delay);
  };
  const hide = () => {
    clearTimeout(wait.current);
    setPeek(null);
  };

  useEffect(() => () => clearTimeout(wait.current), []);
  useEffect(() => {
    let live = true;
    const load = (s: Side) =>
      preload(s).then(() => {
        ready.add(s);
        if (live) setLoaded((l) => (l.includes(s) ? l : [...l, s]));
      });
    void load(side).then(() => PICK.forEach((s) => void load(s.id)));
    return () => {
      live = false;
    };
  }, [side]);
  useEffect(() => {
    if (!peek) return;
    const off = () => {
      clearTimeout(wait.current);
      setPeek(null);
    };
    addEventListener("scroll", off, true);
    return () => removeEventListener("scroll", off, true);
  }, [peek]);

  const tile = (o: (typeof OBJECTS)[number]) => (
    <button
      key={o.id}
      className={o.id === selected ? "obj active" : "obj"}
      onClick={() => onSelect(o.id)}
      onPointerEnter={(e: PointerEvent) =>
        e.pointerType === "mouse" && show(o.name, e.currentTarget, 0)
      }
      onPointerDown={(e: PointerEvent) =>
        e.pointerType !== "mouse" && show(o.name, e.currentTarget, 150)
      }
      onPointerUp={(e: PointerEvent) => e.pointerType !== "mouse" && hide()}
      onPointerLeave={hide}
      onPointerCancel={hide}
      onFocus={(e) => e.currentTarget.matches(":focus-visible") && show(o.name, e.currentTarget, 0)}
      onBlur={hide}
    >
      <img src={iconUrl(o.id, side)} alt={o.name} fetchPriority="low" />
    </button>
  );
  const fold = (id: string) =>
    setShut((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const last = recent.flatMap((id) => OBJECTS.filter((o) => o.id === id));

  return (
    <section className={loaded.includes(side) ? "library" : "library loading"}>
      <div className="sides">
        {PICK.map((s) => (
          <button
            key={s.id}
            className={`side ${s.id}${s.id === side ? " active" : ""}`}
            onClick={() => onSide(s.id)}
          >
            <i style={{ background: s.color }} />
            {s.name}
          </button>
        ))}
      </div>
      {last.length > 0 && (
        <div className="recent">
          <div className="lib-h">
            <span>{tr("Недавние")}</span>
            <i />
          </div>
          <div className="icon-grid">{last.map(tile)}</div>
        </div>
      )}
      {GROUPS.map((g) => {
        const items = OBJECTS.filter((o) => o.group === g.id);
        if (!items.length) return null;
        const closed = shut.includes(g.id);
        return (
          <div key={g.id}>
            <button
              className={closed ? "lib-h closed" : "lib-h"}
              aria-expanded={!closed}
              onClick={() => fold(g.id)}
            >
              <svg viewBox="0 0 10 6">
                <path d="M1 1l4 4 4-4" />
              </svg>
              <span>{g.name}</span>
              <i />
              <span className="muted">{items.length}</span>
            </button>
            {!closed && <div className="icon-grid">{items.map(tile)}</div>}
          </div>
        );
      })}
      {peek &&
        createPortal(
          <div className="lib-peek" role="tooltip" style={{ left: peek.x, top: peek.y }}>
            {peek.name}
          </div>,
          document.body,
        )}
    </section>
  );
}
