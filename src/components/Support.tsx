import { useRef } from "react";
import { tr } from "../i18n";
import { HeartIcon } from "./Icons";

export const boosty = "https://boosty.to/xreddead";

export default function Support({ menu = false, close }: { menu?: boolean; close?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className={menu ? "acct-item support" : "support"}
        onClick={() => ref.current?.showModal()}
        aria-haspopup="dialog"
      >
        <HeartIcon />
        {tr("Поддержать проект")}
      </button>
      <dialog
        ref={ref}
        className="support-dialog"
        aria-label={tr("Поддержать проект")}
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          if (e.target === e.currentTarget) ref.current?.close();
        }}
        onClose={close}
      >
        <section>
          <button
            className="support-close"
            aria-label={tr("Закрыть")}
            onClick={() => ref.current?.close()}
          >
            ×
          </button>
          <HeartIcon />
          <h2>{tr("Поддержать Squad Planner")}</h2>
          <p>
            {tr(
              "Планировщик и оверлей бесплатны. Донаты помогают оплачивать серверы, обновлять карты и развивать проект.",
            )}
          </p>
          <a
            href={boosty}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => ref.current?.close()}
          >
            {tr("Поддержать на Boosty")} ↗
          </a>
        </section>
      </dialog>
    </>
  );
}
