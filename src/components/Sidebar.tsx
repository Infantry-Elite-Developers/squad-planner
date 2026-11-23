import { tr } from "../i18n";
import { useState, type ReactNode } from "react";
import { gridRef } from "../map/grid";
import { iconUrl, sideInfo, type Placed, type Side } from "../objects";
import { Name } from "../labels";
import type { Teams as TeamsState } from "../units";
import Teams from "./Teams";

type Props = {
  objects: Placed[];
  colors: Record<number, string>;
  layers?: ReactNode;
  tactics?: ReactNode;
  teams: TeamsState;
  onTeams: (teams: TeamsState) => void;
  invasion: boolean;
  layer: string;
  onPlace: (type: string, side: Side, name: string) => void;
  onRemove: (id: string) => void;
  open?: boolean;
  shut?: boolean;
  editor?: ReactNode;
};

type Tab = "teams" | "objects" | "tactics" | "layers";

const TABS: { id: Tab; name: string }[] = [
  { id: "teams", name: tr("Фракции") },
  { id: "objects", name: tr("Объекты") },
  { id: "tactics", name: tr("Тактики") },
  { id: "layers", name: tr("Слои") },
];

export default function Sidebar({
  objects,
  colors,
  layers,
  tactics,
  teams,
  onTeams,
  invasion,
  layer,
  onPlace,
  onRemove,
  open,
  shut,
  editor,
}: Props) {
  const [tab, setTab] = useState<Tab>("teams");
  return (
    <aside className={`panel sidebar${open ? " open" : ""}${shut ? " shut" : ""}`}>
      {editor}
      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab${t.id === tab ? " active" : ""}${t.id === "layers" ? " m-only" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.id === "objects" ? `${t.name} (${objects.length})` : t.name}
          </button>
        ))}
      </div>
      {tab === "teams" && (
        <Teams teams={teams} invasion={invasion} layer={layer} onChange={onTeams} onPlace={onPlace} />
      )}
      {tab === "layers" && <section className="m-layers">{layers}</section>}
      {tab === "tactics" && tactics}
      {tab === "objects" && (
        <section>
          {objects.length === 0 ? (
            <p className="muted">{tr("Пока ничего нет")}</p>
          ) : (
            (["blue", "red"] as const).map((s) => {
              const list = objects.filter((o) => (o.side === "red") === (s === "red"));
              if (!list.length) return null;
              return (
                <div key={s}>
                  <h4>
                    {sideInfo(s).name} <span className="muted">{list.length}</span>
                  </h4>
                  <ul className="placed">
                    {list.map((o) => (
                      <li key={o.id}>
                        <img src={iconUrl(o.type, o.side)} alt="" />
                        <span className="grow">
                          <Name o={o} />
                        </span>
                        {o.g && o.g > 0 ? (
                          <span className="sqd-n" style={{ background: colors[o.g] }}>
                            {o.g}
                          </span>
                        ) : null}
                        <span className="muted">{gridRef(o.x, o.y)}</span>
                        <button title={tr("Удалить")} onClick={() => onRemove(o.id)}>
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </section>
      )}
    </aside>
  );
}
