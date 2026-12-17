import { Fragment, useRef, useState } from "react";
import { WEAPONS, own, reach, type Group, type Weapon } from "../ballistics";
import { INKS, arcHint, heightsNote, type Calc } from "../calc";
import { useDismiss } from "../dismiss";
import { tr } from "../i18n";
import CalcLegend from "./CalcLegend";
import { ArcIcon, GunPic } from "./Icons";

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

type PickProps = { calc: Calc; onPicked?: () => void };

export function WeaponPick({ calc, onPicked }: PickProps) {
  const w = calc.fresh ? calc.next : calc.weapon;
  const o = calc.fresh ? calc.nextOwn : calc.own;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useDismiss(box, open, setOpen);
  const top = Math.round(reach(w));
  const pick = (id: string) => {
    calc.pick(id);
    setOpen(false);
    onPicked?.();
  };
  return (
    <div className="calc-pick" ref={box}>
      <button className="calc-cur" aria-expanded={open} onClick={() => setOpen(!open)}>
        <GunPic icon={w.icon} />
        <span>{tr(w.name)}</span>
        <i className="chev" />
      </button>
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
          <Choice g={own(o)} on={w.id === "own"} onPick={pick} />
        </div>
      )}
      {w.id === "own" && (
        <div className="calc-own">
          <Field
            label={tr("Скорость, м/с")}
            value={o.v}
            min={1}
            max={2000}
            step={1}
            onSet={(v) => calc.setOwn({ ...o, v })}
          />
          <Field
            label={tr("Гравитация, ×")}
            value={o.gs}
            min={0.1}
            max={10}
            step={0.1}
            onSet={(gs) => calc.setOwn({ ...o, gs })}
          />
          <p className="muted calc-note">{tr("Гравитация множителем: обычно 1, у ракет 2")}</p>
          <Field
            label={tr("Разброс, MOA")}
            value={o.moa}
            min={0}
            max={3000}
            step={1}
            onSet={(moa) => calc.setOwn({ ...o, moa })}
          />
          <p className="muted calc-note">
            {tr(
              "На сколько снаряд уходит от оси ствола, в угловых минутах: 60 это 1°. Миномёт 50, адская пушка 100, UB-32 300",
            )}
          </p>
          <div className="calc-units">
            <span className="muted">{tr("Угол")}</span>
            <button
              className={o.unit === "deg" ? "mv active" : "mv"}
              onClick={() => calc.setOwn({ ...o, unit: "deg" })}
            >
              {tr("Градусы")}
            </button>
            <button
              className={o.unit === "mil" ? "mv active" : "mv"}
              onClick={() => calc.setOwn({ ...o, unit: "mil" })}
            >
              {tr("Мили")}
            </button>
          </div>
        </div>
      )}
      <p className="muted calc-note">
        {w.shell.min > 0
          ? tr("Дальность {a}–{b} м", { a: w.shell.min, b: top })
          : tr("Дальность до {b} м", { b: top })}
        {". "}
        {heightsNote(calc)}
      </p>
    </div>
  );
}

export function CalcExtras({ calc }: { calc: Calc }) {
  const [legend, setLegend] = useState(false);
  return (
    <div className="calc-extras">
      {calc.weapon.both && (
        <ul className="calc-arcs">
          <li>
            <ArcIcon high />
            {arcHint(true)}
          </li>
          <li>
            <ArcIcon high={false} />
            {arcHint(false)}
          </li>
        </ul>
      )}
      {calc.gun && (
        <div className="calc-inks">
          <span className="muted">{tr("Цвет орудия {n}", { n: calc.gun.n })}</span>
          {INKS.map((c) => (
            <button
              key={c}
              className={c === calc.ink ? "sqd-col on" : "sqd-col"}
              style={{ background: c }}
              title={tr("Цвет орудия {n}", { n: calc.gun!.n })}
              aria-label={tr("Цвет орудия {n}", { n: calc.gun!.n })}
              aria-pressed={c === calc.ink}
              onClick={() => calc.setInk(c)}
            />
          ))}
        </div>
      )}
      <button className="calc-what" aria-expanded={legend} onClick={() => setLegend(!legend)}>
        {tr("Что значат круги и линии")}
        <i className="chev" />
      </button>
      {legend && <CalcLegend />}
    </div>
  );
}
