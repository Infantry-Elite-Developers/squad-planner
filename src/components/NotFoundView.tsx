import { tr } from "../i18n";

export default function NotFoundView({ onHome }: { onHome: () => void }) {
  return (
    <div
      className="not-found"
      role="region"
      aria-label={tr("Страница не найдена")}
    >
      <div className="not-found-card">
        <div className="not-found-code">404</div>
        <h1 className="not-found-title">{tr("Страница не найдена")}</h1>
        <p className="not-found-text">
          {tr("Такого адреса здесь нет или ссылка устарела.")}
        </p>
        <button type="button" className="not-found-btn" onClick={onHome}>
          {tr("На главную")}
        </button>
      </div>
    </div>
  );
}
