import type { ReactNode } from "react";
import { tr } from "../i18n";
import {
  ABILITIES,
  abilityIcon,
  abilityInfo,
  abilityRange,
  cmdSides,
  isCircle,
  sizeOf,
  sizeSteps,
  teamCmd,
} from "../cmd";
import { sideInfo } from "../objects";
import type { Teams } from "../units";

type Props = {
  pick: string;
  teams: Teams;
  size: number;
  onChange: (pick: string) => void;
  onSize: (size: number) => void;
};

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

export default function CmdPicker({ pick, teams, size, onChange, onSize }: Props) {
  const sides = cmdSides(teams);
  const ability = pick.split(":").pop()!;
  const info = ability ? abilityRange(ability) : null;
  const steps = info ? sizeSteps(ability) : [];
  const fixed = info ? info.min === info.max : false;
  const activeSize = info ? sizeOf(ability, size) : 0;
  const btn = (id: string, key = id) => (
    <button
      key={key}
      className={key === pick ? "mv cmd-btn active" : "mv cmd-btn"}
      onClick={() => {
        onChange(key);
        onSize(sizeOf(id, size));
      }}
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
          const ids = teamCmd(teams[s]);
          return (
            <div key={s}>
              <h4>
                {sideInfo(s).name}: {teams[s].faction}
              </h4>
              {ids.length ? (
                grouped(ids, (id) => btn(id, `${s}:${id}`))
              ) : (
                <p className="muted">{tr("Нет данных по абилкам этой фракции")}</p>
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
            {tr("Выбери фракции на вкладке Фракции, чтобы оставить только их абилки")}
          </p>
        </>
      )}
      {info && (
        <>
          <div className="cmd-g">{isCircle(info.id) ? tr("Диаметр") : tr("Длина")}</div>
          <div className="fire-pick">
            {!fixed && (
              <button className={activeSize === 0 ? "mv active" : "mv"} onClick={() => onSize(0)}>
                {tr("Авто")}
              </button>
            )}
            {steps.map((v) => (
              <button
                key={v}
                className={activeSize === v ? "mv active" : "mv"}
                onClick={() => onSize(v)}
              >
                {v} {tr("м")}
              </button>
            ))}
          </div>
          <p className="muted" style={{ marginTop: 6 }}>
            {info.hint}
          </p>
        </>
      )}
    </section>
  );
}
