import { useState } from "react";
import { createPortal } from "react-dom";
import { useEscape } from "../dismiss";
import { tr } from "../i18n";
import type { Shared } from "../save";
import { addShare, sendReport, type ReportInfo, type ReportLevel } from "../tactics";
import { remember } from "../tickets";

type Props = {
  canShare: boolean;
  info: () => ReportInfo;
  plan: () => Shared;
  onClose: () => void;
  onDone: (msg: string) => void;
};

const LEVELS: { id: ReportLevel; name: string }[] = [
  { id: "low", name: tr("Мелочь") },
  { id: "mid", name: tr("Мешает") },
  { id: "high", name: tr("Не работает") },
];

const FAIL: Record<string, string> = {
  "429": tr("Слишком часто, попробуй через 10 минут"),
  "503": tr("Отправка пока не настроена"),
};

const DRAFT = "sqp:report-draft";

const readDraft = () => {
  try {
    return sessionStorage.getItem(DRAFT) ?? "";
  } catch {
    return "";
  }
};

const saveDraft = (text: string) => {
  try {
    if (text) sessionStorage.setItem(DRAFT, text);
    else sessionStorage.removeItem(DRAFT);
  } catch {
    return;
  }
};

export default function Report({ canShare, info, plan, onClose, onDone }: Props) {
  const [text, setText] = useState(readDraft);
  const [attach, setAttach] = useState(true);
  const [level, setLevel] = useState<ReportLevel>("mid");
  const [busy, setBusy] = useState(false);
  const [noPlan, setNoPlan] = useState(false);

  const type = (v: string) => {
    setText(v);
    saveDraft(v);
  };

  useEscape(onClose);

  const send = async (withPlan: boolean) => {
    setBusy(true);
    setNoPlan(false);
    try {
      let share: string | undefined;
      if (withPlan) {
        share = await addShare(plan()).then(
          (r) => r.id,
          () => undefined,
        );
        if (!share) {
          setNoPlan(true);
          setBusy(false);
          return;
        }
      }
      const t = await sendReport({ ...info(), text: text.trim(), share, level });
      remember(t);
      saveDraft("");
      onDone(tr("Обращение #{id} принято, спасибо! Статус: ⓘ → «Мои обращения»", { id: t.id }));
      onClose();
    } catch (e) {
      onDone(FAIL[(e as Error).message] ?? tr("Не получилось отправить, попробуй ещё раз"));
      setBusy(false);
    }
  };

  return createPortal(
    <div className="backdrop" onMouseDown={onClose}>
      <div
        className="dialog report"
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2>{tr("Сообщить о проблеме")}</h2>
        <p>
          {tr(
            "Опиши, что случилось и что ты делал перед этим. Сообщение уйдёт разработчикам в Discord вместе с твоим ником и технической информацией: браузер, экран, последние ошибки.",
          )}
        </p>
        <div className="report-level" role="radiogroup" aria-label={tr("Насколько мешает")}>
          {LEVELS.map((l) => (
            <button
              key={l.id}
              role="radio"
              aria-checked={level === l.id}
              className={`${l.id}${level === l.id ? " on" : ""}`}
              onClick={() => setLevel(l.id)}
            >
              <i />
              {l.name}
            </button>
          ))}
        </div>
        <textarea
          autoFocus
          value={text}
          maxLength={1500}
          placeholder={tr("Например: поставил точку на Al Basrah, а она пропала после обновления")}
          onChange={(e) => type(e.target.value)}
        />
        {canShare && (
          <label className="check">
            <input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} />
            {tr("Приложить план с карты")}
          </label>
        )}
        {noPlan && (
          <p className="report-noplan" role="alert">
            {tr("План не приложился, обращение ещё не отправлено.")}{" "}
            <button onClick={() => send(false)}>{tr("Отправить без плана")}</button>
          </p>
        )}
        <div className="dialog-actions">
          <button
            onClick={() => {
              saveDraft("");
              onClose();
            }}
          >
            {tr("Отмена")}
          </button>
          <button
            className="primary"
            disabled={busy || text.trim().length < 3}
            onClick={() => send(attach && canShare)}
          >
            {noPlan ? tr("Повторить") : tr("Отправить")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
