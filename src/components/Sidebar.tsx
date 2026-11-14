import type { MapInfo } from "../map/maps";

type Props = {
  map: MapInfo;
  showGrid: boolean;
  onShowGrid: (show: boolean) => void;
};

const km = (m: number) => (m / 1000).toFixed(1);

export default function Sidebar({ map, showGrid, onShowGrid }: Props) {
  return (
    <aside className="sidebar">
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
        <select disabled>
          <option>Слой игры (скоро)</option>
        </select>
      </section>
      <section>
        <h3>Объекты</h3>
        <p className="muted">Пока ничего нет</p>
      </section>
    </aside>
  );
}
