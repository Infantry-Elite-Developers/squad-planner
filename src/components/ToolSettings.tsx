import { tr } from "../i18n";
import type { MoveClass } from "../speeds";
import type { ToolPrefs } from "../toolPrefs";
import type { ToolId } from "../tools";
import CmdPicker from "./CmdPicker";
import LineSpeed from "./LineSpeed";
import type { Teams } from "../units";
type Props = {
  tool: ToolId;
  prefs: ToolPrefs;
  mvs: MoveClass[];
  onMvs: (v: MoveClass[]) => void;
  cmdPick: string;
  teams: Teams;
};

export default function ToolSettings({ tool, prefs, mvs, onMvs, cmdPick, teams }: Props) {
  const {
    setCmdAbility,
    cmdSize,
    setCmdSize,
    fireMode,
    setFireMode,
    fireColor,
    setFireColor,
    fireSize,
    setFireSize,
    fireAngle,
    setFireAngle,
    brushColor,
    setBrushColor,
    brushWidth,
    setBrushWidth,
  } = prefs;
  return tool === "arrow" || tool === "route" ? (
    <LineSpeed mvs={mvs} onChange={onMvs} />
  ) : tool === "cmd" ? (
    <CmdPicker
      pick={cmdPick}
      teams={teams}
      size={cmdSize}
      onChange={setCmdAbility}
      onSize={setCmdSize}
    />
  ) : tool === "fire" ? (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="fire-pick">
        {(["mortar", "rocket", "sector"] as const).map((k) => (
          <button
            key={k}
            className={k === fireMode ? "mv active" : "mv"}
            onClick={() => {
              setFireMode(k);
              setFireSize(0);
            }}
          >
            {k === "mortar" ? tr("Миномёты") : k === "rocket" ? tr("Ракеты") : tr("Сектор")}
          </button>
        ))}
        <span className="fire-cols">
          {[undefined, "#e3343b", "#1e9ce6", "#3db04a", "#f5d90a", "#a970ff"].map((c) => (
            <button
              key={c ?? "auto"}
              className={c === fireColor ? "sqd-col on" : "sqd-col"}
              style={{
                background: c ?? "linear-gradient(135deg, #ff8a1f 50%, #f0506e 50%)",
              }}
              title={c ? tr("Цвет новой зоны") : tr("Цвет по умолчанию")}
              onClick={() => setFireColor(c)}
            />
          ))}
        </span>
      </div>
      <div className="fire-pick">
        <span className="muted" style={{ fontSize: 12 }}>
          {fireMode === "sector" ? tr("Дальность") : tr("Диаметр")}:
        </span>
        {(fireMode === "sector" ? [0, 150, 300, 600, 1000] : [0, 50, 100, 200, 300]).map((v) => (
          <button
            key={v}
            className={fireSize === v ? "mv active" : "mv"}
            onClick={() => setFireSize(v)}
          >
            {v ? `${v} ${tr("м")}` : tr("Авто")}
          </button>
        ))}
      </div>
      {fireMode === "sector" && (
        <div className="fire-pick">
          <span className="muted" style={{ fontSize: 12 }}>
            {tr("Угол")}:
          </span>
          {[15, 20, 30, 45, 60].map((w) => (
            <button
              key={w}
              className={fireAngle === w ? "mv active" : "mv"}
              onClick={() => setFireAngle(w)}
            >
              {w}°
            </button>
          ))}
        </div>
      )}
    </div>
  ) : tool === "brush" ? (
    <div className="fire-pick">
      {[
        { w: 2, label: "S" },
        { w: 4, label: "M" },
        { w: 7, label: "L" },
        { w: 12, label: "XL" },
      ].map(({ w, label }) => (
        <button
          key={w}
          className={w === brushWidth ? "mv active" : "mv"}
          title={tr("Толщина кисти")}
          onClick={() => setBrushWidth(w)}
        >
          {label}
        </button>
      ))}
      <span className="fire-cols">
        {["#e3343b", "#1e9ce6", "#3db04a", "#f5d90a", "#a970ff", "#ffffff"].map((c) => (
          <button
            key={c}
            className={c === brushColor ? "sqd-col on" : "sqd-col"}
            style={{ background: c }}
            title={tr("Цвет кисти")}
            onClick={() => setBrushColor(c)}
          />
        ))}
      </span>
    </div>
  ) : null;
}
