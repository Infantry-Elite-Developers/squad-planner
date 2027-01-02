import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useEscape } from "../dismiss";
import { tr } from "../i18n";

export default function Missing({ onClose }: { onClose: () => void }) {
  const main = useRef<HTMLButtonElement>(null);
  useEffect(() => main.current?.focus(), []);
  useEscape(onClose);
  return createPortal(
    <div className="backdrop" onMouseDown={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2>{tr("Не удалось открыть")}</h2>
        <p>{tr("Пропала связь или сайт обновился. Обнови страницу, план на карте останется.")}</p>
        <div className="dialog-actions">
          <button onClick={onClose}>{tr("Закрыть")}</button>
          <button className="primary" ref={main} onClick={() => location.reload()}>
            {tr("Обновить")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
