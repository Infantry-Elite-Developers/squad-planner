import { useEffect, useRef } from "react";
import { tr } from "../i18n";
import type { Fault } from "../localAccess";
import { TOUCH } from "../touch";
import { FlagIcon, OverlayIcon, SaveIcon } from "./Icons";
import ToolIcon from "./ToolIcon";
import "./OverlayOffer.css";

const installer =
  "https://github.com/Infantry-Elite-Developers/squad-planner/releases/latest/download/Squad-Planner-Overlay-Setup.exe";

const FAULTS: Record<Fault, string> = {
  silent: "Оверлей не отвечает. Запусти его, сайт подключится сам.",
  again:
    "Оверлей не отвечает. Запусти его и подключи ещё раз. Если браузер спросит доступ, разреши.",
  denied:
    "Браузер не пускает сайт к оверлею. Разреши доступ к локальной сети: значок слева от адреса сайта.",
};

export default function OverlayOffer({
  connected,
  on,
  fault,
  onLink,
  onClose,
}: {
  connected: boolean;
  on: boolean;
  fault: Fault | null;
  onLink: (on: boolean) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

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
          <div className="overlay-action">
            {!connected && (
              <a href={installer} download>
                <SaveIcon />
                {tr("Скачать для Windows")}
              </a>
            )}
            {on ? (
              <button onClick={() => onLink(false)}>
                {connected ? tr("Отключить") : tr("Не искать")}
              </button>
            ) : (
              !TOUCH && (
                <button onClick={() => onLink(true)}>
                  {fault ? tr("Подключить ещё раз") : tr("Уже стоит, подключить")}
                </button>
              )
            )}
          </div>
          <p className="overlay-note" role="status">
            {fault
              ? tr(FAULTS[fault])
              : on &&
                !connected &&
                tr("Ищем оверлей. Если браузер спросит доступ к локальной сети, разреши.")}
          </p>
        </div>
      </div>
    </dialog>
  );
}
