import { useRef, useState } from "react";
import { useDismiss } from "../dismiss";
import { avatar, logout, type Me } from "../auth";
import { locale, tr } from "../i18n";
import { markRead, useNotices } from "../notices";
import {
  ChartIcon,
  FlagIcon,
  GlobeIcon,
  InboxIcon,
  LogOutIcon,
  ShieldIcon,
  UsersIcon,
} from "./Icons";

const when = (t: number) =>
  new Date(t).toLocaleString(locale, {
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
  onStats,
  onUk,
  onOrganizations,
  waiting,
}: {
  me: Me;
  onReport: () => void;
  onMine: () => void;
  onTickets: (id?: number) => void;
  onStats: () => void;
  onUk: () => void;
  onOrganizations: () => void;
  waiting: number;
}) {
  const [open, setOpen] = useState(false);
  const notices = useNotices();
  const unread = notices.filter((n) => !n.read).length;
  const box = useRef<HTMLDivElement>(null);
  const role = me.admin ? tr("Админ") : me.staff ? tr("Разработчик") : me.clan ? tr("Клан") : null;
  const go = (f: () => void) => () => {
    setOpen(false);
    f();
  };
  useDismiss(box, open, setOpen);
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
          <div className="acct-head">
            <img src={avatar(me)} alt="" />
            <div>
              <b>{me.name}</b>
              {role && <em>{role}</em>}
            </div>
          </div>
          {notices.length > 0 && (
            <div className="acct-notes">
              <div className="acct-notes-head">
                <span>{tr("Уведомления")}</span>
                {unread > 0 && (
                  <button className="link" onClick={() => markRead()}>
                    {tr("Прочитать все")}
                  </button>
                )}
              </div>
              {notices.slice(0, 5).map((n) => (
                <button
                  key={n.id}
                  className={n.read ? "acct-note" : "acct-note new"}
                  onClick={go(() => {
                    markRead((x) => x.id === n.id);
                    if (n.desk) onTickets(n.ticket);
                    else onMine();
                  })}
                >
                  <span>{n.text}</span>
                  <small>{when(n.at)}</small>
                </button>
              ))}
            </div>
          )}
          <button className="acct-item" onClick={go(onReport)}>
            <FlagIcon />
            {tr("Сообщить о проблеме")}
          </button>
          <button className="acct-item" onClick={go(onMine)}>
            <InboxIcon />
            {tr("Мои обращения")}
          </button>
          {me.staff && (
            <button className="acct-item" onClick={go(() => onTickets())}>
              <ShieldIcon />
              {tr("Тикеты")}
              {waiting > 0 && (
                <span className="acct-count" title={tr("Открытых: {n}", { n: waiting })}>
                  {waiting}
                </span>
              )}
            </button>
          )}
          <button className="acct-item" onClick={go(onOrganizations)}>
            <UsersIcon />
            {tr("Мои организации")}
          </button>
          {me.staff && (
            <button className="acct-item" onClick={go(onStats)}>
              <ChartIcon />
              {tr("Статистика")}
            </button>
          )}
          {me.translator && (
            <button className="acct-item" onClick={go(onUk)}>
              <GlobeIcon />
              {tr("Украинский перевод")}
            </button>
          )}
          <button className="acct-item out" onClick={logout}>
            <LogOutIcon />
            {tr("Выйти")}
          </button>
        </div>
      )}
    </div>
  );
}
