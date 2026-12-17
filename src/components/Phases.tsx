import { useEffect, useRef, useState } from "react";
import { tr } from "../i18n";
import { MAX_PHASES, type Phase } from "../phases";

type Props = {
  phases: Phase[];
  active: string;
  onActive: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  onRemove: (id: string) => void;
};

export default function Phases({ phases, active, onActive, onAdd, onRename, onRemove }: Props) {
  const [ed, setEd] = useState<string | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const count = phases.length;
  useEffect(() => {
    const el = bar.current;
    const on = el?.querySelector(".ph.on");
    if (!el || !on || el.scrollWidth <= el.clientWidth) return;
    const a = el.getBoundingClientRect();
    const b = on.getBoundingClientRect();
    el.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
  }, [active, count]);
  return (
    <div className="phases" ref={bar}>
      {phases.map((p, i) => {
        const on = p.id === active;
        const def = tr("Фаза {n}", { n: i + 1 });
        return (
          <div key={p.id} className={on ? "ph on" : "ph"}>
            {ed === p.id ? (
              <input
                className="ph-in"
                autoFocus
                maxLength={24}
                value={p.name}
                placeholder={def}
                onChange={(e) => onRename(p.id, e.target.value)}
                onBlur={() => setEd(null)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === "Escape") setEd(null);
                }}
              />
            ) : (
              <button
                className="ph-n"
                title={on ? tr("Нажми, чтобы переименовать") : tr("Перейти к фазе")}
                onClick={() => (on ? setEd(p.id) : onActive(p.id))}
              >
                {p.name || def}
              </button>
            )}
            {on && phases.length > 1 && ed !== p.id && (
              <button className="ph-x" title={tr("Удалить фазу")} onClick={() => onRemove(p.id)}>
                ×
              </button>
            )}
          </div>
        );
      })}
      {phases.length < MAX_PHASES && (
        <button className="ph-add" title={tr("Новая фаза: копия текущей")} onClick={onAdd}>
          +
        </button>
      )}
    </div>
  );
}
