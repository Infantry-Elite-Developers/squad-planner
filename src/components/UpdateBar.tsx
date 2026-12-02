import { tr } from "../i18n";
import { useStale } from "../update";

export default function UpdateBar() {
  const stale = useStale();
  if (!stale) return null;
  return (
    <div className="update-bar" role="status" aria-live="polite">
      <b>{tr("Сайт обновился")}</b>
      <span>{tr("обнови страницу, ничего не пропадёт")}</span>
      <button onClick={() => location.reload()}>{tr("Обновить")}</button>
    </div>
  );
}
