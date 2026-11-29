import { tr } from "../i18n";
import { useState } from "react";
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
import {
  isFactionAllowedOnLayer,
  isUnitAllowedOnLayer,
} from "../layerFactions";
type Props = {
  teams: TeamsState;
  invasion: boolean;
  layer: string;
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
  onChange,
  onPlace,
}: Props) {
  const [tab, setTab] = useState<keyof TeamsState>("blue");
  const team = teams[tab];
  const unit = findUnit(team.faction, team.type, layer);
  const factionAllowed =
    !team.faction || isFactionAllowedOnLayer(layer, tab, team.faction);
  const typeAllowed =
    !team.faction ||
    !team.type ||
    (!!unit &&
      isUnitAllowedOnLayer(layer, tab, team.faction, team.type, unit.id));
  const activeFaction = factionAllowed && typeAllowed ? team.faction : "";
  const activeType = factionAllowed && typeAllowed ? team.type : "";
  const factions = FACTIONS.filter((f) =>
    UNIT_TYPES.some((t) => findUnit(f, t, layer)),
  );
  const def = invasion && !!team.def && !!unit?.def;
  const deck = def ? unit!.def! : unit;
  const set = (t: Team) => onChange({ ...teams, [tab]: t });
  const counts = useLabels().used;
  const used = (key: string) => counts[`${tab}|${key}`] ?? 0;
  const allFactions = FACTIONS.filter((f) =>
    UNIT_TYPES.some((t) => findUnit(f, t, layer)),
  );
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
      <Dropdown
        value={activeFaction}
        options={[
          { value: "", label: tr("Без фракции") },
          ...allFactions.map((f) => ({
            value: f,
            label: factionName(f),
            disabled: !isFactionAllowedOnLayer(layer, tab, f),
          })),
        ]}
        placeholder={tr("Фракция")}
        onChange={(f) =>
          set({
            ...team,
            faction: f,
            type: f
              ? findUnit(f, team.type, layer)
                ? team.type
                : (UNIT_TYPES.find((t) => findUnit(f, t, layer)) ?? "")
              : "",
          })
        }
      />
      {team.faction ? (
        <div className="unit-types">
          {UNIT_TYPES.map((t) => {
            const u = findUnit(team.faction, t, layer);
            if (!u) return null;
            const allowed = isUnitAllowedOnLayer(
              layer,
              tab,
              team.faction,
              t,
              u.id,
            );
            return (
              <button
                key={t}
                disabled={!allowed}
                className={`${t === team.type ? "mv active" : "mv"}${allowed ? "" : " disabled"}`}
                title={tr(u.name)}
                onClick={() => allowed && set({ ...team, type: t })}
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
          {invasion && (
            <div className="roles">
              <button
                className={def ? "mv" : "mv active"}
                onClick={() => set({ ...team, def: false })}
              >
                {tr("Атака")}
              </button>
              <button
                className={def ? "mv active" : "mv"}
                disabled={!unit.def}
                title={
                  unit.def
                    ? tr("Оборона в Invasion")
                    : tr("В обороне не бывает")
                }
                onClick={() => set({ ...team, def: true })}
              >
                {tr("Оборона")}
              </button>
            </div>
          )}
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
          {deck.perks.length > 0 && (
            <p className="muted">{deck.perks.map((p) => tr(p)).join(", ")}</p>
          )}
        </div>
      )}
    </section>
  );
}
