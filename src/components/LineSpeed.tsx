import { tr } from "../i18n";
import { MOVES, type MoveClass } from "../speeds";

type Props = { mv: MoveClass; onChange: (mv: MoveClass) => void };

export default function LineSpeed({ mv, onChange }: Props) {
  return (
    <section>
      <h3>{tr("Время в пути для")}</h3>
      <div className="mv-list">
        {MOVES.map((m) => (
          <button
            key={m.id}
            className={m.id === mv ? "mv active" : "mv"}
            title={m.name}
            onClick={() => onChange(m.id)}
          >
            {m.short}
          </button>
        ))}
      </div>
    </section>
  );
}
