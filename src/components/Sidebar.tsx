import type { MapInfo } from "../map/maps";
import { gridRef } from "../map/grid";
import { iconUrl, objectInfo, type Placed } from "../objects";
import Dropdown from "./Dropdown";

type Props = {
  map: MapInfo;
  objects: Placed[];
  showGrid: boolean;
  onShowGrid: (show: boolean) => void;
  onRemove: (id: string) => void;
};

const km = (m: number) => (m / 1000).toFixed(1);

export default function Sidebar({
  map,
  objects,
  showGrid,
  onShowGrid,
  onRemove,
}: Props) {
  return (
    <aside className="panel sidebar">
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
        <label className="check disabled">
          <input type="checkbox" disabled />
          Точки захвата
        </label>
        <Dropdown disabled options={[]} placeholder="Слой игры (скоро)" />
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
