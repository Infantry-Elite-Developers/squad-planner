import { tr } from "../i18n";
import { useState, type ReactNode } from "react";
import type { Layer } from "../data/types";
import type { MapInfo } from "../map/maps";
import { gridRef } from "../map/grid";
import { iconUrl, type Placed, type Side } from "../objects";
import { Name } from "../labels";
import type { Teams as TeamsState } from "../units";
import Dropdown from "./Dropdown";
import Teams from "./Teams";

type Props = {
  map: MapInfo;
  objects: Placed[];
  showGrid: boolean;
  onShowGrid: (show: boolean) => void;
  layerOpts: { value: string; label: string }[];
  layerId: string;
  onLayer: (id: string) => void;
  layer?: Layer;
  us: 0 | 1 | null;
  showPts: boolean;
  onShowPts: (show: boolean) => void;
  canReset: boolean;
  onResetPts: () => void;
  teams: TeamsState;
  onTeams: (teams: TeamsState) => void;
  onPlace: (type: string, side: Side, name: string) => void;
  onRemove: (id: string) => void;
  open?: boolean;
  shut?: boolean;
  editor?: ReactNode;
};

type Tab = "map" | "teams" | "objects";

const TABS: { id: Tab; name: string }[] = [
  { id: "map", name: tr("Карта") },
  { id: "teams", name: tr("Фракции") },
  { id: "objects", name: tr("Объекты") },
];

const km = (m: number) => (m / 1000).toFixed(1);

export default function Sidebar({
  map,
  objects,
  showGrid,
  onShowGrid,
  layerOpts,
  layerId,
  onLayer,
  layer,
  us,
  showPts,
  onShowPts,
  canReset,
  onResetPts,
  teams,
  onTeams,
  onPlace,
  onRemove,
  open,
  shut,
  editor,
}: Props) {
  const [tab, setTab] = useState<Tab>("map");
  const hint = !layer
    ? null
    : layer.mode === "AAS"
      ? tr("Клик по мейну: считать номера от него")
      : tr("Кликай выпавшие точки. Клик по мейну: считать от него");
  return (
    <aside className={`panel sidebar${open ? " open" : ""}${shut ? " shut" : ""}`}>
      {editor}
      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={t.id === tab ? "tab active" : "tab"}
            onClick={() => setTab(t.id)}
          >
            {t.id === "objects" ? `${t.name} (${objects.length})` : t.name}
          </button>
        ))}
      </div>
      {tab === "map" && (
        <>
          <section>
            <h3>{tr("Карта")}</h3>
            <div className="row">
              <span>{map.name}</span>
              <span className="muted">
                {km(map.width)} x {km(map.height)} {tr("км")}
              </span>
            </div>
          </section>
          <section>
            <h3>{tr("Слои")}</h3>
            <label className="check">
              <input
                type="checkbox"
                checked={showGrid}
                onChange={(e) => onShowGrid(e.target.checked)}
              />
              {tr("Сетка 300 м")}
            </label>
            <label className={layerOpts.length ? "check" : "check disabled"}>
              <input
                type="checkbox"
                disabled={!layerOpts.length}
                checked={showPts && layerOpts.length > 0}
                onChange={(e) => onShowPts(e.target.checked)}
              />
              {tr("Точки захвата")}
            </label>
            <Dropdown
              value={layerId}
              options={layerOpts}
              disabled={!layerOpts.length}
              placeholder={tr("Нет данных слоёв")}
              onChange={onLayer}
            />
            {showPts && hint && <p className="muted" style={{ marginTop: 6 }}>{hint}</p>}
            {showPts && canReset && (
              <button style={{ marginTop: 6 }} onClick={onResetPts}>{tr("Сбросить точки")}</button>
            )}
          </section>
        </>
      )}
      {tab === "teams" && (
        <Teams teams={teams} onChange={onTeams} onPlace={onPlace} />
      )}
      {tab === "objects" && (
        <section>
          {objects.length === 0 ? (
            <p className="muted">{tr("Пока ничего нет")}</p>
          ) : (
            <ul className="placed">
              {objects.map((o) => (
                <li key={o.id}>
                  <img src={iconUrl(o.type, o.side)} alt="" />
                  <span className="grow">
                    <Name o={o} />
                  </span>
                  <span className="muted">{gridRef(o.x, o.y)}</span>
                  <button title={tr("Удалить")} onClick={() => onRemove(o.id)}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </aside>
  );
}
