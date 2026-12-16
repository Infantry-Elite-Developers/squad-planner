import { useState } from "react";
import { tr } from "../i18n";
import type { Layer } from "../data/types";
import Dropdown from "./Dropdown";
import { LayersIcon } from "./Icons";

type Props = {
  showGrid: boolean;
  onShowGrid: (show: boolean) => void;
  grid100: boolean;
  onGrid100: (show: boolean) => void;
  grid33: boolean;
  onGrid33: (show: boolean) => void;
  layerOpts: { value: string; label: string }[];
  layerId: string;
  onLayer: (id: string) => void;
  layer?: Layer;
  showPts: boolean;
  onShowPts: (show: boolean) => void;
  canReset: boolean;
  onResetPts: () => void;
  hexCount?: { ours: number; theirs: number; none: number };
};

export function LayersBody({
  showGrid,
  onShowGrid,
  grid100,
  onGrid100,
  grid33,
  onGrid33,
  layerOpts,
  layerId,
  onLayer,
  layer,
  showPts,
  onShowPts,
  canReset,
  onResetPts,
  hexCount,
}: Props) {
  const hint = !layer
    ? null
    : layer.mode === "AAS"
      ? tr("Нажми на мейн, чтобы считать номера от него")
      : layer.mode === "TC"
        ? tr("Нажми на номер гекса, чтобы сделать его своим, чужим или ничьим. Нажми на мейн, чтобы выбрать, какие свои")
        : layer.mode === "Destruction"
          ? tr("Номер зоны означает фазу, точки внутри показывают, где бывают тайники")
          : tr("Отмечай выпавшие точки. Нажми на мейн, чтобы считать от него");
  return (
    <>
      <h3>{tr("Слои")}</h3>
      <label className="check">
        <input type="checkbox" checked={showGrid} onChange={(e) => onShowGrid(e.target.checked)} />
        {tr("Сетка 300 м")}
      </label>
      <label className={showGrid ? "check" : "check disabled"}>
        <input
          type="checkbox"
          disabled={!showGrid}
          checked={showGrid && grid100}
          onChange={(e) => onGrid100(e.target.checked)}
        />
        {tr("Подсетка 100 м")}
      </label>
      <label className={showGrid ? "check" : "check disabled"}>
        <input
          type="checkbox"
          disabled={!showGrid}
          checked={showGrid && grid33}
          onChange={(e) => onGrid33(e.target.checked)}
        />
        {tr("Подсетка 33 м")}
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
      {showPts && hexCount && (
        <p className="hexcount">
          <span className="us">{tr("Наши {n}", { n: hexCount.ours })}</span>
          <span className="them">{tr("Их {n}", { n: hexCount.theirs })}</span>
          <span>{tr("Ничьи {n}", { n: hexCount.none })}</span>
        </p>
      )}
      {showPts && hint && <p className="muted tip">{hint}</p>}
      {showPts && canReset && (
        <button onClick={onResetPts}>
          {hexCount ? tr("Сбросить гексы") : tr("Сбросить точки")}
        </button>
      )}
    </>
  );
}

export default function Layers(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div className="layers">
      <button
        className={open ? "layers-btn on" : "layers-btn"}
        title={tr("Слои")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <LayersIcon />
        <span className="txt">{tr("Слои")}</span>
      </button>
      {open && (
        <div className="layers-pop">
          <LayersBody {...props} />
        </div>
      )}
    </div>
  );
}
