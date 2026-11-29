import { lang, tr } from "../i18n";
import type { TicketEvent } from "../tactics";

const WHAT = {
  open: tr("Открыто снова"),
  work: tr("Взято в работу"),
  done: tr("Готово"),
  nobug: tr("Не баг"),
};

const when = (t: number) =>
  new Date(t).toLocaleString(lang === "en" ? "en-GB" : "ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function TicketLog({ log }: { log: TicketEvent[] }) {
  return (
    <ol className="tlog">
      {log.map((e, i) => {
        const first = i === 0 && e.status === "open";
        return (
          <li key={i} className={first ? "tlog-new" : `tlog-${e.status}`}>
            <div className="tlog-top">
              <b>{first ? tr("Создано") : (WHAT[e.status] ?? e.status)}</b>
              {(e.name || first) && <span>{e.name || tr("Гость")}</span>}
              {e.via === "discord" && <em>Discord</em>}
              <small>{when(e.at)}</small>
            </div>
            {e.reply && <p>{e.reply}</p>}
          </li>
        );
      })}
    </ol>
  );
}
