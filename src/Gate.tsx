import { useEffect, useState } from "react";
import App from "./App";
import { getMe, login, restore, type Me } from "./auth";
import { tr } from "./i18n";

const why = () => {
  const r = new URLSearchParams(location.search).get("login");
  if (r) history.replaceState(null, "", location.pathname + location.hash);
  return r;
};

export default function Gate() {
  const [me, setMe] = useState<Me | null | "off">();
  const [reason] = useState(why);
  useEffect(() => {
    getMe().then((m) => {
      if (m) restore();
      setMe(m);
    });
  }, []);
  if (me === undefined) return null;
  if (me === "off") return <App me={null} />;
  if (me) return <App me={me} />;
  return (
    <div className="gate">
      <div className="gate-card">
        <span className="logo">
          Squad Planner <b>[PE]</b>
        </span>
        <p>{tr("Планировщик для участников клана. Войди через Discord.")}</p>
        {reason && (
          <p className="gate-err">
            {reason === "denied"
              ? tr("Нет доступа: вход только для участников кланового Discord.")
              : tr("Не получилось войти, попробуй ещё раз.")}
          </p>
        )}
        <button className="discord" onClick={login}>
          {tr("Войти через Discord")}
        </button>
      </div>
    </div>
  );
}
