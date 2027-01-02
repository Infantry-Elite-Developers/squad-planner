import { useEffect, useState } from "react";
import { avatar } from "../auth";
import { aim } from "../ballistics";
import {
  current,
  gunInk,
  gunWeapon,
  otherArc,
  reachers,
  whoReaches,
  type Calc,
  sight,
  type Mark,
} from "../calc";
import type { Crews } from "../crews";
import { tr } from "../i18n";
import { TOUCH } from "../touch";
import { CalcExtras, GunInks, WeaponPick } from "./CalcPicker";
import GunNums from "./GunNums";
import { BookIcon, GunPic } from "./Icons";
import NowCard from "./NowCard";
import ScreenWatch, { type Watching } from "./ScreenWatch";
import "../notebook.css";

type Props = {
  calc: Calc;
  crews: Crews;
  watch: Watching | null;
  open: boolean;
  sel: string | null;
  focus: string | null;
  onOpen: (open: boolean) => void;
  onSel: (id: string) => void;
  onFocused: () => void;
  onHot: (id: string | null) => void;
  onArm: () => void;
  onProfile: (mark: string, gun: string) => void;
};

function Guns({ calc, crews }: Pick<Props, "calc" | "crews">) {
  if (!calc.guns.length) return null;
  return (
    <div className="cg-row">
      <span className="muted">{tr("Моё орудие")}</span>
      <div className="cg-chips">
        <button
          className={calc.gun ? "cg-chip all" : "cg-chip all on"}
          aria-pressed={!calc.gun}
          title={tr("Цифры по всем орудиям сразу, для командира")}
          onClick={() => calc.choose("")}
        >
          {tr("Все")}
        </button>
        {[...calc.guns]
          .sort((a, b) => a.n - b.n)
          .map((g) => {
            const on = g.id === calc.gun?.id;
            const crew = crews[g.id] ?? [];
            return (
              <button
                key={g.id}
                className={on ? "cg-chip on" : "cg-chip"}
                style={gunInk(g.c)}
                aria-pressed={on}
                title={crew.map((p) => p.name).join(", ") || undefined}
                onClick={() => calc.choose(g.id)}
              >
                <b>{g.n}</b>
                <span>{tr(gunWeapon(g).name)}</span>
                {crew.slice(0, 3).map((p) => (
                  <img key={p.id} src={avatar(p)} alt="" />
                ))}
              </button>
            );
          })}
        <button
          className={calc.arm ? "cg-add on" : "cg-add"}
          aria-pressed={calc.arm}
          title={tr("Поставить ещё одно орудие")}
          onClick={() => calc.setArm(!calc.arm)}
        >
          {tr("+ Орудие")}
        </button>
      </div>
      <span className="muted">
        {calc.gun
          ? tr("Цифры для орудия {n}", { n: calc.gun.n })
          : tr("У каждой цели цифры всех орудий. Стоишь у орудия? Выбери его")}
      </span>
    </div>
  );
}

export default function Notebook({
  calc,
  crews,
  watch,
  open,
  sel,
  focus,
  onOpen,
  onSel,
  onFocused,
  onHot,
  onArm,
  onProfile,
}: Props) {
  const [sure, setSure] = useState(false);
  const now = current(calc.marks, sel);
  const byN = [...calc.marks].sort((a, b) => a.n - b.n);
  const placing = !calc.guns.length || calc.arm;

  useEffect(() => {
    if (!sure) return;
    const t = setTimeout(() => setSure(false), 3000);
    return () => clearTimeout(t);
  }, [sure]);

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
        {watch && <ScreenWatch {...watch} />}
        <Guns calc={calc} crews={crews} />
        {placing ? (
          <>
            {calc.arm && calc.guns.length > 0 && (
              <span className="muted">{tr("Какое орудие ставим")}</span>
            )}
            <WeaponPick calc={calc} onPicked={calc.fresh ? onArm : undefined} />
            <p className="muted">
              {TOUCH
                ? tr("Тапни по карте, чтобы поставить орудие")
                : tr("Кликни по карте, чтобы поставить орудие")}
            </p>
          </>
        ) : now ? (
          <NowCard
            calc={calc}
            m={now}
            open={open}
            focus={focus}
            onFocused={onFocused}
            onProfile={onProfile}
          />
        ) : (
          <p className="muted">
            {TOUCH
              ? tr("Тапни по карте, чтобы поставить цель")
              : tr("Кликни по карте, чтобы поставить цель")}
          </p>
        )}
        {byN.length > 0 && (
          <ol className="calc-list">
            {byN.map((m) => (
              <Row
                key={m.id}
                calc={calc}
                m={m}
                on={!placing && m.id === now?.id}
                onSel={onSel}
                onHot={onHot}
              />
            ))}
          </ol>
        )}
        {calc.gun && !calc.arm && (
          <section className="calc-set">
            <h4>{tr("Орудие {n}", { n: calc.gun.n })}</h4>
            <WeaponPick calc={calc} onPicked={calc.fresh ? onArm : undefined} />
            <GunInks calc={calc} />
            <button className="calc-clear" onClick={() => calc.dropGun(calc.gun!.id)}>
              {tr("Убрать орудие {n}", { n: calc.gun.n })}
            </button>
          </section>
        )}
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
        <CalcExtras />
      </aside>
    </>
  );
}

