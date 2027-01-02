import { useEffect, useState } from "react";
import { login } from "../auth";
import { tr } from "../i18n";

const kindOf = () =>
  /^#invite=[\w-]{24}$/.test(location.hash)
    ? "tactic"
    : /^#organization=[\da-f-]{36}$/.test(location.hash)
      ? "organization"
      : null;

export default function GuestInvite() {
  const [kind, setKind] = useState(kindOf);
  useEffect(() => {
    const check = () => setKind(kindOf());
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);
  if (!kind) return null;
  return (
    <div className="invites">
      <div className="invite">
        <span className="muted">{tr("Приглашение")}</span>
        <b>
          {kind === "tactic"
            ? tr("Тебя зовут редактировать тактику")
            : tr("Тебя зовут в организацию")}
        </b>
        <span className="muted">{tr("Войди через Discord, чтобы принять.")}</span>
        <div className="invite-act">
          <button className="primary" onClick={login}>
            {tr("Войти")}
          </button>
          <button
            onClick={() => {
              history.replaceState(null, "", location.pathname + location.search);
              setKind(null);
            }}
          >
            {tr("Закрыть")}
          </button>
        </div>
      </div>
    </div>
  );
}
