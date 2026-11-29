import { useEffect, useMemo, useState } from "react";
import { tr } from "../i18n";
import { isBool, usePref } from "../prefs";

type StreamPayload = {
  live: boolean;
  channel?: string;
  title?: string;
  embedUrl?: string;
  watchUrl?: string;
  started?: string;
};

const HOLD = 12 * 3600 * 1000;
const show = (i: StreamPayload) => `${i.channel ?? ""}@${i.started ?? ""}`;
const isOff = (v: unknown): v is { id: string; at: number } =>
  !!v && typeof v === "object" && typeof (v as { id: unknown }).id === "string" && typeof (v as { at: unknown }).at === "number";
const none = { id: "", at: 0 };

export default function StreamBox({
  sidebarOpen,
  phone,
  covered,
}: {
  sidebarOpen: boolean;
  phone: boolean;
  covered: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<StreamPayload>({ live: false });
  const [mini, setMini] = usePref("streamMini", false, isBool);
  const [muted, setMuted] = useState(true);
  const [reachable, setReachable] = useState(false);
  const [shut, setShut] = usePref("streamOff", none, isOff);
  const [now, setNow] = useState(0);
  const off = shut.id === show(info) && (!!info.started || now - shut.at < HOLD);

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
          setNow(Date.now());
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

  useEffect(() => {
    if (!info.live || !info.embedUrl) {
      setReachable(false);
      return;
    }

    let alive = true;
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 3000);

    const probeUrl = `${new URL(info.embedUrl).origin}/favicon.ico`;

    fetch(probeUrl, {
      mode: "no-cors",
      cache: "no-store",
      signal: ctrl.signal,
    })
      .then(() => {
        if (alive) setReachable(true);
      })
      .catch(() => {
        if (alive) setReachable(false);
      })
      .finally(() => clearTimeout(timer));

    return () => {
      alive = false;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [info.live, info.embedUrl]);

  const iframeSrc = useMemo(() => {
    if (!info.embedUrl) return "";
    try {
      const url = new URL(info.embedUrl);
      url.searchParams.set("autoplay", "true");
      url.searchParams.set("muted", muted ? "true" : "false");
      return url.toString();
    } catch {
      return info.embedUrl;
    }
  }, [info.embedUrl, muted]);

  const close = () => setShut({ id: show(info), at: Date.now() });

  if (!info.live || !info.embedUrl || off) return null;
  if (phone && covered) return null;

  const title = info.title || info.channel || tr("Стрим клана");
  if (phone && !open)
    return (
      <button className="stream-pill" aria-label={tr("Открыть стрим")} onClick={() => setOpen(true)}>
        <span className="stream-live">LIVE</span>
        <span className="stream-title">{title}</span>
      </button>
    );

  const isMini = phone ? !reachable : mini || !reachable;

  return (
    <aside
      className={`stream-box${phone ? " phone" : ""}${sidebarOpen ? " shifted" : ""}${isMini ? " mini" : ""}`}
      aria-label={tr("Стрим")}
    >
      <div className="stream-head">
        <span className="stream-live">LIVE</span>
        <span className="stream-title">{title}</span>
        {reachable && (
          <button
            type="button"
            title={muted ? tr("Включить звук") : tr("Выключить звук")}
            aria-label={muted ? tr("Включить звук") : tr("Выключить звук")}
            onClick={() => setMuted((v) => !v)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {muted ? (
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>
        )}
        <div className="stream-menu-wrap">
          <button
            type="button"
            className="stream-menu-btn"
            title={tr("Открыть стрим")}
            aria-label={tr("Открыть стрим")}
          >
            ↗
          </button>
          <div className="stream-menu">
            {info.watchUrl && (
              <a href={info.watchUrl} target="_blank" rel="noreferrer">
                Kick
              </a>
            )}
            <a
              href="https://www.twitch.tv/skatmaysquad"
              target="_blank"
              rel="noreferrer"
            >
              Twitch
            </a>
            <a
              href="https://www.youtube.com/@skatmaySQUAD"
              target="_blank"
              rel="noreferrer"
            >
              YouTube
            </a>
          </div>
        </div>
        {phone ? (
          <button type="button" title={tr("Свернуть")} aria-label={tr("Свернуть")} onClick={() => setOpen(false)}>
            —
          </button>
        ) : (
          reachable && (
            <button
              type="button"
              title={mini ? tr("Развернуть") : tr("Свернуть")}
              onClick={() => setMini((v) => !v)}
            >
              {mini ? "▢" : "—"}
            </button>
          )
        )}
        <button
          type="button"
          title={tr("Закрыть")}
          aria-label={tr("Закрыть")}
          onClick={close}
        >
          ✕
        </button>
      </div>
      {!isMini && (
        <div className="stream-frame">
          <iframe
            src={iframeSrc}
            title={info.title || tr("Стрим")}
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}
    </aside>
  );
}
