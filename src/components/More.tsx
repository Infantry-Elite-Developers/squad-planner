import { useRef, useState, type ReactNode } from "react";
import { useDismiss } from "../dismiss";
import { tr } from "../i18n";
import { ImageDownIcon, InfoIcon, MoreIcon, TrashIcon } from "./Icons";

type Props = {
  blank: boolean;
  hints: boolean;
  langs: ReactNode;
  onPng: () => void;
  onHints: (v: boolean) => void;
  onHelp: () => void;
  onClear: () => void;
};

export default function More({ blank, hints, langs, onPng, onHints, onHelp, onClear }: Props) {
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
          <div className="more-lang">{langs}</div>
          <button className="acct-item out danger" disabled={blank} onClick={go(onClear)}>
            <TrashIcon />
            {tr("Очистить карту")}
          </button>
        </div>
      )}
    </div>
  );
}
