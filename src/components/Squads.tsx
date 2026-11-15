import type { Drawing } from "../drawings";
import { MIXED_COLOR, groupColor, sideInfo, type Placed } from "../objects";

type Props = {
  nums: number[];
  names: Record<number, string>;
  objects: Placed[];
  lines: Drawing[];
  active: number | null;
  onActive: (n: number | null) => void;
  onAdd: () => void;
  onRename: (n: number, name: string) => void;
  onRemove: (n: number) => void;
  onSelect: (n: number) => void;
};

const GREY = "#4a5060";

export default function Squads({
  nums,
  names,
  objects,
  lines,
  active,
  onActive,
  onAdd,
  onRename,
  onRemove,
  onSelect,
}: Props) {
  const color = (n: number) => {
    const ms = objects.filter((o) => o.g === n);
    if (ms.length) return groupColor(ms);
    const ls = lines.filter((d) => d.g === n);
    if (!ls.length) return GREY;
    return ls.every((d) => d.side === ls[0].side) ? sideInfo(ls[0].side).color : MIXED_COLOR;
  };
  const count = (n: number) =>
    objects.filter((o) => o.g === n).length + lines.filter((d) => d.g === n).length;

  return (
    <section>
      <h3>Отряды</h3>
      <div className="squads">
        {nums.map((n) => (
          <button
            key={n}
            className={n === active ? "sqd active" : "sqd"}
            title={n === active ? "Снять выбор отряда" : "Ставить за этот отряд"}
            onClick={() => onActive(n === active ? null : n)}
          >
            <span className="sqd-n" style={{ background: color(n) }}>
              {n}
            </span>
            <span className="grow">{names[n] || `Отряд ${n}`}</span>
            <span className="muted">{count(n)}</span>
          </button>
        ))}
        <button className="sqd add" disabled={nums.length >= 9} onClick={onAdd}>
          + Отряд
        </button>
      </div>
      {active ? (
        <div className="sqd-edit">
          <input
            value={names[active] ?? ""}
            maxLength={24}
            placeholder={`Отряд ${active}`}
            onChange={(e) => onRename(active, e.target.value)}
          />
          <button title="Выделить отряд на карте" onClick={() => onSelect(active)}>
            ◎
          </button>
          <button title="Удалить отряд (значки останутся)" onClick={() => onRemove(active)}>
            ×
          </button>
        </div>
      ) : null}
      <p className="muted" style={{ marginTop: 6 }}>
        {active
          ? `Значки и линии ставятся за отряд ${active}`
          : "Выбери отряд, чтобы ставить за него технику и линии"}
      </p>
    </section>
  );
}
