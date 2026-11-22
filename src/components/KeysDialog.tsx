import { useEffect } from "react";
import { createPortal } from "react-dom";
import { tr } from "../i18n";

type Props = { rows: [string, string][]; onClose: () => void };

export default function KeysDialog({ rows, onClose }: Props) {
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
        <div className="dialog-actions">
          <button onClick={onClose}>{tr("Закрыть")}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
