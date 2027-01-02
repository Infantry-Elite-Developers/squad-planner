import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { tr, when } from "../i18n";
import { markRead } from "../notices";
import {
  getTicket,
  listTickets,
  moveTicket,
  type TicketFull,
  type TicketRow,
  type TicketStatus,
} from "../tactics";
import TicketLog from "./TicketLog";

type Filter = TicketStatus | "all";

const FILTERS: { id: Filter; name: string }[] = [
  { id: "open", name: tr("Открытые") },
  { id: "work", name: tr("В работе") },
  { id: "done", name: tr("Готово") },
  { id: "nobug", name: tr("Не баг") },
  { id: "all", name: tr("Все") },
];
const STATUS: Record<TicketStatus, string> = {
  open: tr("Открыто"),
  work: tr("В работе"),
  done: tr("Готово"),
  nobug: tr("Не баг"),
};
const LEVEL = { low: tr("Мелочь"), mid: tr("Мешает"), high: tr("Не работает") };
const NEXT: Record<TicketStatus, TicketStatus[]> = {
  open: ["work", "done", "nobug"],
  work: ["done", "nobug"],
  done: ["open"],
  nobug: ["open"],
};
const ACTION: Record<TicketStatus, string> = {
  work: tr("В работу"),
  done: tr("Готово"),
  nobug: tr("Не баг"),
  open: tr("Открыть снова"),
};
const HIDE = new Set(["Статус", "Время", "Важность", "Ответ разработчика"]);

function Value({ text }: { text: string }) {
  const code = /^```\n?([\s\S]*?)\n?```$/.exec(text.trim());
  if (code) return <pre>{code[1]}</pre>;
  const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(text.trim());
  if (link)
    return (
      <a href={link[2]} target="_blank" rel="noreferrer">
        {link[1]}
      </a>
    );
  const parts: ReactNode[] = [];
  text.split(/(<t:\d+:\w>)/).forEach((p, i) => {
    const t = /^<t:(\d+):\w>$/.exec(p);
    parts.push(t ? when(+t[1] * 1000) : <span key={i}>{p}</span>);
  });
  return <span>{parts}</span>;
}

