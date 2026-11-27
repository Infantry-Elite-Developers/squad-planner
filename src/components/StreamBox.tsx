import { useEffect, useState } from "react";
import { tr } from "../i18n";

type StreamPayload = {
  live: boolean;
  channel?: string;
  title?: string;
  embedUrl?: string;
  watchUrl?: string;
};

const KEY = "sqp:stream-dismissed";

export default function StreamBox({ sidebarOpen }: { sidebarOpen: boolean }) {
  const [info, setInfo] = useState<StreamPayload>({ live: false });
  const [mini, setMini] = useState(false);
  const [off, setOff] = useState(() => {
    try {
      return sessionStorage.getItem(KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    let alive = true;
    const poll = () => {
      fetch("/api/stream")
        .then((r) =>
          r.ok ? (r.json() as Promise<StreamPayload>) : { live: false },
        )
        .then((data) => {
          if (!alive) return;
          setInfo(data);
          if (data.live) {
            try {
              sessionStorage.removeItem(KEY);
            } catch {}
            setOff(false);
          }
        })
        .catch(() => {
          if (alive) setInfo({ live: false });
        });
    };
    poll();
    const id = window.setInterval(poll, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const close = () => {
    setOff(true);
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {}
  };

  if (!info.live || !info.embedUrl || off) return null;

  return (
    <aside
      className={`stream-box${sidebarOpen ? " shifted" : ""}${mini ? " mini" : ""}`}
      aria-label={tr("Стрим")}
    >
      <div className="stream-head">
        <span className="stream-live">LIVE</span>
        <span className="stream-title">
          {info.title || info.channel || tr("Стрим клана")}
        </span>
        {info.watchUrl && (
          <a
            href={info.watchUrl}
            target="_blank"
            rel="noreferrer"
            title={tr("Открыть на Twitch")}
          >
            ↗
          </a>
        )}
        <button
          type="button"
          title={mini ? tr("Развернуть") : tr("Свернуть")}
          onClick={() => setMini((v) => !v)}
        >
          {mini ? "▢" : "—"}
        </button>
        <button
          type="button"
          title={tr("Закрыть")}
          aria-label={tr("Закрыть")}
          onClick={close}
        >
          ✕
        </button>
      </div>
      {!mini && (
        <div className="stream-frame">
          <iframe
            src={info.embedUrl}
            title={info.title || tr("Стрим")}
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}
    </aside>
  );
}
