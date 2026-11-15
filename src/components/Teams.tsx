import { useState } from "react";
import { sideInfo } from "../objects";
import {
  FACTIONS,
  UNIT_TYPES,
  findUnit,
  type Team,
  type Teams as TeamsState,
} from "../units";
import Dropdown from "./Dropdown";

type Props = { teams: TeamsState; onChange: (teams: TeamsState) => void };

const FACTION_OPTS = FACTIONS.map((f) => ({ value: f, label: f }));

export default function Teams({ teams, onChange }: Props) {
  const [tab, setTab] = useState<keyof TeamsState>("blue");
  const team = teams[tab];
  const unit = findUnit(team.faction, team.type);
  const def = !!team.def && !!unit?.def;
  const deck = def ? unit!.def! : unit;
  const set = (t: Team) => onChange({ ...teams, [tab]: t });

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
          <h4>Техника</h4>
          <ul>
            {deck.vehicles.map((v, i) => (
              <li key={i}>
                <span className="unit-n">{v.n}</span>
                <span className="grow">{v.name}</span>
                {v.delay ? <span className="muted">{v.delay} мин</span> : null}
              </li>
            ))}
          </ul>
          {deck.fob.length > 0 && (
            <>
              <h4>Постройки FOB</h4>
              <ul>
                {deck.fob.map((v, i) => (
                  <li key={i}>
                    <span className="unit-n">{v.n}</span>
                    <span className="grow">{v.name}</span>
                  </li>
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
