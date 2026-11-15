import type { Layer } from "../data/types";
import type { MapInfo } from "../map/maps";
import { MOVES, type MoveClass } from "../speeds";
import { gridRef } from "../map/grid";
import { iconUrl, objectInfo, type Placed } from "../objects";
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
  mv: MoveClass;
  onMv: (mv: MoveClass) => void;
  teams: TeamsState;
  onTeams: (teams: TeamsState) => void;
  onRemove: (id: string) => void;
  open?: boolean;
};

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
  mv,
  onMv,
  teams,
  onTeams,
  onRemove,
  open,
}: Props) {
  const hint = !layer
    ? null
    : layer.mode === "AAS"
      ? "Клик по мейну: считать номера от него"
      : "Кликай выпавшие точки. Клик по мейну: считать от него";
  return (
    <aside className={open ? "panel sidebar open" : "panel sidebar"}>
      <section>
        <h3>Карта</h3>
        <div className="row">
          <span>{map.name}</span>
          <span className="muted">
            {km(map.width)} x {km(map.height)} км
          </span>
        </div>
      </section>
      <section>
        <h3>Слои</h3>
        <label className="check">
          <input
            type="checkbox"
            checked={showGrid}
            onChange={(e) => onShowGrid(e.target.checked)}
          />
          Сетка 300 м
        </label>
        <label className={layerOpts.length ? "check" : "check disabled"}>
          <input
            type="checkbox"
            disabled={!layerOpts.length}
            checked={showPts && layerOpts.length > 0}
            onChange={(e) => onShowPts(e.target.checked)}
          />
          Точки захвата
        </label>
        <Dropdown
          value={layerId}
          options={layerOpts}
          disabled={!layerOpts.length}
          placeholder="Нет данных слоёв"
          onChange={onLayer}
        />
        {showPts && hint && <p className="muted" style={{ marginTop: 6 }}>{hint}</p>}
        {showPts && canReset && (
          <button style={{ marginTop: 6 }} onClick={onResetPts}>Сбросить точки</button>
        )}
      </section>
      <Teams teams={teams} onChange={onTeams} />
      <section>
        <h3>Техника для линий</h3>
        <div className="mv-list">
          {MOVES.map((m) => (
            <button
              key={m.id}
              className={m.id === mv ? "mv active" : "mv"}
              title={m.name}
              onClick={() => onMv(m.id)}
            >
              {m.short}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h3>Объекты ({objects.length})</h3>
        {objects.length === 0 ? (
          <p className="muted">Пока ничего нет</p>
        ) : (
          <ul className="placed">
            {objects.map((o) => (
              <li key={o.id}>
                <img src={iconUrl(o.type, o.side)} alt="" />
                <span className="grow">{objectInfo(o.type).name}</span>
                <span className="muted">{gridRef(o.x, o.y)}</span>
                <button title="Удалить" onClick={() => onRemove(o.id)}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
