import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { appLink, getMe, keepPlace, sendCode, webLogin } from "../auth";
import { tr } from "../i18n";

type Props = { onClose: () => void };

export default function LoginDialog({ onClose }: Props) {
  const [link, setLink] = useState<string | null>();
  const [waiting, setWaiting] = useState(false);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    appLink().then(setLink);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!waiting) return;
    const back = () => {
      if (document.visibilityState !== "visible") return;
      getMe().then((m) => {
        if (m && m !== "off") location.reload();
      });
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [waiting]);

  const enter = async (typed: string) => {
    setBusy(true);
    const r = await sendCode(typed);
    setBusy(false);
    if (r === "ok") return location.reload();
    if (r === "wrong") return setErr(tr("Код не подходит."));
    if (r === "off") return setErr(tr("Не получилось войти, попробуй ещё раз."));
    setErr(tr("Вход устарел, начни заново."));
    setWaiting(false);
    setCode("");
    setLink(undefined);
    appLink().then(setLink);
  };

  const type = (v: string) => {
    const digits = v.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    setErr("");
    if (digits.length === 6 && !busy) enter(digits);
  };

  return createPortal(
    <div className="backdrop" onMouseDown={onClose}>
      <div
        className="dialog login-ask"
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2>{tr("Вход через Discord")}</h2>
        {waiting ? (
          <>
            <p>
              {tr(
                "Подтверди вход в приложении Discord. Если планер потом откроется в другом браузере, там будет код из 6 цифр: введи его здесь.",
              )}
            </p>
            <input
              value={code}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder={tr("Код из 6 цифр")}
              onChange={(e) => type(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && code.length === 6 && !busy && enter(code)}
            />
            {err && <p className="login-err">{err}</p>}
            <div className="dialog-actions">
              <button onClick={webLogin}>{tr("В браузере")}</button>
              <button
                className="primary"
                disabled={code.length !== 6 || busy}
                onClick={() => enter(code)}
              >
                {tr("Войти")}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              {tr(
                "В приложении Discord пароль не нужен. В браузере придётся войти в Discord, если ты там ещё не входил.",
              )}
            </p>
            {err && <p className="login-err">{err}</p>}
            <div className="login-ways">
              {link !== null && (
                <a
                  className="discord"
                  href={link}
                  aria-disabled={!link}
                  onClick={(e) => {
                    if (!link) return e.preventDefault();
                    keepPlace();
                    setErr("");
                    setWaiting(true);
                  }}
                >
                  {tr("Через приложение Discord")}
                </a>
              )}
              <button onClick={webLogin}>{tr("В браузере")}</button>
            </div>
            <div className="dialog-actions">
              <button onClick={onClose}>{tr("Отмена")}</button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