export default function TicketAdmin({
  start,
  onClose,
  onDone,
}: {
  start?: number;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("open");
  const [q, setQ] = useState("");
  const [list, setList] = useState<TicketRow[] | null | "err">(null);
  const [open, setOpen] = useState<number | null>(start ?? null);
  const [full, setFull] = useState<TicketFull | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string | null>>({});
  const [busy, setBusy] = useState(false);

  const answer = open === null ? null : (drafts[open] ?? null);
  const setAnswer = useCallback(
    (id: number, text: string | null) => setDrafts((d) => ({ ...d, [id]: text })),
    [],
  );
  const shown = useRef(open);
  const asked = useRef(0);

  const load = useCallback(() => {
    const n = ++asked.current;
    const put = (l: TicketRow[] | "err") => {
      if (asked.current === n) setList(l);
    };
    listTickets(filter, q.trim()).then(put, () => put("err"));
  }, [filter, q]);
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  }, [load]);

  useEffect(() => {
    markRead((n) => !!n.desk);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  useEffect(() => {
    shown.current = open;
    if (open === null) return;
    let alive = true;
    getTicket(open).then(
      (t) => alive && setFull(t),
      () => alive && setFull(null),
    );
    return () => {
      alive = false;
    };
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (open !== null && answer !== null) setAnswer(open, null);
      else if (open !== null) setOpen(null);
      else onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [answer, open, onClose, setAnswer]);

  const act = async (action: TicketStatus, reply?: string) => {
    if (!full) return;
    const { id } = full;
    const show = (t: TicketFull | null) => {
      if (t && shown.current === id) setFull(t);
    };
    setBusy(true);
    try {
      await moveTicket(id, full.status, action, reply);
      onDone(tr("Обращение #{id}: {status}", { id, status: STATUS[action] }));
      setAnswer(id, null);
      latest.current();
      show(await getTicket(id).catch(() => null));
    } catch (e) {
      if ((e as Error).message !== "409") onDone(tr("Не получилось, попробуй ещё раз"));
      else {
        const now = await getTicket(id).catch(() => null);
        onDone(
          tr("Пока ты смотрел, статус уже поменяли: {status}", {
            status: now ? `${STATUS[now.status]}${now.byName ? ` (${now.byName})` : ""}` : "?",
          }),
        );
        setAnswer(id, null);
        show(now);
        latest.current();
      }
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="backdrop"
      onMouseDown={Object.values(drafts).some((d) => d?.trim()) ? undefined : onClose}
    >
      <div
        className={open === null ? "dialog tadmin" : "dialog tadmin picked"}
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="tadmin-head">
          <h2>{tr("Тикеты")}</h2>
          <button className="tadmin-x" aria-label={tr("Закрыть")} onClick={onClose}>
            ×
          </button>
        </div>
        <div className="tadmin-body">
          <section className="tadmin-list">
            <div className="tadmin-filters">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  className={f.id === filter ? "mv active" : "mv"}
                  onClick={() => setFilter(f.id)}
                >
                  {f.name}
                </button>
              ))}
            </div>
            <input
              className="tadmin-q"
              value={q}
              placeholder={tr("Поиск по тексту")}
              onChange={(e) => setQ(e.target.value)}
            />
            {list === null ? (
              <p className="muted">{tr("Загрузка...")}</p>
            ) : list === "err" ? (
              <p className="muted">{tr("Не удалось загрузить, попробуй позже")}</p>
            ) : !list.length ? (
              <p className="muted">{tr("Тут пусто")}</p>
            ) : (
              <ul>
                {list.map((t) => (
                  <li key={t.id}>
                    <button
                      className={t.id === open ? "on" : undefined}
                      onClick={() => setOpen(t.id)}
                    >
                      <span className="tadmin-row">
                        <i className={`lvl ${t.level}`} />
                        <b>#{t.id}</b>
                        <span className={`ticket-st ${t.status}`}>{STATUS[t.status]}</span>
                        <span className="muted">{when(t.at)}</span>
                      </span>
                      <span className="tadmin-text">{t.body}</span>
                      <span className="muted">{t.author ?? tr("Гость")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="tadmin-one">
            {open === null ? (
              <p className="muted">{tr("Выбери тикет слева")}</p>
            ) : !full || full.id !== open ? (
              <p className="muted">{tr("Загрузка...")}</p>
            ) : (
              <>
                <button className="tadmin-back" onClick={() => setOpen(null)}>
                  ← {tr("Ко всем тикетам")}
                </button>
                <div className="tadmin-title">
                  <i className={`lvl ${full.level}`} />
                  <h3>
                    {tr("Проблема")} #{full.id}
                  </h3>
                  <span className={`ticket-st ${full.status}`}>{STATUS[full.status]}</span>
                </div>
                {full.log?.length ? (
                  <p className="muted">{LEVEL[full.level]}</p>
                ) : (
                  <p className="muted">
                    {full.author ?? tr("Гость")} · {when(full.at)} · {LEVEL[full.level]}
                    {full.byName && full.changed
                      ? ` · ${STATUS[full.status]}: ${full.byName}, ${when(full.changed)}`
                      : ""}
                  </p>
                )}
                <p className="tadmin-desc">{full.body}</p>
                {full.log?.length ? (
                  <TicketLog log={full.log} />
                ) : (
                  full.reply && (
                    <p className="ticket-reply">
                      <span>{tr("Ответ разработчика")}:</span> {full.reply}
                    </p>
                  )
                )}
                <dl>
                  {full.fields
                    .filter((f) => !HIDE.has(f.name))
                    .map((f) => (
                      <div
                        key={f.name}
                        className={/^```/.test(f.value.trim()) ? "wide" : undefined}
                      >
                        <dt>{f.name}</dt>
                        <dd>
                          <Value text={f.value} />
                        </dd>
                      </div>
                    ))}
                </dl>
                {answer !== null ? (
                  <div className="tadmin-answer">
                    <textarea
                      autoFocus
                      value={answer}
                      maxLength={300}
                      placeholder={tr("Что сделали? Это увидит автор, можно оставить пустым")}
                      onChange={(e) => setAnswer(full.id, e.target.value)}
                    />
                    <div className="dialog-actions">
                      <button onClick={() => setAnswer(full.id, null)}>{tr("Отмена")}</button>
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => act("done", answer.trim())}
                      >
                        {tr("Закрыть как готово")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="tadmin-acts">
                    {NEXT[full.status].map((a) => (
                      <button
                        key={a}
                        className={`act-${a}`}
                        disabled={busy}
                        onClick={() => (a === "done" ? setAnswer(full.id, "") : act(a))}
                      >
                        {ACTION[a]}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
