import { gunInk, type Shot } from "../calc";
import { tr } from "../i18n";

type Props = { list: Shot[]; on?: string; onPick?: (id: string) => void };

export default function GunNums({ list, on, onPick }: Props) {
  return (
    <span className="cl-guns">
      {list.map(({ g, w, s, v }) => {
        const cls = `cl-g${v ? "" : " off"}${on === g.id ? " on" : ""}`;
        return onPick && v ? (
          <button
            key={g.id}
            className={cls}
            style={gunInk(g.c)}
            aria-pressed={on === g.id}
            title={tr("Как летит снаряд")}
            aria-label={tr("Орудие {n}: {w}", { n: g.n, w: tr(w.name) })}
            onClick={() => onPick(g.id)}
          >
            <b>{g.n}</b>
            <span className="cl-v">
              {v}
              <small className="cl-az">{s.bearing.toFixed(1)}°</small>
            </span>
          </button>
        ) : (
          <span key={g.id} className={cls} style={gunInk(g.c)}>
            <b>{g.n}</b>
            <span className="cl-v">
              {v || "—"}
              {v && <small className="cl-az">{s.bearing.toFixed(1)}°</small>}
            </span>
          </span>
        );
      })}
    </span>
  );
}
