import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { tr } from "../i18n";
import type { Shared } from "../save";
import { addShare, sendReport, type ReportInfo } from "../tactics";

type Props = {
  info: ReportInfo;
  plan: () => Shared;
  onClose: () => void;
  onDone: (msg: string) => void;
};

const FAIL: Record<string, string> = {
  "429": tr("Слишком часто, попробуй через 10 минут"),
  "503": tr("Отправка пока не настроена"),
};

export default function Report({ info, plan, onClose, onDone }: Props) {
  const [text, setText] = useState("");
  const [attach, setAttach] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const send = async () => {
    setBusy(true);
    try {
      const share = attach
        ? await addShare(plan()).then(
            (r) => r.id,
            () => undefined,
          )
        : undefined;
      await sendReport({ ...info, text: text.trim(), share });
      onDone(tr("Отправлено, спасибо!"));
      onClose();
    } catch (e) {
      onDone(FAIL[(e as Error).message] ?? tr("Не получилось отправить, попробуй ещё раз"));
      setBusy(false);
    }
  };

  return createPortal(
    <div className="backdrop" onMouseDown={onClose}>
      <div
        className="dialog report"
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2>{tr("Сообщить о проблеме")}</h2>
        <p>
          {tr(
            "Опиши, что случилось и что ты делал перед этим. Сообщение уйдёт разработчикам в Discord вместе с твоим ником.",
          )}
        </p>
        <textarea
          autoFocus
          value={text}
          maxLength={1500}
          placeholder={tr("Например: поставил точку на Al Basrah, а она пропала после обновления")}
          onChange={(e) => setText(e.target.value)}
        />
        <label className="check">
          <input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} />
          {tr("Приложить план с карты")}
        </label>
        <div className="dialog-actions">
          <button onClick={onClose}>{tr("Отмена")}</button>
          <button className="primary" disabled={busy || text.trim().length < 3} onClick={send}>
            {tr("Отправить")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
