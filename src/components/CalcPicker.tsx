import { useState } from "react";
import { WEAPONS, own, reach } from "../ballistics";
import { arcHint, heightsNote, type Calc } from "../calc";
import { tr } from "../i18n";
import CalcLegend from "./CalcLegend";
import { ArcIcon, BookIcon, GunPic } from "./Icons";

type Props = { calc: Calc; onBook: () => void };

type FieldProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onSet: (v: number) => void;
};

function Field({ label, value, min, max, step, onSet }: FieldProps) {
  const [text, setText] = useState(String(value));
  return (
    <label className="calc-field">
      <span>{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== "" && n >= min && n <= max) onSet(n);
        }}
        onBlur={() => setText(String(value))}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== "Escape") return;
          e.stopPropagation();
          e.currentTarget.blur();
        }}
      />
    </label>
  );
}

export default function CalcPicker({ calc, onBook }: Props) {
  const w = calc.weapon;
  const [open, setOpen] = useState(false);
  const [legend, setLegend] = useState(false);
  const top = Math.round(reach(w));
  return (
    <div className="calc-pick">
      <button className="calc-cur" aria-expanded={open} onClick={() => setOpen(!open)}>
        <GunPic icon={w.icon} />
        <span>{tr(w.name)}</span>
        <i className="chev" />
      </button>
      {open && (
        <div className="calc-guns">
          {[...WEAPONS, own(calc.own)].map((g) => (
            <button
              key={g.id}
              className={g.id === w.id ? "mv active" : "mv"}
              onClick={() => {
                calc.pick(g.id);
                setOpen(false);
              }}
            >
              <GunPic icon={g.icon} />
              <span>{tr(g.name)}</span>
            </button>
          ))}
        </div>
      )}
      {w.id === "own" && (
        <div className="calc-own">
          <Field
            label={tr("Скорость, м/с")}
            value={calc.own.v}
            min={1}
            max={2000}
            step={1}
            onSet={(v) => calc.setOwn({ ...calc.own, v })}
          />
          <Field
            label={tr("Гравитация, ×")}
            value={calc.own.gs}
            min={0.1}
            max={10}
            step={0.1}
            onSet={(gs) => calc.setOwn({ ...calc.own, gs })}
          />
          <p className="muted calc-note">{tr("Гравитация множителем: обычно 1, у ракет 2")}</p>
          <Field
            label={tr("Разброс, MOA")}
            value={calc.own.moa}
            min={0}
            max={3000}
            step={1}
            onSet={(moa) => calc.setOwn({ ...calc.own, moa })}
          />
          <p className="muted calc-note">
            {tr(
              "На сколько снаряд уходит от оси ствола, в угловых минутах: 60 это 1°. Миномёт 50, адская пушка 100, UB-32 300",
            )}
          </p>
          <div className="calc-units">
            <span className="muted">{tr("Угол")}</span>
            <button
              className={calc.own.unit === "deg" ? "mv active" : "mv"}
              onClick={() => calc.setOwn({ ...calc.own, unit: "deg" })}
            >
              {tr("Градусы")}
            </button>
            <button
              className={calc.own.unit === "mil" ? "mv active" : "mv"}
              onClick={() => calc.setOwn({ ...calc.own, unit: "mil" })}
            >
              {tr("Мили")}
            </button>
          </div>
        </div>
      )}
      {w.both && (
        <ul className="calc-arcs">
          <li>
            <ArcIcon high />
            {arcHint(true)}
          </li>
          <li>
            <ArcIcon high={false} />
            {arcHint(false)}
          </li>
          <li className="muted">{tr("Сменить у цели: нажми дугу на её подписи или в блокноте")}</li>
        </ul>
      )}
      <p className="muted calc-note">
        {w.shell.min > 0
          ? tr("Дальность {a}–{b} м", { a: w.shell.min, b: top })
          : tr("Дальность до {b} м", { b: top })}
        {" · "}
        {heightsNote(calc)}
      </p>
      <button className="calc-what" aria-expanded={legend} onClick={() => setLegend(!legend)}>
        {tr("Что значат круги и линии")}
        <i className="chev" />
      </button>
      {legend && <CalcLegend />}
      <button className="calc-open" onClick={onBook}>
        <BookIcon />
        {tr("Миномётный блокнот")}
        {calc.marks.length > 0 && <b>{calc.marks.length}</b>}
      </button>
    </div>
  );
}
