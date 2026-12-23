import { useEffect, useRef, useState } from "react";
import { avatar } from "../auth";
import { aim } from "../ballistics";
import {
  NAME_MAX,
  arcHint,
  arrival,
  gunInk,
  gunWeapon,
  reachers,
  whoHits,
  type Calc,
} from "../calc";
import type { Crews } from "../crews";
import { tr } from "../i18n";
import { TOUCH } from "../touch";
import { CalcExtras, WeaponPick } from "./CalcPicker";
import Flight from "./Flight";
import GunNums from "./GunNums";
import { ArcIcon, BookIcon, GunPic } from "./Icons";

type Props = {
  calc: Calc;
  crews: Crews;
  open: boolean;
  focus: string | null;
  onOpen: (open: boolean) => void;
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
  open,
  focus,
  onOpen,
  onFocused,
  onHot,
  onArm,
  onProfile,
}: Props) {
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const [sure, setSure] = useState(false);
  const [fly, setFly] = useState<string | null>(null);
  const [flyGun, setFlyGun] = useState("");
  const w = calc.weapon;
  const byN = [...calc.marks].sort((a, b) => a.n - b.n);
  const order = calc.gun
    ? byN.sort((a, b) => {
        const ok = (id: string) => (aim(w, calc.shots.get(id)?.angle ?? NaN) ? 0 : 1);
        return ok(a.id) - ok(b.id);
      })
    : byN;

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
        <Guns calc={calc} crews={crews} />
        {calc.arm && calc.guns.length > 0 && (
          <span className="muted">{tr("Какое орудие ставим")}</span>
        )}
        {(calc.gun || !calc.guns.length || calc.arm) && (
          <WeaponPick calc={calc} onPicked={calc.fresh ? onArm : undefined} />
        )}
        {!calc.guns.length || calc.arm ? (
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
        {calc.gun && w.both && calc.marks.length > 0 && (
          <p className="muted">{tr("Дуга у цели: навесом или настилом. Нажми, чтобы сменить")}</p>
        )}
        <ol className="calc-list">
          {order.map((m) => {
            const s = calc.shots.get(m.id);
            const v = s ? aim(w, s.angle) : "";
            const hi = calc.arc(m);
            const got = arrival(w, calc.falls.get(m.id));
            const list = calc.grid.get(m.id) ?? [];
            const others = reachers(list.filter((x) => x.g.id !== calc.gun?.id));
            const none = !calc.gun && list.length > 0 && !reachers(list).length;
            const seen =
              fly === m.id && !calc.gun
                ? (list.find((x) => x.v && x.g.id === flyGun) ?? list.find((x) => x.v))
                : undefined;
            return (
              <li
                key={m.id}
                className={(s && !v) || none ? "away" : undefined}
                onMouseEnter={() => onHot(m.id)}
                onMouseLeave={() => onHot(null)}
              >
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
                {s && !v && <p className="calc-who">{whoHits(others)}</p>}
                {!calc.gun && list.length > 0 && (
                  <div className="calc-sum">
                    <div className="calc-sum-row">
                      <GunNums
                        list={list}
                        on={fly === m.id ? seen?.g.id : undefined}
                        onPick={(g) => {
                          const same = fly === m.id && seen?.g.id === g;
                          setFly(same ? null : m.id);
                          setFlyGun(g);
                        }}
                      />
                      {!none && (
                        <button
                          className={fly === m.id ? "calc-more open" : "calc-more"}
                          aria-expanded={fly === m.id}
                          title={tr("Как летит снаряд")}
                          aria-label={tr("Как летит снаряд")}
                          onClick={() => setFly(fly === m.id ? null : m.id)}
                        >
                          <i className="chev" />
                        </button>
                      )}
                    </div>
                    {none && <p className="calc-who">{whoHits([])}</p>}
                  </div>
                )}
                {v && got.cut && <p className="calc-pct">{got.long}</p>}
                {s && calc.gun && fly === m.id && (
                  <Flight
                    calc={calc}
                    w={w}
                    gun={calc.gun}
                    m={m}
                    s={s}
                    falls={calc.falls.get(m.id)}
                    hi={hi}
                    id={m.id}
                    onOpen={() => onProfile(m.id, calc.gun!.id)}
                  />
                )}
                {!calc.gun && seen && (
                  <>
                    <p className="calc-who">
                      {tr("Орудие {n}: {w}", { n: seen.g.n, w: tr(seen.w.name) })}
                    </p>
                    <Flight
                      calc={calc}
                      w={seen.w}
                      gun={seen.g}
                      m={m}
                      s={seen.s}
                      falls={calc.lands.get(m.id)?.find((x) => x.g.id === seen.g.id)?.f}
                      hi={seen.w.both ? (m.hi ?? seen.w.high) : seen.w.high}
                      id={`${m.id}-${seen.g.id}`}
                      ink={seen.g.c}
                      onOpen={() => onProfile(m.id, seen.g.id)}
                    />
                  </>
                )}
              </li>
            );
          })}
        </ol>
        {calc.gun && (
          <button className="calc-clear" onClick={() => calc.dropGun(calc.gun!.id)}>
            {tr("Убрать орудие {n}", { n: calc.gun.n })}
          </button>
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
        <CalcExtras calc={calc} />
      </aside>
    </>
  );
}

type StripProps = { calc: Calc; sel: string | null; onOpen: () => void };

export function CalcStrip({ calc, sel, onOpen }: StripProps) {
  const w = calc.weapon;
  const m = calc.marks.find((t) => t.id === sel) ?? calc.marks.at(-1);
  const s = m && calc.shots.get(m.id);
  const v = s ? aim(w, s.angle) : "";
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
              <b className={v ? "" : "off"}>{v || tr("Не достать")}</b>
              <small>
                {v
                  ? `${title} · ${s.bearing.toFixed(1)}° · ${Math.round(s.dist)} ${tr("м")} · ${tr("{t} с", { t: Math.round(s.tof) })}`
                  : `${title} · ${whoHits(others)}`}
              </small>
            </span>
          </>
        )
      )}
      <i className="chev" />
    </button>
  );
}
