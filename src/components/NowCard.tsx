import { useEffect, useRef, useState } from "react";
import { aim } from "../ballistics";
import {
  NAME_MAX,
  arcHint,
  arrival,
  heightsNote,
  otherArc,
  reachers,
  sight,
  whoReaches,
  type Calc,
  type Mark,
} from "../calc";
import { tr } from "../i18n";
import Flight from "./Flight";
import GunNums from "./GunNums";
import { ArcIcon } from "./Icons";

type Props = {
  calc: Calc;
  m: Mark;
  open: boolean;
  focus: string | null;
  onFocused: () => void;
  onProfile: (mark: string, gun: string) => void;
};

export default function NowCard({ calc, m, open, focus, onFocused, onProfile }: Props) {
  const name = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || !focus) return;
    const el = name.current;
    if (el && focus === m.id) el.scrollIntoView({ block: "nearest" });
    onFocused();
  }, [open, focus, m.id, onFocused]);

  return (
    <section className="calc-now">
      <div className="calc-now-head">
        <span className="calc-n">{m.n}</span>
        <input
          ref={name}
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
      </div>
      {calc.gun ? (
        <Own calc={calc} m={m} onProfile={onProfile} />
      ) : (
        <All calc={calc} m={m} onProfile={onProfile} />
      )}
    </section>
  );
}

type Part = { calc: Calc; m: Mark; onProfile: (mark: string, gun: string) => void };

function All({ calc, m, onProfile }: Part) {
  const [pick, setPick] = useState("");
  const list = calc.grid.get(m.id) ?? [];
  const reach = list.filter((x) => x.v);
  const seen = reach.find((x) => x.g.id === pick) ?? reach[0];
  if (!list.length) return null;
  return (
    <>
      <div className="calc-sum-row">
        <GunNums list={list} on={seen?.g.id} onPick={setPick} />
      </div>
      {!seen && <p className="calc-who">{whoReaches([])}</p>}
      {seen && (
        <>
          <p className="calc-who">{tr("Орудие {n}: {w}", { n: seen.g.n, w: tr(seen.w.name) })}</p>
          <Flight
            calc={calc}
            w={seen.w}
            gun={seen.g}
            m={m}
            s={seen.s}
            hi={seen.w.both ? (m.hi ?? seen.w.high) : seen.w.high}
            id={`${m.id}-${seen.g.id}`}
            ink={seen.g.c}
            onOpen={() => onProfile(m.id, seen.g.id)}
          />
        </>
      )}
    </>
  );
}

function Own({ calc, m, onProfile }: Part) {
  const gun = calc.gun!;
  const w = calc.weapon;
  const s = calc.shots.get(m.id);
  if (!s) return null;
  const v = aim(w, s.angle);
  const hi = calc.arc(m);
  const swap = v ? null : otherArc(w, gun, m, hi, calc.z);
  const got = arrival(w, calc.falls.get(m.id));
  const others = reachers((calc.grid.get(m.id) ?? []).filter((x) => x.g.id !== gun.id));
  return (
    <>
      <div className={!v ? "calc-aim off" : got.none ? "calc-aim dim" : "calc-aim"}>
        <div>
          <b title={calc.heights === undefined ? heightsNote(calc) : undefined}>
            {sight(calc, v) || swap?.no || tr("Не достать")}
          </b>
          {v && <small>{tr("прицел")}</small>}
        </div>
        {v && (
          <div>
            <b>{s.bearing.toFixed(1)}°</b>
            <small>{tr("азимут")}</small>
          </div>
        )}
      </div>
      <div className="calc-meta">
        <span>
          {Math.round(s.dist)} {tr("м")}
        </span>
        {v && <span>{tr("{t} с", { t: Math.round(s.tof) })}</span>}
        {w.both && (
          <button
            className={hi ? "calc-flip" : "calc-flip low"}
            title={arcHint(hi)}
            onClick={() => calc.flip(m.id)}
          >
            <ArcIcon high={hi} />
            <span>{hi ? tr("навесом") : tr("настилом")}</span>
          </button>
        )}
      </div>
      {!v && <p className="calc-who">{swap?.yes ?? whoReaches(others)}</p>}
      {v && got.lines.length > 0 && (
        <p className="calc-shells">
          {got.lines.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </p>
      )}
      <Flight
        calc={calc}
        w={w}
        gun={gun}
        m={m}
        s={s}
        hi={hi}
        id={m.id}
        onOpen={() => onProfile(m.id, gun.id)}
      />
    </>
  );
}
