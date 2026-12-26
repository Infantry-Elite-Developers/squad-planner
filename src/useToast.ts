import { useCallback, useState, type ReactNode } from "react";
import type { ToastItem, ToastKind } from "./components/Toast";

const BAD =
  /^(Не удалось|Не получилось|Ошибка|Слишком часто|Сайт недоступен|Отправка пока|Нет прав|Could not|Failed|Error|Too often|No rights)/i;
const GOOD =
  /(сохранен|скопирован|принято|загружен|удален|отправлено|спасибо|Готово|saved|copied|received|loaded|deleted|sent|thanks|Done)/i;

export function useToast() {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const flash = useCallback((text: ReactNode, want?: ToastKind, ms?: number) => {
    const s = typeof text === "string" ? text : "";
    const kind = want ?? (BAD.test(s) ? "err" : GOOD.test(s) ? "ok" : "info");
    setToast({
      key: Date.now(),
      body: text,
      kind,
      ms: ms ?? Math.min(9000, Math.max(4000, 2500 + (s.length || 60) * 45)),
    });
  }, []);
  return { toast, closeToast, flash };
}

export type Flash = ReturnType<typeof useToast>["flash"];
