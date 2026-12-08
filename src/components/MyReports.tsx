import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { locale, tr } from "../i18n";
import type { TicketInfo } from "../tactics";
import { markRead } from "../notices";
import { fetchMine } from "../tickets";
import TicketLog from "./TicketLog";

const NAMES = {
  open: tr("Открыто"),
  work: tr("В работе"),
  done: tr("Готово"),
  nobug: tr("Не баг"),
};

const when = (t: number) =>
  new Date(t).toLocaleString(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function MyReports({ onClose, onNew }: { onClose: () => void; onNew: () => void }) {
  const [list, setList] = useState<TicketInfo[] | null | "err">(null);

  useEffect(() => {
    let alive = true;
    markRead((n) => !n.desk);
    fetchMine().then(
      (l) => alive && setList(l),
      () => alive && setList("err"),
    );
    return () => {
      alive = false;
    };
  }, []);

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
        className="dialog tickets"
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2>{tr("Мои обращения")}</h2>
        {list === null ? (
          <p>{tr("Загрузка...")}</p>
        ) : list === "err" ? (
          <p>{tr("Не удалось загрузить, попробуй позже")}</p>
        ) : !list.length ? (
          <p>{tr("Пока обращений нет. Если что-то сломалось или неудобно, напиши нам.")}</p>
        ) : (
          <ul className="ticket-list">
            {list.map((t) => (
              <li key={t.id}>
                <div className="ticket-top">
                  <b>#{t.id}</b>
                  <span className={`ticket-st ${t.status}`}>{NAMES[t.status] ?? t.status}</span>
                  {!t.log?.length && <span className="muted">{when(t.changed ?? t.at)}</span>}
                </div>
                <p>{t.body}</p>
                {t.log?.length ? (
                  <TicketLog log={t.log} />
                ) : (
                  t.reply && (
                    <p className="ticket-reply">
                      <span>{tr("Ответ разработчика")}:</span> {t.reply}
                    </p>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="dialog-actions">
          <button onClick={onNew}>{tr("Сообщить о проблеме")}</button>
          <button className="primary" onClick={onClose}>
            {tr("Закрыть")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
