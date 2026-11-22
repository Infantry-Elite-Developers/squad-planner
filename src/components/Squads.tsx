import { useState } from "react";
import { tr } from "../i18n";
import type { Drawing } from "../drawings";
import { SQUAD_COLORS, type Placed } from "../objects";

type Props = {
  nums: number[];
  names: Record<number, string>;
  colors: Record<number, string>;
  objects: Placed[];
  lines: Drawing[];
  active: number | null;
  onActive: (n: number | null) => void;
  onAdd: () => void;
  onRename: (n: number, name: string) => void;
  onColor: (n: number, color: string) => void;
  onRemove: (n: number) => void;
  onSelect: (n: number) => void;
};

export default function Squads({
  nums,
  names,
  colors,
  objects,
  lines,
  active,
  onActive,
  onAdd,
  onRename,
  onColor,
  onRemove,
  onSelect,
}: Props) {
  const [open, setOpen] = useState(false);
  const count = (n: number) =>
    objects.filter((o) => o.g === n).length + lines.filter((d) => d.g === n).length;

  return (
    <section>
      <button className="sqd-chip" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span
          className={active ? "sqd-n" : "sqd-n none"}
          style={{ background: active ? colors[active] : undefined }}
        >
          {active}
        </span>
        <span className="grow">
          {active ? names[active] || tr("Отряд {n}", { n: active }) : tr("Без отряда")}
        </span>
        {active ? <span className="muted">{count(active)}</span> : null}
        <svg className={open ? "up" : undefined} viewBox="0 0 10 6">
          <path d="M1 1l4 4 4-4" />
        </svg>
      </button>
      {open && (
        <>
          <div className="squads">
            {nums.map((n) => (
              <button
                key={n}
                className={n === active ? "sqd active" : "sqd"}
                title={n === active ? tr("Снять выбор отряда") : tr("Ставить за этот отряд")}
                onClick={() => onActive(n === active ? null : n)}
              >
                <span className="sqd-n" style={{ background: colors[n] }}>
                  {n}
                </span>
                <span className="grow">{names[n] || tr("Отряд {n}", { n })}</span>
                <span className="muted">{count(n)}</span>
              </button>
            ))}
            <button className="sqd add" disabled={nums.length >= 9} onClick={onAdd}>
              {tr("+ Отряд")}
            </button>
          </div>
          {active ? (
            <>
            <div className="sqd-edit">
              <input
                value={names[active] ?? ""}
                maxLength={24}
                placeholder={tr("Отряд {n}", { n: active })}
                onChange={(e) => onRename(active, e.target.value)}
              />
              <button title={tr("Выделить отряд на карте")} onClick={() => onSelect(active)}>
                ◎
              </button>
              <button title={tr("Удалить отряд (значки останутся)")} onClick={() => onRemove(active)}>
                ×
              </button>
            </div>
            <div className="sqd-cols">
              {SQUAD_COLORS.map((c) => (
                <button
                  key={c}
                  className={c === colors[active] ? "sqd-col on" : "sqd-col"}
                  style={{ background: c }}
                  title={tr("Цвет отряда")}
                  onClick={() => onColor(active, c)}
                />
              ))}
              <input
                type="color"
                title={tr("Свой цвет")}
                value={colors[active]}
                onChange={(e) => onColor(active, e.target.value)}
              />
            </div>
            </>
          ) : null}
          <p className="muted" style={{ marginTop: 6 }}>
            {active
              ? tr("Значки и линии ставятся за отряд {n}", { n: active })
              : tr("Выбери отряд, чтобы ставить за него технику и линии")}
          </p>
        </>
      )}
    </section>
  );
}
