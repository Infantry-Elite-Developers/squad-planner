import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useEscape } from "../dismiss";
import { tr, when } from "../i18n";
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

const LONG = 160;

function Text({ text }: { text: string }) {
  const [full, setFull] = useState(false);
  if (text.length <= LONG) return <p>{text}</p>;
  return (
    <>
      <p>{full ? text : `${text.slice(0, LONG).trimEnd()}…`}</p>
      <button className="ticket-more" aria-expanded={full} onClick={() => setFull(!full)}>
        {full ? tr("Свернуть") : tr("Показать полностью")}
      </button>
    </>
  );
}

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

  useEscape(onClose);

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
                <Text text={t.body} />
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
