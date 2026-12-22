import { Component, type ErrorInfo, type ReactNode } from "react";
import { tr } from "../i18n";
import { report } from "../log";

type State = { err: boolean };

export default class Crash extends Component<{ children: ReactNode }, State> {
  state: State = { err: false };

  static getDerivedStateFromError(): State {
    return { err: true };
  }

  componentDidCatch(e: Error, info: ErrorInfo) {
    report("react", e.message, `${e.stack ?? ""}\n${info.componentStack ?? ""}`);
  }

  reset() {
    if (!confirm(tr("Очистить карту в этом браузере? Сохранённые на сервере тактики не пропадут.")))
      return;
    try {
      localStorage.removeItem("sqp:v1");
      for (const key of Object.keys(sessionStorage)) {
        if (key.startsWith("sqp:notebook:")) sessionStorage.removeItem(key);
      }
    } finally {
      location.reload();
    }
  }

  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="crash">
        <h2>{tr("Что-то сломалось")}</h2>
        <p>
          {tr(
            "Мы уже получили отчёт об ошибке. План сохраняется в браузере сам, попробуй перезагрузить.",
          )}
        </p>
        <div className="crash-actions">
          <button className="primary" onClick={() => location.reload()}>
            {tr("Перезагрузить")}
          </button>
          <button onClick={() => this.reset()}>{tr("Начать с чистой карты")}</button>
        </div>
      </div>
    );
  }
}
