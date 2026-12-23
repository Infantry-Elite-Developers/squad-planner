import { useEffect, useRef, useState } from "react";
import { tr } from "../i18n";
import { FlagIcon, OverlayIcon, SaveIcon } from "./Icons";
import ToolIcon from "./ToolIcon";
import "./OverlayOffer.css";

const file = "Squad-Planner-Overlay-Setup.exe";
const repo = "Infantry-Elite-Developers/squad-planner";

type Release = {
  draft: boolean;
  prerelease: boolean;
  assets: { name: string; state: string; browser_download_url: string }[];
};

async function installer(signal: AbortSignal) {
  if (import.meta.env.DEV) {
    const response = await fetch("/" + file, { method: "HEAD", signal });
    return response.ok && !response.headers.get("content-type")?.includes("text/html")
      ? "/" + file
      : "";
  }
  const response = await fetch(`https://api.github.com/repos/${repo}/releases`, { signal });
  if (!response.ok) throw new Error(String(response.status));
  const releases: Release[] = await response.json();
  return (
    releases
      .filter((r) => !r.draft && !r.prerelease)
      .flatMap((r) => r.assets)
      .find((a) => a.name === file && a.state === "uploaded")?.browser_download_url ?? ""
  );
}

export default function OverlayOffer({
  connected,
  onClose,
}: {
  connected: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    installer(AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]))
      .then(setUrl)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [attempt]);

  return (
    <dialog
      className="overlay-offer"
      ref={dialog}
      aria-labelledby="overlay-title"
      onClose={onClose}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current?.close();
      }}
    >
      <div className="overlay-layout">
        <img
          src="./overlay-preview.webp"
          alt={tr("Точки RAAS и цели миномёта на карте Black Coast")}
        />
        <div className="overlay-details">
          <button
            className="overlay-close"
            aria-label={tr("Закрыть")}
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
          <div className="overlay-platform" data-connected={connected}>
            <OverlayIcon /> {connected ? tr("Оверлей подключён") : "Squad Planner • Windows"}
          </div>
          <h2 id="overlay-title">{tr("Оверлей для Squad")}</h2>
          <p>
            {tr(
              "Карта поверх игры. Выбранные точки и метки из планировщика появляются в оверлее автоматически.",
            )}
          </p>
          <div className="overlay-feature">
            <FlagIcon />
            {tr("Следующие точки RAAS и Invasion")}
          </div>
          <div className="overlay-feature">
            <ToolIcon id="calc" />
            {tr("Азимут и дальность до целей")}
          </div>
          <div className="overlay-action" aria-live="polite">
            {url ? (
              <a href={url} download>
                <SaveIcon />
                {tr("Скачать для Windows")}
              </a>
            ) : failed ? (
              <button
                onClick={() => {
                  setFailed(false);
                  setAttempt((n) => n + 1);
                }}
              >
                {tr("Проверить загрузку ещё раз")}
              </button>
            ) : url === "" ? (
              <span>{tr("Установщик ещё не опубликован")}</span>
            ) : (
              <span>{tr("Проверяем доступность установщика…")}</span>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
