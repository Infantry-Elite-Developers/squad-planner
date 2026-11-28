import { tr } from "../i18n";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

type Props = {
  title: string;
  text: string;
  confirm: string;
  onConfirm: () => void;
  onCancel: () => void;
  extra?: string;
  extraClass?: string;
  onExtra?: () => void;
};

export default function ConfirmDialog({
  title,
  text,
  confirm,
  onConfirm,
  onCancel,
  extra,
  extraClass,
  onExtra,
}: Props) {
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return createPortal(
    <div className="backdrop" onMouseDown={onCancel}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2>{title}</h2>
        <p>{text}</p>
        <div className="dialog-actions">
          <button ref={cancel} onClick={onCancel}>
            {tr("Отмена")}
          </button>
          <button className="danger" onClick={onConfirm}>
            {confirm}
          </button>
          {extra && onExtra && (
            <button className={extraClass} onClick={onExtra}>
              {extra}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
