import { useState } from "react";
import { iconUrl, sideInfo, type Placed, type Side } from "../objects";
import {
  FACTIONS,
  UNIT_TYPES,
  buildIcon,
  findUnit,
  vehIcon,
  type Team,
  type Teams as TeamsState,
} from "../units";
import Dropdown from "./Dropdown";

type Props = {
  teams: TeamsState;
  objects: Placed[];
  onChange: (teams: TeamsState) => void;
  onPlace: (type: string, side: Side, name: string) => void;
};

type RowProps = {
  n: number;
  name: string;
  label?: string;
  type: string;
  side: Side;
  used: number;
  extra?: string;
  onPlace: Props["onPlace"];
};

function Row({ n, name, label, type, side, used, extra, onPlace }: RowProps) {
  return (
    <li
      className={used >= n ? "pick full" : "pick"}
      title="Поставить на карту"
      onClick={() => onPlace(type, side, name)}
    >
      <img src={iconUrl(type, side)} alt="" />
      <span className="unit-n">{used ? `${used}/${n}` : n}</span>
      <span className="grow">{label ?? name}</span>
      {extra && <span className="muted">{extra}</span>}
    </li>
  );
}

const FACTION_OPTS = FACTIONS.map((f) => ({ value: f, label: f }));

export default function Teams({ teams, objects, onChange, onPlace }: Props) {
  const [tab, setTab] = useState<keyof TeamsState>("blue");
  const team = teams[tab];
  const unit = findUnit(team.faction, team.type);
  const def = !!team.def && !!unit?.def;
  const deck = def ? unit!.def! : unit;
  const set = (t: Team) => onChange({ ...teams, [tab]: t });
  const used = (name: string) =>
    objects.filter((o) => o.side === tab && o.name === name).length;

  return (
    <section>
      <div className="sides">
        {(["blue", "red"] as const).map((s) => (
          <button
            key={s}
            className={s === tab ? "side active" : "side"}
            onClick={() => setTab(s)}
          >
            <i style={{ background: sideInfo(s).color }} />
            {sideInfo(s).name}
          </button>
        ))}
      </div>
      <Dropdown
        value={team.faction}
        options={FACTION_OPTS}
        placeholder="Фракция"
        onChange={(f) =>
          set({
            ...team,
            faction: f,
            type: findUnit(f, team.type) ? team.type : UNIT_TYPES[0],
          })
        }
      />
      {team.faction ? (
        <div className="unit-types">
          {UNIT_TYPES.map((t) => (
            <button
              key={t}
              className={t === team.type ? "mv active" : "mv"}
              disabled={!findUnit(team.faction, t)}
              onClick={() => set({ ...team, type: t })}
            >
              {t}
            </button>
          ))}
        </div>
      ) : (
        <p className="muted" style={{ marginTop: 6 }}>
          Выбери фракцию, чтобы увидеть состав колоды
        </p>
      )}
      {unit && deck && (
        <div className="unit">
          <b>{unit.name}</b>
          <div className="roles">
            <button
              className={def ? "mv" : "mv active"}
              onClick={() => set({ ...team, def: false })}
            >
              Атака
            </button>
            <button
              className={def ? "mv active" : "mv"}
              disabled={!unit.def}
              title={unit.def ? "Оборона в Invasion" : "В обороне не бывает"}
              onClick={() => set({ ...team, def: true })}
            >
              Оборона
            </button>
          </div>
          <p className="muted">Клик по строке: поставить на карту</p>
          <h4>Техника</h4>
          <ul>
            {deck.vehicles.map((v, i) => (
              <Row
                key={i}
                n={v.n}
                name={v.delay ? `${v.name} (${v.delay} мин)` : v.name}
                label={v.name}
                type={vehIcon(v.name)}
                side={tab}
                used={used(v.delay ? `${v.name} (${v.delay} мин)` : v.name)}
                extra={v.delay ? `${v.delay} мин` : undefined}
                onPlace={onPlace}
              />
            ))}
          </ul>
          {deck.fob.length > 0 && (
            <>
              <h4>Постройки FOB</h4>
              <ul>
                {deck.fob.map((v, i) => (
                  <Row
                    key={i}
                    n={v.n}
                    name={v.name}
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
            <p className="muted">{deck.perks.join(", ")}</p>
          )}
        </div>
      )}
    </section>
  );
}
