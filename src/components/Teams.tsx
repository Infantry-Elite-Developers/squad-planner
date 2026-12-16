import { useEffect, useState, type MouseEvent } from "react";
import { tr } from "../i18n";
import { clock, now as clockNow, useNow, type Loss } from "../losses";
import { iconUrl, sideInfo, type Side } from "../objects";
import { useLabels } from "../labels";
import {
  FACTIONS,
  factionName,
  UNIT_TYPES,
  buildIcon,
  findUnit,
  unitLabel,
  vehIcon,
  type Team,
  type Teams as TeamsState,
} from "../units";
import Dropdown from "./Dropdown";
import { getSideRoleOnLayer } from "../layerRole";
import { isFactionAllowedOnLayer, isUnitAllowedOnLayer } from "../layerFactions";

type Props = {
  teams: TeamsState;
  tab: keyof TeamsState;
  onTab: (tab: keyof TeamsState) => void;
  layer: string;
  us: 0 | 1;
  onChange: (teams: TeamsState) => void;
  losses: Loss[];
  onLosses: (losses: Loss[]) => void;
  lock: boolean;
  onPlace: (type: string, side: Side, name: string) => void;
};

type Veh = {
  delay?: number;
  tickets?: number;
  respawn?: number;
  seats?: number;
};

function Stats({ v }: { v: Veh }) {
  if (v.tickets === undefined && !v.delay) return null;
  return (
    <>
      {v.tickets !== undefined && (
        <span className="stats">
          <span className="stat tickets">
            {tr("Тикеты")} <b>{v.tickets}</b>
          </span>
          <span className="stat respawn">
            {tr("Респавн")} <b>{`${v.respawn ?? 0} ${tr("мин")}`}</b>
          </span>
          <span className="stat seats">
            {tr("Мест")} <b>{v.seats ?? 0}</b>
          </span>
        </span>
      )}
      {!!v.delay && (
        <span className="stat-delay">{tr("Появится на {d}-й минуте", { d: v.delay })}</span>
      )}
    </>
  );
}

type RowProps = {
  n: number;
  name: string;
  label?: string;
  type: string;
  side: Side;
  used: number;
  veh?: Veh;
  lost?: Loss[];
  now?: number;
  onLose?: () => void;
  onBack?: (id: string) => void;
  onPlace: Props["onPlace"];
};

const stop = (e: MouseEvent) => e.stopPropagation();

function Row(p: RowProps) {
  const { n, name, label, type, side, used, veh, lost = [], now = 0, onLose, onBack, onPlace } = p;
  const span = (veh?.respawn ?? 0) * 60000;
  return (
    <li
      className={`${used >= n ? "pick full" : "pick"}${lost.length ? " lost" : ""}`}
      title={tr("Поставить на карту")}
      onClick={() => onPlace(type, side, name)}
    >
      <img src={iconUrl(type, side)} alt="" />
      <span className="grow">
        <span className="pick-top">
          <span className="pick-name">{label ?? name}</span>
          {lost.length ? (
            <span className="unit-n lost">
              {tr("×{a} из {n}", { a: Math.max(n - lost.length, 0), n })}
            </span>
          ) : (
            <span className={used ? "unit-n on" : "unit-n"}>{used ? `${used}/${n}` : `×${n}`}</span>
          )}
          {onLose && (
            <button
              className="unit-lose"
              title={tr("Машину уничтожили: минус одна, пошёл таймер респавна")}
              disabled={lost.length >= n}
              onClick={(e) => {
                stop(e);
                onLose();
              }}
            >
              −1
            </button>
          )}
        </span>
        {veh && <Stats v={veh} />}
        {lost.map((l) => (
          <span key={l.id} className="unit-loss" onClick={stop}>
            <span>
              {tr("Вернётся через")} <b>{clock(l.at - now)}</b>
            </span>
            {onBack && <button onClick={() => onBack(l.id)}>{tr("Отменить")}</button>}
            <i style={{ width: `${span ? Math.min(100, ((l.at - now) / span) * 100) : 0}%` }} />
          </span>
        ))}
      </span>
    </li>
  );
}

