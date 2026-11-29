import { useEffect, useMemo, useRef, useState } from "react";
import { tr } from "../i18n";
import { isBool, usePref } from "../prefs";

type PlatformStream = {
  title: string;
  watchUrl: string;
  embedUrl: string;
  started?: string;
};

type StreamPayload = {
  live: boolean;
  title?: string;
  channel?: string;
  started?: string;
  watchUrl?: string;
  embedUrl?: string;
  kick?: PlatformStream;
  youtube?: PlatformStream;
};

type PlayerProvider = "kick" | "youtube";
type IconProvider = PlayerProvider | "twitch";

type ShutState = { id: string; at: number };

const HOLD = 12 * 3600 * 1000;
const PROVIDER_KEY = "sqp:stream-provider";
const VOLUME_KEY = "sqp:stream-volume";
const PROVIDERS: PlayerProvider[] = ["kick", "youtube"];
const none: ShutState = { id: "", at: 0 };

const show = (i: StreamPayload) =>
  `${i.channel ?? ""}@${i.started ?? i.kick?.started ?? i.youtube?.started ?? ""}`;

const isOff = (v: unknown): v is ShutState =>
  !!v &&
  typeof v === "object" &&
  typeof (v as { id?: unknown }).id === "string" &&
  typeof (v as { at?: unknown }).at === "number";

