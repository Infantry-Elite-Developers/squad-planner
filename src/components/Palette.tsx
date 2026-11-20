import { tr } from "../i18n";
import { useState } from "react";
import { GROUPS, OBJECTS, SIDES, iconUrl, type Side } from "../objects";

type Props = {
  side: Side;
  selected: string | null;
  onSide: (side: Side) => void;
  onSelect: (type: string) => void;
};

const PICK = SIDES.filter((s) => s.id === "blue" || s.id === "red");

export default function Palette({ side, selected, onSide, onSelect }: Props) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const found = OBJECTS.filter(
    (o) =>
      !q || o.name.toLowerCase().includes(q) || o.id.toLowerCase().includes(q),
  );

  return (
    <section>
      <h3>{tr("Объекты")}</h3>
      <div className="sides">
        {PICK.map((s) => (
          <button
            key={s.id}
            className={s.id === side ? "side active" : "side"}
            onClick={() => onSide(s.id)}
          >
            <i style={{ background: s.color }} />
            {s.name}
          </button>
        ))}
      </div>
      <input
        className="search"
        placeholder={tr("Поиск")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {GROUPS.map((g) => {
        const items = found.filter((o) => o.group === g.id);
        if (!items.length) return null;
        return (
          <div key={g.id}>
            <h4>{g.name}</h4>
            <div className="icon-grid">
              {items.map((o) => (
                <button
                  key={o.id}
                  className={o.id === selected ? "obj active" : "obj"}
                  title={o.name}
                  onClick={() => onSelect(o.id)}
                >
                  <img src={iconUrl(o.id, side)} alt={o.name} />
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
