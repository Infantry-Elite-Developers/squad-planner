import { useEffect } from "react";
import { createPortal } from "react-dom";
import text from "../../LICENSE?raw";
import { tr } from "../i18n";

const PARAS = text
  .trim()
  .split(/\n\s*\n/)
  .map((p) => p.replace(/\s*\n\s*/g, " "));

export default function LicenseDialog({ onClose }: { onClose: () => void }) {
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
        className="dialog license"
        role="dialog"
        aria-modal="true"
        aria-labelledby="license-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id="license-title">{tr("Лицензия")}</h2>
        <p>
          {tr(
            "Код планера закрытый, все права защищены: копировать его, ставить у себя и учить на нём нейросети без письменного разрешения нельзя.",
          )}
        </p>
        <div className="license-text">
          {PARAS.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
        <div className="dialog-actions">
          <button onClick={onClose}>{tr("Закрыть")}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
