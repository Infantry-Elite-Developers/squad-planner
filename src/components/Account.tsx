import { useEffect, useRef, useState } from "react";
import { avatar, logout, type Me } from "../auth";
import { lang, tr } from "../i18n";
import { markRead, useNotices } from "../notices";

const when = (t: number) =>
  new Date(t).toLocaleString(lang === "en" ? "en-GB" : "ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function Account({
  me,
  onReport,
  onMine,
  onTickets,
}: {
  me: Me;
  onReport: () => void;
  onMine: () => void;
  onTickets: () => void;
}) {
  const [open, setOpen] = useState(false);
  const notices = useNotices();
  const unread = notices.filter((n) => !n.read).length;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => {
      if (
        e instanceof KeyboardEvent
          ? e.key === "Escape"
          : !box.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", out);
    document.addEventListener("keydown", out);
    return () => {
      document.removeEventListener("mousedown", out);
      document.removeEventListener("keydown", out);
    };
  }, [open]);
  return (
    <div className="acct" ref={box}>
      <button
        className="acct-btn"
        title={tr("{name}: профиль и выход", { name: me.name })}
        aria-label={tr("{name}: профиль и выход", { name: me.name })}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <img src={avatar(me)} alt="" />
        {unread > 0 && <span className="badge">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="acct-pop">
          <b>{me.name}</b>
          {me.admin ? (
            <span>{tr("Админ")}</span>
          ) : me.clan ? (
            <span>{tr("Клан")}</span>
          ) : null}
          <div className="acct-notes">
            <div className="acct-notes-head">
              <span>{tr("Уведомления")}</span>
              {unread > 0 && (
                <button className="link" onClick={() => markRead()}>
                  {tr("Прочитать все")}
                </button>
              )}
            </div>
            {notices.length === 0 ? (
              <p className="muted">{tr("Пока пусто")}</p>
            ) : (
              notices.slice(0, 5).map((n) => (
                <button
                  key={n.id}
                  className={n.read ? "acct-note" : "acct-note new"}
                  onClick={() => {
                    markRead(n.id);
                    setOpen(false);
                    onMine();
                  }}
                >
                  <span>{n.text}</span>
                  <small>{when(n.at)}</small>
                </button>
              ))
            )}
          </div>
          <button
            onClick={() => {
              setOpen(false);
              onReport();
            }}
          >
            {tr("Сообщить о проблеме")}
          </button>
          <button
            onClick={() => {
              setOpen(false);
              onMine();
            }}
          >
            {tr("Мои обращения")}
          </button>
          {me.staff && (
            <button
              onClick={() => {
                setOpen(false);
                onTickets();
              }}
            >
              {tr("Тикеты")}
            </button>
          )}
          <button onClick={logout}>{tr("Выйти")}</button>
        </div>
      )}
    </div>
  );
}
