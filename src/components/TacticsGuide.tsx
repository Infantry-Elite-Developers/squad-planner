import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { tr } from "../i18n";
import {
  CopyIcon,
  EyeIcon,
  HistoryIcon,
  KeyIcon,
  LogOutIcon,
  MapIcon,
  PencilIcon,
  PlusIcon,
  SaveIcon,
  TrashIcon,
  UsersIcon,
} from "./Icons";

type Row = { icon: ReactNode; label: string; text: string; danger?: boolean };

const rows = (): { title: string; list: Row[] }[] => [
  {
    title: tr("Карта"),
    list: [
      {
        icon: <PlusIcon />,
        label: tr("Новая тактика"),
        text: tr(
          "Очищает карту под новый план. Если на карте есть несохранённое, сначала спросит, сохранить ли его. Нарисуй план, впиши название и нажми Сохранить.",
        ),
      },
      {
        icon: <MapIcon />,
        label: tr("Открыть на карте"),
        text: tr(
          "Копия тактики ложится к тебе на карту. Дальше правишь черновик, а тактика не меняется, пока не нажмёшь Сохранить карту в тактику.",
        ),
      },
      {
        icon: <UsersIcon />,
        label: tr("Редактировать вместе онлайн"),
        text: tr(
          "Открывает саму тактику. Все в комнате видят правки и курсоры друг друга, всё сохраняется само. Есть у автора и редакторов.",
        ),
      },
      {
        icon: <EyeIcon />,
        label: tr("Смотреть онлайн"),
        text: tr(
          "Как онлайн, только без правок: видно, как автор меняет план. Для тактик клана и публичных.",
        ),
      },
      {
        icon: <SaveIcon />,
        label: tr("Сохранить карту в тактику"),
        text: tr(
          "Записывает в тактику то, что сейчас у тебя на карте. Прошлая версия остаётся в Истории версий.",
        ),
      },
    ],
  },
  {
    title: tr("Тактика"),
    list: [
      {
        icon: <PencilIcon />,
        label: tr("Переименовать"),
        text: tr("Новое название видят все, у кого есть доступ."),
      },
      {
        icon: <HistoryIcon />,
        label: tr("История версий"),
        text: tr(
          "Последние 30 версий: перед каждым сохранением и раз в 10 минут в онлайне. Любую можно вернуть, текущая тоже останется в истории.",
        ),
      },
      {
        icon: <CopyIcon />,
        label: tr("Сделать копию себе"),
        text: tr(
          "Своя копия появится в Мои. Правь как хочешь, оригинал не меняется.",
        ),
      },
      {
        icon: <KeyIcon />,
        label: tr("Доступ и редакторы"),
        text: tr(
          "Кто видит: только ты и редакторы, клан или все, кто вошёл на сайт. Кто может менять: позови редактора по нику или ссылкой, она работает сутки.",
        ),
      },
      {
        icon: <LogOutIcon />,
        label: tr("Выйти из редакторов"),
        text: tr(
          "Если тебя позвали редактором, а тактика больше не нужна. Менять её ты больше не сможешь.",
        ),
        danger: true,
      },
      {
        icon: <TrashIcon />,
        label: tr("Удалить"),
        text: tr(
          "Тактика уходит в Корзину и хранится там 30 дней, оттуда её можно восстановить.",
        ),
        danger: true,
      },
    ],
  },
];

export default function TacticsGuide({ onClose }: { onClose: () => void }) {
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ok.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="backdrop" onMouseDown={onClose}>
      <div
        className="dialog tac-guide"
        role="dialog"
        aria-modal="true"
        aria-label={tr("Как работают тактики")}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2>{tr("Как работают тактики")}</h2>
        <div className="tac-guide-body">
          <p>
            {tr(
              "Всё, что на карте, это твой черновик: он хранится только у тебя в браузере. Тактика это план, сохранённый на сайте, его видят те, кому ты открыл доступ.",
            )}
          </p>
          <div className="tac-guide-flow">
            <b>{tr("Как готовить план вместе")}</b>
            <ol>
              <li>
                {tr(
                  "Впиши название в Тактиках и нажми Сохранить. Можно и с пустой карты, расставите всё вместе.",
                )}
              </li>
              <li>
                {tr(
                  "В Доступе и редакторах открой тактику клану или позови редакторов.",
                )}
              </li>
              <li>
                {tr(
                  "Все жмут Редактировать вместе онлайн: правите одну тактику, всё сохраняется само.",
                )}
              </li>
            </ol>
          </div>
          {rows().map((s) => (
            <section key={s.title}>
              <span className="tac-menu-sec">{s.title}</span>
              {s.list.map((r) => (
                <div
                  key={r.label}
                  className={r.danger ? "tac-item ic-red" : "tac-item"}
                >
                  {r.icon}
                  <span>
                    <b>{r.label}</b>
                    <small>{r.text}</small>
                  </span>
                </div>
              ))}
            </section>
          ))}
        </div>
        <div className="dialog-actions">
          <button ref={ok} className="primary" onClick={onClose}>
            {tr("Понятно")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
