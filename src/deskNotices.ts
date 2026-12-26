import { useCallback, useEffect, useState } from "react";
import { tr } from "./i18n";
import { addNotice } from "./notices";
import { changed, desk as fetchDesk } from "./tickets";
import type { Flash } from "./useToast";

export function useDeskNotices(staff: boolean, flash: Flash) {
  const [waiting, setWaiting] = useState(0);

  useEffect(() => {
    const names = {
      open: tr("Открыто"),
      work: tr("В работе"),
      done: tr("Готово"),
      nobug: tr("Не баг"),
    };
    const check = () =>
      changed().then(
        (list) => {
          const texts = list.map(
            (t) =>
              `${tr("Обращение #{id}: {status}", { id: t.id, status: names[t.status] })}${t.reply ? ` · ${t.reply}` : ""}`,
          );
          list.forEach((t, i) => addNotice({ text: texts[i], ticket: t.id }));
          if (texts[0]) flash(texts[0], "ok", 9000);
        },
        () => undefined,
      );
    check();
    const id = window.setInterval(check, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [flash]);

  const checkDesk = useCallback(
    (quiet?: boolean) => {
      if (!staff) return;
      const levels = {
        low: tr("Мелочь"),
        mid: tr("Мешает"),
        high: tr("Не работает"),
      };
      fetchDesk().then(
        ({ open, fresh }) => {
          setWaiting(open);
          const texts = fresh.map((t) => {
            const body = t.body.replace(/\s+/g, " ").trim();
            return `${tr("Новое обращение #{id} · {level}", { id: t.id, level: levels[t.level] ?? t.level })}: ${body.length > 90 ? `${body.slice(0, 90)}…` : body}`;
          });
          fresh.forEach((t, i) => addNotice({ text: texts[i], ticket: t.id, desk: true }));
          if (texts.length && !quiet)
            flash(
              texts.length === 1 ? texts[0] : tr("Новых обращений: {n}", { n: texts.length }),
              "info",
              9000,
            );
        },
        () => undefined,
      );
    },
    [staff, flash],
  );

  useEffect(() => {
    if (!staff) return;
    checkDesk();
    const id = window.setInterval(checkDesk, 60 * 1000);
    const back = () => {
      if (document.visibilityState === "visible") checkDesk();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", back);
    };
  }, [staff, checkDesk]);

  return { waiting, checkDesk };
}
