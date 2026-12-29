import { useRef, useState, type ReactNode } from "react";
import { useDismiss } from "../dismiss";
import { lang, tr } from "../i18n";
import {
  HistoryIcon,
  ImageDownIcon,
  InfoIcon,
  LockIcon,
  MoreIcon,
  OverlayIcon,
  FlagIcon,
} from "./Icons";

type Props = {
  onDrafts?: () => void;
  storageError: boolean;
  onOverlay: () => void;
  onNavigator: () => void;
  newOverlay: boolean;
  hints: boolean;
  langs: ReactNode;
  themes: ReactNode;
  onPng: () => void;
  onHints: (v: boolean) => void;
  onHelp: () => void;
  onLicense: () => void;
};

export default function More({
  hints,
  langs,
  themes,
  onPng,
  onHints,
  onHelp,
  onLicense,
  onOverlay,
  onNavigator,
  onDrafts,
  storageError,
  newOverlay,
}: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useDismiss(box, open, setOpen);
  const go = (f: () => void) => () => {
    setOpen(false);
    f();
  };
  return (
    <div className="acct more" ref={box}>
      <button
        className="more-btn"
        data-new={newOverlay}
        title={tr("Ещё")}
        aria-label={tr("Ещё")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MoreIcon />
      </button>
      {open && (
        <div className="acct-pop">
          <button className="acct-item" aria-haspopup="dialog" onClick={go(onOverlay)}>
            <OverlayIcon />
            {tr("Оверлей для Squad")}
            <span className="overlay-os">Windows</span>
          </button>
          <button className="acct-item" aria-haspopup="dialog" onClick={go(onNavigator)}>
            <FlagIcon />
            {tr("Навигатор")}
          </button>
          {onDrafts && (
            <button className="acct-item" onClick={go(onDrafts)}>
              <HistoryIcon />
              {tr("Черновики")}
              <span className="overlay-os">
                {storageError ? tr("Ошибка записи") : tr("Автосохранение")}
              </span>
            </button>
          )}
          <button className="acct-item" onClick={go(onPng)}>
            <ImageDownIcon />
            {tr("Сохранить картинкой")}
          </button>
          <button className="acct-item" onClick={go(onHelp)}>
            <InfoIcon />
            {tr("Управление и помощь")}
          </button>
          <label className="acct-item check">
            <input type="checkbox" checked={hints} onChange={(e) => onHints(e.target.checked)} />
            {tr("Показывать подсказки")}
          </label>
          <button className="acct-item" onClick={go(onLicense)}>
            <LockIcon />
            {tr("Лицензия")}
          </button>
          <a className="acct-item" href={lang === "en" ? "/en/" : "/about/"} target="_blank">
            <InfoIcon />
            {tr("О планере")}
          </a>
          <div className="more-group">
            <span>{tr("Тема")}</span>
            <div className="more-lang">{themes}</div>
          </div>
          <div className="more-group">
            <span>{tr("Язык")}</span>
            <div className="more-lang">{langs}</div>
          </div>
        </div>
      )}
    </div>
  );
}
