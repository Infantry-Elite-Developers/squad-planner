import { useEffect, useRef, useState, type ReactNode } from "react";
import { tr } from "../i18n";

export type ToastKind = "info" | "ok" | "err";
export type ToastItem = { key: number; body: ReactNode; kind: ToastKind; ms: number };

export default function Toast({ t, onClose }: { t: ToastItem; onClose: () => void }) {
  const [paused, setPaused] = useState(false);
  const left = useRef(t.ms);

  useEffect(() => {
    if (paused) return;
    const start = Date.now();
    const id = window.setTimeout(onClose, left.current);
    return () => {
      clearTimeout(id);
      left.current -= Date.now() - start;
    };
  }, [paused, onClose]);

  return (
    <div
      className={`toast ${t.kind}`}
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onClick={onClose}
    >
      <i className="toast-ic" aria-hidden="true" />
      <div className="toast-body">{t.body}</div>
      <button className="toast-x" aria-label={tr("Закрыть")}>
        ×
      </button>
      <span
        className="toast-bar"
        style={{
          animationDuration: `${t.ms}ms`,
          animationPlayState: paused ? "paused" : "running",
        }}
      />
    </div>
  );
}
