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

export default function Palette({ side, selected, recent, onSide, onSelect }: Props) {
  const [shut, setShut] = usePref("groups", [] as string[], isWords);

  const tile = (o: (typeof OBJECTS)[number]) => (
    <button
      key={o.id}
      className={o.id === selected ? "obj active" : "obj"}
      title={o.name}
      onClick={() => onSelect(o.id)}
    >
      <img src={iconUrl(o.id, side)} alt={o.name} />
    </button>
  );
  const fold = (id: string) =>
    setShut((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const last = recent.flatMap((id) => OBJECTS.filter((o) => o.id === id));

  return (
    <section className="library">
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
    </section>
  );
}
