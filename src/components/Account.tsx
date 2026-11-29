import { useEffect, useRef, useState } from "react";
import { avatar, logout, type Me } from "../auth";
import { tr } from "../i18n";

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
      </button>
      {open && (
        <div className="acct-pop">
          <b>{me.name}</b>
          {me.admin ? (
            <span>{tr("Админ")}</span>
          ) : me.clan ? (
            <span>{tr("Клан")}</span>
          ) : null}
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
