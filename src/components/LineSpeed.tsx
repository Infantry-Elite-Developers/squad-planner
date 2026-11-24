import { tr } from "../i18n";
import { MOVES, type MoveClass } from "../speeds";

type Props = { mvs: MoveClass[]; onChange: (mvs: MoveClass[]) => void };

export function toggleMove(list: MoveClass[], id: MoveClass): MoveClass[] {
  if (list.includes(id))
    return list.length > 1 ? list.filter((x) => x !== id) : list;
  return [...list, id];
}

export default function LineSpeed({ mvs, onChange }: Props) {
  return (
    <section>
      <h3>{tr("Время в пути для")}</h3>
      <div className="mv-list">
        {MOVES.map((m) => (
          <button
            key={m.id}
            className={mvs.includes(m.id) ? "mv active" : "mv"}
            title={m.name}
            onClick={() => onChange(toggleMove(mvs, m.id))}
          >
            {m.short}
          </button>
        ))}
      </div>
    </section>
  );
}