type RowProps = {
  calc: Calc;
  m: Mark;
  on: boolean;
  onSel: (id: string) => void;
  onHot: (id: string | null) => void;
};

function Row({ calc, m, on, onSel, onHot }: RowProps) {
  const s = calc.shots.get(m.id);
  const v = s ? aim(calc.weapon, s.angle) : "";
  const list = calc.grid.get(m.id) ?? [];
  const away = calc.gun ? !!s && !v : list.length > 0 && !reachers(list).length;
  const cls = [on && "now", away && "away"].filter(Boolean).join(" ");
  return (
    <li
      className={cls || undefined}
      onMouseEnter={() => onHot(m.id)}
      onMouseLeave={() => onHot(null)}
    >
      <button className="calc-row" aria-pressed={on} onClick={() => onSel(m.id)}>
        <span className="calc-n">{m.n}</span>
        <span className="calc-name">{m.name || tr("Цель {n}", { n: m.n })}</span>
        {calc.gun
          ? s && (
              <span className={v ? "calc-nums" : "calc-nums off"}>
                <b>{sight(calc, v) || tr("Не достать")}</b>
                {v && <span>{s.bearing.toFixed(1)}°</span>}
              </span>
            )
          : list.length > 0 && <GunNums list={list} />}
      </button>
    </li>
  );
}

type StripProps = { calc: Calc; sel: string | null; onOpen: () => void };

export function CalcStrip({ calc, sel, onOpen }: StripProps) {
  const w = calc.weapon;
  const m = current(calc.marks, sel);
  const s = m && calc.shots.get(m.id);
  const v = s ? aim(w, s.angle) : "";
  const swap = m && calc.gun && !v ? otherArc(w, calc.gun, m, calc.arc(m), calc.z) : null;
  const list = (m && calc.grid.get(m.id)) ?? [];
  const others = reachers(list.filter((x) => x.g.id !== calc.gun?.id));
  const title = m && (m.name || tr("Цель {n}", { n: m.n }));
  const wait = !calc.guns.length || calc.arm || !m;
  return (
    <button className="calc-strip" aria-label={tr("Миномётный блокнот")} onClick={onOpen}>
      {calc.gun || !calc.guns.length || calc.arm ? (
        <span className="cs-pic" style={gunInk(calc.ink)}>
          <GunPic icon={(calc.fresh ? calc.next : w).icon} />
          {calc.gun && !calc.arm && <b>{calc.gun.n}</b>}
        </span>
      ) : (
        <span className="cs-all">{tr("Все")}</span>
      )}
      {wait ? (
        <span className="cs-msg">
          {calc.guns.length && !calc.arm
            ? tr("Тапни по карте, чтобы поставить цель")
            : tr("Тапни по карте, чтобы поставить орудие")}
        </span>
      ) : !calc.gun ? (
        <>
          <span className={reachers(list).length ? "calc-n" : "calc-n off"}>{m.n}</span>
          <span className="cs-main">
            <span className="cs-name">{title}</span>
            <GunNums list={list} />
          </span>
        </>
      ) : (
        s && (
          <>
            <span className={v ? "calc-n" : "calc-n off"}>{m.n}</span>
            <span className="cs-main">
              <b className={v ? "" : "off"}>{v || swap?.no || tr("Не достать")}</b>
              <small>
                {v
                  ? `${title} · ${s.bearing.toFixed(1)}° · ${Math.round(s.dist)} ${tr("м")} · ${tr("{t} с", { t: Math.round(s.tof) })}`
                  : `${title} · ${swap?.yes ?? whoReaches(others)}`}
              </small>
            </span>
          </>
        )
      )}
      <i className="chev" />
    </button>
  );
}
