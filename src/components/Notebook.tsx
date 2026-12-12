import { useEffect, useRef, useState } from "react";
import { aim } from "../ballistics";
import { NAME_MAX, arcHint, arrival, heightsNote, type Calc } from "../calc";
import { tr } from "../i18n";
import { TOUCH } from "../touch";
import Flight from "./Flight";
import { ArcIcon, BookIcon, GunPic } from "./Icons";

type Props = {
  calc: Calc;
  open: boolean;
  focus: string | null;
  onOpen: (open: boolean) => void;
  onFocused: () => void;
  onHot: (id: string | null) => void;
};

export default function Notebook({ calc, open, focus, onOpen, onFocused, onHot }: Props) {
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const [sure, setSure] = useState(false);
  const [fly, setFly] = useState<string | null>(null);
  const w = calc.weapon;

  useEffect(() => {
    if (!sure) return;
    const t = setTimeout(() => setSure(false), 3000);
    return () => clearTimeout(t);
  }, [sure]);

  useEffect(() => {
    if (!open || !focus) return;
    const el = inputs.current.get(focus);
    if (el) {
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "nearest" });
    }
    onFocused();
  }, [open, focus, onFocused]);

  return (
    <>
      <button
        className={open ? "calc-tab gone" : "calc-tab"}
        title={tr("Миномётный блокнот")}
        onClick={() => onOpen(true)}
      >
        <BookIcon />
        <span>{tr("Блокнот")}</span>
        {calc.marks.length > 0 && <b>{calc.marks.length}</b>}
      </button>
      <aside className={open ? "calc-book open" : "calc-book"} aria-hidden={!open} inert={!open}>
        <header>
          <h3>{tr("Миномётный блокнот")}</h3>
          <button className="calc-x" aria-label={tr("Закрыть")} onClick={() => onOpen(false)}>
            ×
          </button>
        </header>
        <p className="calc-gun-row">
          <GunPic icon={w.icon} />
          <span>
            <b>{tr(w.name)}</b>
            <small>
              {w.id === "own" &&
                `${tr("{v} м/с, гравитация ×{g}", { v: calc.own.v, g: calc.own.gs })} · `}
              {heightsNote(calc)}
            </small>
          </span>
        </p>
        {!calc.gun ? (
          <p className="muted">
            {TOUCH
              ? tr("Тапни по карте, чтобы поставить орудие")
              : tr("Кликни по карте, чтобы поставить орудие")}
          </p>
        ) : (
          !calc.marks.length && (
            <p className="muted">
              {TOUCH
                ? tr("Тапни по карте, чтобы поставить цель")
                : tr("Кликни по карте, чтобы поставить цель")}
            </p>
          )
        )}
        {w.both && calc.marks.length > 0 && (
          <p className="muted">{tr("Дуга у цели: навесом или настилом. Нажми, чтобы сменить")}</p>
        )}
        <ol className="calc-list">
          {calc.marks.map((m) => {
            const s = calc.shots.get(m.id);
            const v = s ? aim(w, s.angle) : "";
            const hi = calc.arc(m);
            const got = arrival(w, calc.falls.get(m.id));
            return (
              <li key={m.id} onMouseEnter={() => onHot(m.id)} onMouseLeave={() => onHot(null)}>
                <span className="calc-n">{m.n}</span>
                <input
                  ref={(el) => {
                    if (el) inputs.current.set(m.id, el);
                    else inputs.current.delete(m.id);
                  }}
                  value={m.name}
                  maxLength={NAME_MAX}
                  placeholder={tr("Цель {n}", { n: m.n })}
                  aria-label={tr("Название цели")}
                  onChange={(e) => calc.rename(m.id, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== "Escape") return;
                    e.stopPropagation();
                    e.currentTarget.blur();
                  }}
                />
                <button
                  className="calc-del"
                  title={tr("Удалить цель")}
                  aria-label={tr("Удалить цель")}
                  onClick={() => calc.remove(m.id)}
                >
                  ×
                </button>
                {s && (
                  <div className={v ? "calc-nums" : "calc-nums off"}>
                    {w.both && (
                      <button
                        className={hi ? "calc-flip" : "calc-flip low"}
                        title={arcHint(hi)}
                        aria-label={hi ? tr("Навесная") : tr("Настильная")}
                        onClick={() => calc.flip(m.id)}
                      >
                        <ArcIcon high={hi} />
                      </button>
                    )}
                    <b>{v || tr("Не достать")}</b>
                    <span>{s.bearing.toFixed(1)}°</span>
                    <span>
                      {Math.round(s.dist)} {tr("м")}
                    </span>
                    {v && <span className="muted">{tr("{t} с", { t: Math.round(s.tof) })}</span>}
                    <button
                      className={fly === m.id ? "calc-more open" : "calc-more"}
                      aria-expanded={fly === m.id}
                      title={tr("Как летит снаряд")}
                      aria-label={tr("Как летит снаряд")}
                      onClick={() => setFly(fly === m.id ? null : m.id)}
                    >
                      <i className="chev" />
                    </button>
                  </div>
                )}
                {v && got.cut && <p className="calc-pct">{got.long}</p>}
                {s && calc.gun && fly === m.id && <Flight calc={calc} gun={calc.gun} m={m} s={s} />}
              </li>
            );
          })}
        </ol>
        {calc.marks.length > 0 && (
          <button
            className={sure ? "calc-clear sure" : "calc-clear"}
            onClick={() => {
              if (!sure) return setSure(true);
              calc.clear();
              setSure(false);
            }}
          >
            {sure ? tr("Точно убрать все цели?") : tr("Убрать все цели")}
          </button>
        )}
      </aside>
    </>
  );
}
