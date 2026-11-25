import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { tr } from "../i18n";

type Props = {
  text: string;
  named: boolean;
  busy: boolean;
  onSave: (name: string) => void;
  onDrop: () => void;
  onCancel: () => void;
};

export default function SaveDialog({ text, named, busy, onSave, onDrop, onCancel }: Props) {
  const [name, setName] = useState("");
  const ok = named || !!name.trim();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return createPortal(
    <div className="backdrop" onMouseDown={onCancel}>
      <div
        className="dialog save-ask"
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2>{tr("Сохранить изменения?")}</h2>
        <p>{text}</p>
        {!named && (
          <input
            autoFocus
            value={name}
            maxLength={80}
            placeholder={tr("Название тактики")}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && ok && !busy && onSave(name.trim())}
          />
        )}
        <div className="dialog-actions">
          <button onClick={onCancel}>{tr("Отмена")}</button>
          <button className="danger" disabled={busy} onClick={onDrop}>
            {tr("Не сохранять")}
          </button>
          <button className="primary" disabled={!ok || busy} onClick={() => onSave(name.trim())}>
            {tr("Сохранить")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
