import { tr } from "../i18n";
import { fmtLen, pathLen, type Drawing } from "../drawings";
import { gridRef } from "../map/grid";
import { Name } from "../labels";
import { MIXED_COLOR, groupColor, iconUrl, type Placed } from "../objects";

type Props = {
  num: number;
  name: string;
  members: Placed[];
  lines: Drawing[];
  used: number[];
  onName: (name: string) => void;
  onNum: (n: number) => void;
  onDrop: (id: string) => void;
  onUngroup: () => void;
  onDelete: () => void;
};

const NUMS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export default function GroupEditor({
  num,
  name,
  members,
  lines,
  used,
  onName,
  onNum,
  onDrop,
  onUngroup,
  onDelete,
}: Props) {
  const color = members.length ? groupColor(members) : MIXED_COLOR;
  return (
    <section className="group-edit" style={{ borderColor: color }}>
      <div className="ge-head">
        <span
          className="ge-num"
          style={{ background: color, color: color === MIXED_COLOR ? "#15171c" : "#fff" }}
        >
          {num}
        </span>
        <input
          className="ge-name"
          value={name}
          maxLength={24}
          placeholder={tr("Отряд {n}", { n: num })}
          onChange={(e) => onName(e.target.value)}
        />
      </div>
      <h4>{tr("Номер")}</h4>
      <div className="ge-nums">
        {NUMS.map((n) => (
          <button
            key={n}
            className={n === num ? "mv active" : "mv"}
            disabled={used.includes(n)}
            onClick={() => onNum(n)}
          >
            {n}
          </button>
        ))}
      </div>
      <h4>
        {tr("Состав")} ({members.length + lines.length})
      </h4>
      <ul className="placed">
        {members.map((o) => (
          <li key={o.id}>
            <img src={iconUrl(o.type, o.side)} alt="" />
            <span className="grow">
              <Name o={o} />
            </span>
            <span className="muted">{gridRef(o.x, o.y)}</span>
            <button title={tr("Убрать из отряда")} onClick={() => onDrop(o.id)}>
              ×
            </button>
          </li>
        ))}
        {lines.map((d) => (
          <li key={d.id}>
            <span className="ge-line">{d.kind === "route" ? "⤳" : "➝"}</span>
            <span className="grow">
              {d.kind === "arrow"
                ? tr("Стрелка")
                : d.kind === "strike"
                  ? tr("Удар")
                  : tr("Маршрут")}
            </span>
            <span className="muted">{fmtLen(pathLen(d.pts))}</span>
            <button title={tr("Убрать из отряда")} onClick={() => onDrop(d.id)}>
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="ge-actions">
        <button onClick={onUngroup}>{tr("Разъединить")}</button>
        <button className="danger" onClick={onDelete}>
          {tr("Удалить значки")}
        </button>
      </div>
    </section>
  );
}
