import { useEffect } from "react";
import { createPortal } from "react-dom";
import { tr } from "../i18n";

type Props = {
  rows: [string, string][];
  hints: boolean;
  onHints: (v: boolean) => void;
  onClose: () => void;
  onCredits: () => void;
};

export default function KeysDialog({ rows, hints, onHints, onClose, onCredits }: Props) {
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
        <dl>
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <label className="check">
          <input type="checkbox" checked={hints} onChange={(e) => onHints(e.target.checked)} />
          {tr("Показывать подсказки")}
        </label>
        <div className="dialog-actions">
          <button className="credits-btn" onClick={onCredits}>
            <i className="radar-ic" />
            {tr("Авторы")}
          </button>
          <button onClick={onClose}>{tr("Закрыть")}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
