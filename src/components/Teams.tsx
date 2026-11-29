import { tr } from "../i18n";
import { useState } from "react";
import { iconUrl, sideInfo, type Side } from "../objects";
import { useLabels } from "../labels";
import {
  FACTIONS,
  factionName,
  UNIT_TYPES,
  buildIcon,
  deckOf,
  findUnit,
  layerDefault,
  resolveTeams,
  teamIndex,
  unitLabel,
  vehIcon,
  type Team,
  type Teams as TeamsState,
} from "../units";
import Dropdown from "./Dropdown";

type Props = {
  teams: TeamsState;
  invasion: boolean;
  layer: string;
  us: 0 | 1;
  onChange: (teams: TeamsState) => void;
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
        <span className="stat-delay">
          {tr("Появится на {d}-й минуте", { d: v.delay })}
        </span>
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
  onPlace: Props["onPlace"];
};

function Row({ n, name, label, type, side, used, veh, onPlace }: RowProps) {
  return (
    <li
      className={used >= n ? "pick full" : "pick"}
      title={tr("Поставить на карту")}
      onClick={() => onPlace(type, side, name)}
    >
      <img src={iconUrl(type, side)} alt="" />
      <span className="grow">
        <span className="pick-top">
          <span className="pick-name">{label ?? name}</span>
          <span className={used ? "unit-n on" : "unit-n"}>
            {used ? `${used}/${n}` : `×${n}`}
          </span>
        </span>
        {veh && <Stats v={veh} />}
      </span>
    </li>
  );
}

export default function Teams({
  teams,
  invasion,
  layer,
  us,
  onChange,
  onPlace,
}: Props) {
  const [tab, setTab] = useState<keyof TeamsState>("blue");
  const team = teams[tab];
  const cur = resolveTeams(teams, layer, invasion, us)[tab];
  const unit = findUnit(team.faction, team.type, layer, cur.team);
  const deck = deckOf(cur);
  const dflt = cur.team === undefined ? null : layerDefault(layer, cur.team);
  const factions = FACTIONS.filter((f) =>
    UNIT_TYPES.some((t) => findUnit(f, t, layer, cur.team)),
  ).sort((a, b) => Number(b === dflt?.faction) - Number(a === dflt?.faction));
  const set = (t: Team) => onChange({ ...teams, [tab]: t });
  const fit = (t: Team, idx: 0 | 1): Team => {
    if (!t.faction || findUnit(t.faction, t.type, layer, idx)) return t;
    const type = UNIT_TYPES.find((x) => findUnit(t.faction, x, layer, idx));
    return type ? { ...t, type } : { ...t, faction: "", type: "" };
  };
  const role = (d: boolean) => set(fit({ ...team, def: d }, teamIndex(layer, d)));
  const counts = useLabels().used;
  const used = (key: string) => counts[`${tab}|${key}`] ?? 0;
  const cmd = deck?.cmd ?? unit?.cmd;

  return (
    <section>
      <div className="sides">
        {(["blue", "red"] as const).map((s) => (
          <button
            key={s}
            className={`side ${s}${s === tab ? " active" : ""}`}
            onClick={() => setTab(s)}
          >
            <i style={{ background: sideInfo(s).color }} />
            {sideInfo(s).name}
          </button>
        ))}
      </div>
      {invasion && (
        <div className="roles">
          <button className={cur.def ? "mv" : "mv active"} onClick={() => role(false)}>
            {tr("Атака")}
          </button>
          <button className={cur.def ? "mv active" : "mv"} onClick={() => role(true)}>
            {tr("Оборона")}
          </button>
        </div>
      )}
      <Dropdown
        value={team.faction}
        options={[
          { value: "", label: tr("Без фракции") },
          ...factions.map((f) => ({ value: f, label: factionName(f) })),
        ]}
        placeholder={tr("Фракция")}
        onChange={(f) =>
          set({
            ...team,
            faction: f,
            type: f
              ? findUnit(f, team.type, layer, cur.team)
                ? team.type
                : (UNIT_TYPES.find((t) => findUnit(f, t, layer, cur.team)) ?? "")
              : "",
          })
        }
      />
      {team.faction && unit ? (
        <div className="unit-types">
          {UNIT_TYPES.map((t) => {
            const u = findUnit(team.faction, t, layer, cur.team);
            return (
              u && (
                <button
                  key={t}
                  className={t === team.type ? "mv active" : "mv"}
                  title={tr(u.name)}
                  onClick={() => set({ ...team, type: t })}
                >
                  {unitLabel(t, u)}
                </button>
              )
            );
          })}
        </div>
      ) : (
        <>
          {team.faction && (
            <p className="muted" style={{ marginTop: 6 }}>
              {tr("На этом слое у этой команды нет {faction}, выбери другую фракцию", { faction: team.faction })}
            </p>
          )}
          {dflt ? (
            <div className="team-default">
              <span>
                {tr("По умолчанию на слое")}: <b>{factionName(dflt.faction)}</b>, {tr(dflt.type)}
              </span>
              <button onClick={() => set({ ...team, ...dflt })}>{tr("Взять")}</button>
            </div>
          ) : (
            !team.faction && (
              <p className="muted" style={{ marginTop: 6 }}>
                {tr("Выбери фракцию, чтобы увидеть её деку")}
              </p>
            )
          )}
        </>
      )}
      {unit && deck && (
        <div className="unit">
          <b>{tr(unit.name)}</b>
          <p className="muted tip">
            {tr("Клик по строке: поставить на карту")}
          </p>
          <h4>{tr("Техника")}</h4>
          <ul>
            {deck.vehicles.map((v, i) => (
              <Row
                key={i}
                n={v.n}
                name={v.delay ? `${v.name} (${v.delay} мин)` : v.name}
                label={tr(v.name)}
                type={vehIcon(v)}
                side={tab}
                used={used(v.delay ? `${v.name} (${v.delay} мин)` : v.name)}
                veh={v}
                onPlace={onPlace}
              />
            ))}
          </ul>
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
          {cmd && cmd.length > 0 && (
            <>
              <h4>{tr("Абилки командира")}</h4>
              <ul className="cmd-list">
                {cmd.map((c) => (
                  <li key={c.name}>
                    <span className="grow">{tr(c.name)}</span>
                    <span className="unit-n">{`${c.delay} ${tr("мин")}`}</span>
                  </li>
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
