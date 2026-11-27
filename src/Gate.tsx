import { useEffect, useState, type CSSProperties } from "react";
import App from "./App";
import { getMe, login, restore, type Me } from "./auth";
import { tr } from "./i18n";
import { MAPS } from "./map/maps";
import { loadLocal } from "./save";

const why = () => {
  const r = new URLSearchParams(location.search).get("login");
  if (r) history.replaceState(null, "", location.pathname + location.hash);
  return r;
};

const bg = () =>
  ({
    "--gate-bg": `url(${(MAPS.find((m) => m.id === loadLocal()?.mapId) ?? MAPS[0]).image})`,
  }) as CSSProperties;

export default function Gate() {
  const [me, setMe] = useState<Me | null | "off">();
  const [reason] = useState(why);

  useEffect(() => {
    getMe().then((m) => {
      if (m && m !== "off") restore();
      setMe(m);
    });
  }, []);

  if (me === undefined) return null;
  if (me === "off") return <App me={null} />;
  if (me) return <App me={me} />;
  return (
    <div className="gate" style={bg()}>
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
