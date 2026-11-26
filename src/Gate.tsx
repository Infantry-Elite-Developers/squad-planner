import { useEffect, useState } from "react";
import App from "./App";
import { getMe, restore, type Me } from "./auth";
import { tr } from "./i18n";

const why = () => {
  const r = new URLSearchParams(location.search).get("login");
  if (r) history.replaceState(null, "", location.pathname + location.hash);
  return r;
};

export default function Gate() {
  const [me, setMe] = useState<Me | null | "off">();
  const [err, setErr] = useState(why);

  useEffect(() => {
    getMe().then((m) => {
      if (m && m !== "off") restore();
      setMe(m);
    });
  }, []);

  useEffect(() => {
    if (!err) return;
    const t = window.setTimeout(() => setErr(null), 4000);
    return () => clearTimeout(t);
  }, [err]);

  if (me === undefined) return null;

  return (
    <>
      <App me={me === "off" ? null : me} />
      {err && (
        <div className="toast">
          {err === "denied"
            ? tr("Нет доступа: вход только для участников кланового Discord.")
            : tr("Не получилось войти, попробуй ещё раз.")}
        </div>
      )}
    </>
  );
}
