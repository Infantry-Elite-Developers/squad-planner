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
  const [reason, setReason] = useState(why);

  useEffect(() => {
    getMe().then((m) => {
      if (m && m !== "off") restore();
      setMe(m);
    });
  }, []);

  if (me === undefined) return null;
  return (
    <>
      <App me={me === "off" ? null : me} />
      {!me && reason && (
        <div className="backdrop" onClick={() => setReason(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h2>{tr("Вход через Discord")}</h2>
            <p>
              {reason === "denied"
                ? tr(
                    "Чтобы сохранять тактики, нужно состоять на Discord-сервере ПЕХ ЭЛИТЫ.",
                  )
                : tr("Не получилось войти, попробуй ещё раз.")}
            </p>
            <div className="dialog-actions">
              {reason === "denied" && (
                <a
                  className="primary"
                  href="https://discord.gg/QENMqZx5W9"
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    padding: "6px 12px",
                    borderRadius: 6,
                    textDecoration: "none",
                  }}
                >
                  {tr("Вступить в Discord")}
                </a>
              )}
              <button onClick={() => setReason(null)}>{tr("Закрыть")}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
