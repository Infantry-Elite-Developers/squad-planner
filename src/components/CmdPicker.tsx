import type { ReactNode } from "react";
import { tr } from "../i18n";
import {
  ABILITIES,
  FACTION_CMD,
  abilityIcon,
  abilityInfo,
  cmdInfo,
  cmdSides,
} from "../cmd";
import { sideInfo } from "../objects";
import type { Teams } from "../units";

type Props = { pick: string; teams: Teams; onChange: (pick: string) => void };

const KINDS = [
  { name: "Артиллерия", kinds: ["arty", "carpet", "mortar"] },
  { name: "Авиаудары", kinds: ["plane"] },
  { name: "Разведка БПЛА", kinds: ["uav"] },
];

const grouped = (ids: string[], f: (id: string) => ReactNode) =>
  KINDS.map((g) => {
    const list = ids.filter((id) => g.kinds.includes(abilityInfo(id).kind));
    return list.length ? (
      <div key={g.name}>
        <div className="cmd-g">{tr(g.name)}</div>
        <div className="cmd-list">{list.map(f)}</div>
      </div>
    ) : null;
  });

export default function CmdPicker({ pick, teams, onChange }: Props) {
  const sides = cmdSides(teams);
  const ability = pick.split(":").pop()!;
  const btn = (id: string, key = id) => (
    <button
      key={key}
      className={key === pick ? "mv cmd-btn active" : "mv cmd-btn"}
      onClick={() => onChange(key)}
    >
      <img src={abilityIcon(id)} alt="" />
      {abilityInfo(id).name}
    </button>
  );
  return (
    <section>
      <h3>{tr("Абилки командира")}</h3>
      {sides.length ? (
        sides.map((s) => {
          const ids = FACTION_CMD[teams[s].faction] ?? [];
          return (
            <div key={s}>
              <h4>
                {sideInfo(s).name}: {teams[s].faction}
              </h4>
              {ids.length ? (
                grouped(ids, (id) => btn(id, `${s}:${id}`))
              ) : (
                <p className="muted">
                  {tr("Нет данных по абилкам этой фракции")}
                </p>
              )}
            </div>
          );
        })
      ) : (
        <>
          {grouped(
            ABILITIES.map((a) => a.id),
            (id) => btn(id),
          )}
          <p className="muted tip" style={{ marginTop: 6 }}>
            {tr(
              "Выбери фракции на вкладке Фракции, чтобы оставить только их абилки",
            )}
          </p>
        </>
      )}
      {ability && (
        <p className="muted" style={{ marginTop: 6 }}>
          {cmdInfo(abilityInfo(ability).kind).hint}
        </p>
      )}
    </section>
  );
}
