import { Fragment, useState } from "react";
import { WEAPONS, own, reach, type Group, type Weapon } from "../ballistics";
import { INKS, arcHint, heightsNote, type Calc } from "../calc";
import { tr } from "../i18n";
import CalcLegend from "./CalcLegend";
import { ArcIcon, BookIcon, GunPic } from "./Icons";

type Props = { calc: Calc; onBook: () => void };

const GROUPS: [Group, string][] = [
  ["mortar", "Миномёты"],
  ["rocket", "Ракеты"],
  ["agl", "Гранатомёты"],
];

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

function Choice({ g, on, onPick }: { g: Weapon; on: boolean; onPick: (id: string) => void }) {
  return (
    <button className={on ? "mv active" : "mv"} onClick={() => onPick(g.id)}>
      <GunPic icon={g.icon} />
      <span>
        {tr(g.name)}
        {g.who && <small>{g.who}</small>}
      </span>
    </button>
  );
}

export default function CalcPicker({ calc, onBook }: Props) {
  const w = calc.weapon;
  const [open, setOpen] = useState(false);
  const [legend, setLegend] = useState(false);
  const top = Math.round(reach(w));
  const fold = calc.fold;
  const pick = (id: string) => {
    calc.pick(id);
    setOpen(false);
  };
  return (
    <div className={fold ? "calc-pick fold" : "calc-pick"}>
      <div className="calc-top">
        <button className="calc-cur" aria-expanded={open} onClick={() => setOpen(!open)}>
          <GunPic icon={w.icon} />
          <span>{tr(w.name)}</span>
          <i className="chev" />
        </button>
        <button
          className="calc-fold"
          aria-expanded={!fold}
          title={fold ? tr("Развернуть") : tr("Свернуть")}
          aria-label={fold ? tr("Развернуть") : tr("Свернуть")}
          onClick={() => {
            setOpen(false);
            calc.setFold(!fold);
          }}
        >
          <svg viewBox="0 0 12 12">
            <path d="M6 1.5v6.5M3 5l3 3 3-3M2 10.5h8" />
          </svg>
        </button>
      </div>
      {open && (
        <div className="calc-guns">
          {GROUPS.map(([g, title]) => (
            <Fragment key={g}>
              <h4 className="calc-group">{tr(title)}</h4>
              {WEAPONS.filter((x) => x.group === g).map((x) => (
                <Choice key={x.id} g={x} on={x.id === w.id} onPick={pick} />
              ))}
            </Fragment>
          ))}
          <h4 className="calc-group">{tr("Своё орудие")}</h4>
          <Choice g={own(calc.own)} on={w.id === "own"} onPick={pick} />
        </div>
      )}
      {!fold && w.id === "own" && (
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
      {!fold && w.both && (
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
      {!fold && (
        <>
          <p className="muted calc-note">
            {w.shell.min > 0
              ? tr("Дальность {a}–{b} м", { a: w.shell.min, b: top })
              : tr("Дальность до {b} м", { b: top })}
            {" · "}
            {heightsNote(calc)}
          </p>
          <div className="calc-inks">
            <span className="muted">{tr("Цвет на карте")}</span>
            {INKS.map((c) => (
              <button
                key={c}
                className={c === calc.ink ? "sqd-col on" : "sqd-col"}
                style={{ background: c }}
                title={tr("Цвет на карте")}
                aria-label={tr("Цвет на карте")}
                aria-pressed={c === calc.ink}
                onClick={() => calc.setInk(c)}
              />
            ))}
          </div>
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
        </>
      )}
    </div>
  );
}