function ProviderIcon({ provider }: { provider: IconProvider }) {
  if (provider === "kick") {
    return (
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <rect width="24" height="24" rx="5" fill="#53FC18" />
        <path
          d="M6.5 5.5h3.6v4.6l4.4-4.6h4.2l-4.8 5 5 7h-4.2l-3.3-4.6-0.5 0.5V17H6.5V5.5z"
          fill="#060806"
        />
      </svg>
    );
  }
  if (provider === "twitch") {
    return (
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <rect width="24" height="24" rx="5" fill="#9146FF" />
        <path
          d="M6.2 5.5h12.3v9.2l-3.6 3.6h-3l-2.1 2.1H7.7v-2.1H5.2V8.2l1-2.7zm1.5 2.1v8.7h2.6v1.8l1.8-1.8h3.3l1.7-1.7V7.6H7.7zm4.3 2.5h1.5v4.3H12v-4.3zm3.6 0h1.5v4.3h-1.5v-4.3z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }
  return (
    <svg
      width="16"
      height="15"
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <rect x="1.5" y="4" width="21" height="16" rx="4.5" fill="#FF0033" />
      <polygon points="10,8.5 16,12 10,15.5" fill="#FFFFFF" />
    </svg>
  );
}

function providerLabel(provider: PlayerProvider): string {
  return provider === "kick" ? "Kick" : "YouTube";
}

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
  const [volOpen, setVolOpen] = useState(false);
  const [volume, setVolume] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(VOLUME_KEY));
      return Number.isFinite(saved) && saved >= 0 && saved <= 100 ? saved : 50;
    } catch {
      return 50;
    }
  });
  const [reachable, setReachable] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const volWrapRef = useRef<HTMLDivElement | null>(null);
  const [provider, setProvider] = useState<PlayerProvider>(() => {
    try {
      const saved = localStorage.getItem(PROVIDER_KEY);
      return saved === "youtube" || saved === "kick" ? saved : "kick";
    } catch {
      return "kick";
    }
  });
  const [shut, setShut] = usePref("streamOff", none, isOff);
  const [now, setNow] = useState(0);

  const startedAt = info.started || info.kick?.started || info.youtube?.started;
  const off = shut.id === show(info) && (!!startedAt || now - shut.at < HOLD);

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
    if (!volOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        volWrapRef.current &&
        !volWrapRef.current.contains(e.target as Node)
      ) {
        setVolOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [volOpen]);

  const availableProviders = useMemo(
    () => PROVIDERS.filter((p) => Boolean(info[p])),
    [info.kick, info.youtube],
  );

  const activeProvider: PlayerProvider | null = useMemo(() => {
    if (availableProviders.includes(provider)) return provider;
    return availableProviders[0] ?? null;
  }, [provider, availableProviders]);

  const fallbackStream: PlatformStream | undefined = info.embedUrl
    ? {
        title: info.title || info.channel || tr("Стрим клана"),
        watchUrl: info.watchUrl || "/",
        embedUrl: info.embedUrl,
        started: info.started,
      }
    : undefined;

  const activeStream = activeProvider ? info[activeProvider] : fallbackStream;
  const canSwitch = availableProviders.length > 1;
  const baseEmbedUrl = activeStream?.embedUrl || info.embedUrl || "";

  useEffect(() => {
    if (!info.live || !baseEmbedUrl) {
      setReachable(false);
      return;
    }

    let alive = true;
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 3000);

    const probeUrl = `${new URL(baseEmbedUrl).origin}/favicon.ico`;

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
  }, [info.live, baseEmbedUrl]);

  const iframeSrc = useMemo(() => {
    if (!baseEmbedUrl) return "";
    try {
      const url = new URL(baseEmbedUrl);
      if (activeProvider === "youtube") {
        url.searchParams.set("autoplay", "1");
        url.searchParams.set("mute", muted ? "1" : "0");
        url.searchParams.set("enablejsapi", "1");
      } else if (activeProvider === "kick") {
        url.searchParams.set("autoplay", "true");
        url.searchParams.set("muted", muted ? "true" : "false");
      }
      return url.toString();
    } catch {
      return baseEmbedUrl;
    }
  }, [baseEmbedUrl, activeProvider, muted]);

  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || activeProvider !== "youtube") return;
    const effVol = muted ? 0 : volume;
    win.postMessage(
      JSON.stringify({
        event: "command",
        func: muted ? "mute" : "unMute",
        args: [],
      }),
      "*",
    );
    win.postMessage(
      JSON.stringify({ event: "command", func: "setVolume", args: [effVol] }),
      "*",
    );
  }, [volume, muted, activeProvider, iframeSrc]);

  const currentVol = muted ? 0 : volume;

  const selectProvider = (next: PlayerProvider) => {
    setProvider(next);
    setMenuOpen(false);
    try {
      localStorage.setItem(PROVIDER_KEY, next);
    } catch {}
  };

  const close = () => setShut({ id: show(info), at: Date.now() });

  if (!info.live || !activeStream || !baseEmbedUrl) return null;
  if (phone && covered) return null;
  if (off)
    return (
      <button
        type="button"
        className={`stream-back${sidebarOpen ? " shifted" : ""}`}
        title={tr("Идёт стрим, показать")}
        aria-label={tr("Показать стрим")}
        onClick={() => {
          setShut(none);
          setOpen(true);
        }}
      >
        <span className="stream-live">LIVE</span>
      </button>
    );

  const title = activeStream.title || info.title || info.channel || tr("Стрим клана");

  if (phone && !open) {
    return (
      <button
        type="button"
        className="stream-pill"
        aria-label={tr("Открыть стрим")}
        onClick={() => setOpen(true)}
      >
        <span className="stream-live">LIVE</span>
        <span className="stream-title">{title}</span>
      </button>
    );
  }

  const isMini = phone ? !reachable : mini || !reachable;

  return (
    <aside
      className={`stream-box${phone ? " phone" : ""}${sidebarOpen ? " shifted" : ""}${isMini ? " mini" : ""}`}
      aria-label={tr("Стрим")}
    >
      <div className="stream-head">
        <span className="stream-live">LIVE</span>
        <span className="stream-title">{title}</span>
        {canSwitch && activeProvider && (
          <div
            className="stream-menu-wrap"
            onMouseLeave={() => setMenuOpen(false)}
          >
            <button
              type="button"
              className="stream-provider-btn"
              title={`${tr("Площадка")}: ${providerLabel(activeProvider)}`}
              aria-label={`${tr("Площадка")}: ${providerLabel(activeProvider)}`}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <ProviderIcon provider={activeProvider} />
            </button>
            <div
              className={`stream-menu stream-provider-menu${menuOpen ? " open" : ""}`}
            >
              {availableProviders.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`stream-provider-option${item === activeProvider ? " active" : ""}`}
                  onClick={() => selectProvider(item)}
                >
                  <ProviderIcon provider={item} />
                  <span>{providerLabel(item)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {reachable && (
          <div
            ref={volWrapRef}
            className={`stream-vol-wrap${volOpen ? " open" : ""}`}
          >
            <button
              type="button"
              className="stream-vol-btn"
              title={tr("Громкость")}
              aria-label={tr("Громкость")}
              aria-expanded={volOpen}
              onClick={() => setVolOpen((v) => !v)}
            >
              {muted || currentVol === 0 ? (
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
            {volOpen && (
              <div className="stream-vol-popover">
                <div className="stream-vol-box">
                  <div
                    role="slider"
                    tabIndex={0}
                    aria-label={tr("Громкость")}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={currentVol}
                    className="stream-vol-track"
                    onPointerDown={(e) => {
                      const el = e.currentTarget;
                      el.setPointerCapture(e.pointerId);
                      const update = (clientX: number) => {
                        const rect = el.getBoundingClientRect();
                        const ratio = Math.min(
                          1,
                          Math.max(0, (clientX - rect.left) / rect.width),
                        );
                        const val = Math.round(ratio * 100);
                        setVolume(val);
                        setMuted(val === 0);
                        try {
                          localStorage.setItem(VOLUME_KEY, String(val));
                        } catch {}
                      };
                      update(e.clientX);
                      const onMove = (ev: PointerEvent) => update(ev.clientX);
                      const onUp = () => {
                        el.removeEventListener("pointermove", onMove);
                        el.removeEventListener("pointerup", onUp);
                      };
                      el.addEventListener("pointermove", onMove);
                      el.addEventListener("pointerup", onUp);
                    }}
                  >
                    <div
                      className="stream-vol-fill"
                      style={{ width: `${currentVol}%` }}
                    />
                    <div
                      className="stream-vol-thumb"
                      style={{ left: `${currentVol}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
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
          <div className="stream-menu stream-watch-menu">
            <a
              href={info.kick?.watchUrl || "https://kick.com/skatmaysquad"}
              target="_blank"
              rel="noreferrer"
            >
              <ProviderIcon provider="kick" />
              <span>Kick</span>
            </a>
            <a
              href={
                info.youtube?.watchUrl ||
                "https://www.youtube.com/@skatmaySQUAD"
              }
              target="_blank"
              rel="noreferrer"
            >
              <ProviderIcon provider="youtube" />
              <span>YouTube</span>
            </a>
            <a
              href="https://www.twitch.tv/skatmaysquad"
              target="_blank"
              rel="noreferrer"
            >
              <ProviderIcon provider="twitch" />
              <span>Twitch</span>
            </a>
          </div>
        </div>
        {phone ? (
          <button
            type="button"
            title={tr("Свернуть")}
            aria-label={tr("Свернуть")}
            onClick={() => setOpen(false)}
          >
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
            ref={iframeRef}
            key={iframeSrc}
            src={iframeSrc}
            title={title}
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}
    </aside>
  );
}
