import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { BUILD } from "../build";
import { tr } from "../i18n";
import { useNotices } from "../notices";
import type { Hint } from "../hints";
import type { ToolId } from "../tools";
import CalcLegend from "./CalcLegend";
import { HintRows } from "./Keys";
import ToolIcon from "./ToolIcon";

export type KeySection = { id: ToolId | "all"; title: string; rows: Hint[] };

type Props = {
  sections: KeySection[];
  hints: boolean;
  onHints: (v: boolean) => void;
  langs: ReactNode;
  onTour: () => void;
  onReport: () => void;
  onMine: () => void;
  onClose: () => void;
  onCredits: () => void;
};

export default function KeysDialog({
  sections,
  hints,
  onHints,
  langs,
  onClose,
  onTour,
  onReport,
  onMine,
  onCredits,
}: Props) {
  const unread = useNotices().filter((n) => !n.read).length;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="backdrop" onMouseDown={onClose}>
      <div
        className="dialog keys"
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2>{tr("Управление")}</h2>
        <div className="keys-list">
          {sections.map((s) => (
            <section key={s.id}>
              <h3>
                {s.id !== "all" && (
                  <span className="keys-tool">
                    <ToolIcon id={s.id} />
                  </span>
                )}
                {s.title}
              </h3>
              <HintRows rows={s.rows} />
              {s.id === "calc" && <CalcLegend />}
            </section>
          ))}
        </div>
        <div className="keys-set">
          <label className="check">
            <input type="checkbox" checked={hints} onChange={(e) => onHints(e.target.checked)} />
            {tr("Показывать подсказки")}
          </label>
          {langs}
        </div>
        <div className="keys-help">
          <span>{tr("Нашёл баг или что-то неудобно?")}</span>
          <button onClick={onReport}>{tr("Сообщить о проблеме")}</button>
          <button onClick={onMine}>
            {tr("Мои обращения")}
            {unread > 0 && <span className="badge inline">{unread}</span>}
          </button>
        </div>
        <div className="dialog-actions">
          <button onClick={onTour}>{tr("Пройти обучение")}</button>
          <button className="credits-btn" onClick={onCredits}>
            {tr("Авторы")}
          </button>
          <button onClick={onClose}>{tr("Закрыть")}</button>
        </div>
        <p className="keys-build">{BUILD}</p>
      </div>
    </div>,
    document.body,
  );
}
