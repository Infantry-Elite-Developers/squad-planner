import { useEffect, useState } from "react";
import App from "./App";
import { getMe, onLoginAsk, restore, type Me } from "./auth";
import LoginDialog from "./components/LoginDialog";
import { tr } from "./i18n";

const BOOT = document.querySelector(".boot")?.outerHTML ?? "";

const why = () => {
  const q = new URLSearchParams(location.search);
  const r = q.get("login");
  if (r) history.replaceState(null, "", location.pathname + location.hash);
  const code = r === "code" ? (q.get("code") ?? "").replace(/\D/g, "").slice(0, 6) : "";
  return { r: r === "code" && code.length !== 6 ? "failed" : r, code };
};

export default function Gate() {
  const [me, setMe] = useState<Me | null | "off">();
  const [back, setBack] = useState(why);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    getMe().then((m) => {
      if (m && m !== "off") restore();
      setMe(m);
    });
  }, []);

  useEffect(() => onLoginAsk(() => setAsking(true)), []);

  if (me === undefined)
    return <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: BOOT }} />;
  const close = () => setBack({ r: null, code: "" });
  return (
    <>
      <App me={me === "off" ? null : me} />
      {asking && <LoginDialog onClose={() => setAsking(false)} />}
      {back.r === "code" ? (
        <div className="backdrop" onClick={close}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h2>{tr("Код для входа")}</h2>
            <b className="login-code">{`${back.code.slice(0, 3)} ${back.code.slice(3)}`}</b>
            <p>
              {tr(
                "Вернись в планер, где начинал вход, и введи этот код. Никому его не сообщай: с ним входят под тобой.",
              )}
            </p>
            <div className="dialog-actions">
              <button onClick={close}>{tr("Закрыть")}</button>
            </div>
          </div>
        </div>
      ) : (
        !me &&
        back.r && (
          <div className="backdrop" onClick={close}>
            <div className="dialog" onClick={(e) => e.stopPropagation()}>
              <h2>{tr("Вход через Discord")}</h2>
              <p>{tr("Не получилось войти, попробуй ещё раз.")}</p>
              <div className="dialog-actions">
                <button onClick={close}>{tr("Закрыть")}</button>
              </div>
            </div>
          </div>
        )
      )}
    </>
  );
}