export default function Teams(props: Props) {
  const { teams, tab, onTab, layer, us, onChange, losses, onLosses, lock, onPlace } = props;
  const now = useNow(losses.length > 0);
  const live = losses.filter((l) => l.at > now);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const t = setTimeout(() => setSure(false), 3000);
    return () => clearTimeout(t);
  }, [sure]);
  const lose = (k: string, min: number) =>
    onLosses([
      ...losses.filter((l) => l.at > clockNow()),
      { id: crypto.randomUUID(), s: tab, k, at: clockNow() + min * 60000 },
    ]);
  const back = (id: string) => onLosses(losses.filter((l) => l.id !== id));
  const team = teams[tab];
  const unit = findUnit(team.faction, team.type, layer);
  const role = getSideRoleOnLayer(layer, tab, us);
  const def = role === "defense" && !!unit?.def;
  const deck = def ? unit!.def! : unit;
  const factionAllowed = !team.faction || isFactionAllowedOnLayer(layer, tab, team.faction, us);
  const typeAllowed =
    !team.faction ||
    !team.type ||
    (!!unit && isUnitAllowedOnLayer(layer, tab, team.faction, team.type, unit.id, us));
  const activeFaction = factionAllowed && typeAllowed ? team.faction : "";
  const set = (t: Team) => onChange({ ...teams, [tab]: t });
  const counts = useLabels().used;
  const used = (key: string) => counts[`${tab}|${key}`] ?? 0;
  const allFactions = FACTIONS.filter((f) => UNIT_TYPES.some((t) => findUnit(f, t, layer)));
  return (
    <section>
      <div className="sides">
        {(["blue", "red"] as const).map((s) => (
          <button
            key={s}
            className={`side ${s}${s === tab ? " active" : ""}`}
            onClick={() => onTab(s)}
          >
            <i style={{ background: sideInfo(s).color }} />
            {sideInfo(s).name}
          </button>
        ))}
      </div>
      <Dropdown
        value={activeFaction}
        options={[
          { value: "", label: tr("Без фракции") },
          ...allFactions.map((f) => ({
            value: f,
            label: factionName(f),
            disabled: !isFactionAllowedOnLayer(layer, tab, f, us),
          })),
        ]}
        placeholder={tr("Фракция")}
        onChange={(f) => {
          const ok = (t: string) => {
            const u = findUnit(f, t, layer);
            return !!u && isUnitAllowedOnLayer(layer, tab, f, t, u.id, us);
          };
          set({
            ...team,
            faction: f,
            type: f ? (ok(team.type) ? team.type : (UNIT_TYPES.find(ok) ?? "")) : "",
            def: role === "defense",
          });
        }}
      />
      {team.faction ? (
        <div className="unit-types">
          {UNIT_TYPES.map((t) => {
            const u = findUnit(team.faction, t, layer);
            if (!u) return null;
            const allowed = isUnitAllowedOnLayer(layer, tab, team.faction, t, u.id, us);
            return (
              <button
                key={t}
                disabled={!allowed}
                className={`${t === team.type ? "mv active" : "mv"}${allowed ? "" : " disabled"}`}
                title={tr(u.name)}
                onClick={() => allowed && set({ ...team, type: t, def: role === "defense" })}
              >
                {unitLabel(t, u)}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="muted" style={{ marginTop: 6 }}>
          {tr("Выбери фракцию, чтобы увидеть её деку")}
        </p>
      )}
      {unit && deck && (
        <div className="unit">
          <b>{tr(unit.name)}</b>
          <p className="muted tip">{tr("Нажми на строку, чтобы поставить её на карту")}</p>
          <h4>{tr("Техника")}</h4>
          <ul>
            {deck.vehicles.map((v, i) => {
              const k = v.delay ? `${v.name} (${v.delay} мин)` : v.name;
              return (
                <Row
                  key={i}
                  n={v.n}
                  name={k}
                  label={tr(v.name)}
                  type={vehIcon(v)}
                  side={tab}
                  used={used(k)}
                  veh={v}
                  lost={live.filter((l) => l.s === tab && l.k === k).sort((a, b) => a.at - b.at)}
                  now={now}
                  onLose={!lock && v.respawn ? () => lose(k, v.respawn!) : undefined}
                  onBack={lock ? undefined : back}
                  onPlace={onPlace}
                />
              );
            })}
          </ul>
          {!lock && live.length > 0 && (
            <button
              className={sure ? "unit-reset sure" : "unit-reset"}
              onClick={() => {
                if (!sure) return setSure(true);
                onLosses([]);
                setSure(false);
              }}
            >
              {sure ? tr("Точно сбросить все потери?") : tr("Сбросить все потери")}
            </button>
          )}
          {deck.fob.length > 0 && (
            <>
              <h4>{tr("Постройки FOB")}</h4>
              <ul>
                {deck.fob.map((v, i) => (
                  <Row
                    key={i}
                    n={v.n}
                    name={v.name}
                    label={tr(v.name)}
                    type={buildIcon(v.name)}
                    side={tab}
                    used={used(v.name)}
                    onPlace={onPlace}
                  />
                ))}
              </ul>
            </>
          )}
          {deck.perks.length > 0 && (
            <p className="muted">{deck.perks.map((p) => tr(p)).join(", ")}</p>
          )}
        </div>
      )}
    </section>
  );
}
