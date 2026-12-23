import { useRef, useState, type ReactNode } from "react";
import { useDismiss } from "../dismiss";
import { tr } from "../i18n";
import { HistoryIcon, ImageDownIcon, InfoIcon, LockIcon, MoreIcon } from "./Icons";

type Props = {
  onDrafts?: () => void;
  storageError: boolean;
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
  onDrafts,
  storageError,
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
        title={tr("Ещё")}
        aria-label={tr("Ещё")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MoreIcon />
      </button>
      {open && (
        <div className="acct-pop">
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
          <div className="more-theme">
            <span>{tr("Тема")}</span>
            <div className="more-lang">{themes}</div>
          </div>
          <div className="more-lang">{langs}</div>
        </div>
      )}
    </div>
  );
}
