import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { GreetCtx } from "../greet";
import { tr } from "../i18n";
import "../tour.css";
import { LinkIcon, MapIcon, UsersIcon } from "./Icons";

type Step = {
  at: () => Element | null | undefined;
  title: string;
  text: string;
};
type Box = { top: number; left: number; width: number; height: number };

const PAD = 8;
const GAP = 14;

const q = (s: string) => () => document.querySelector(s);
const tab = (name: string) => () =>
  [...document.querySelectorAll(".sidebar .tab")].find((e) => e.textContent?.includes(name));

function steps(phone: boolean): Step[] {
  const auth = {
    at: q(".topbar .discord-in, .topbar .account"),
    title: tr("Вход через Discord"),
    text: tr("Войди через Discord, чтобы сохранять тактики и править их вместе онлайн."),
  };
  const mortar = {
    at: q(".mode-sw"),
    title: tr("Миномёт"),
    text: tr(
      "В режиме Миномёт ставишь орудие и цели, а блокнот считает азимут и прицел с учётом высот. Расстановка плана при этом не меняется.",
    ),
  };
  const phases = {
    at: q(".dock-bar .phases"),
    title: tr("Фазы"),
    text: tr(
      "Разбей план на этапы: у каждой фазы своя расстановка, + копирует текущую фазу. Если у маршрута выбрана техника, рядом появится плеер, который проигрывает движение.",
    ),
  };
  const share = {
    at: q(".topbar button.primary"),
    title: tr("Поделиться"),
    text: tr(
      "Одна кнопка, и у тебя ссылка на план. Её можно кинуть в Discord, по ней откроется то же самое.",
    ),
  };
  if (phone)
    return [
      auth,
      {
        at: q(".topbar .dropdown"),
        title: tr("Карта"),
        text: tr("Здесь выбираешь карту. Слой меняется кнопкой под ней."),
      },
      {
        at: q(".topbar .isl button"),
        title: tr("Значки"),
        text: tr("Тут постройки, пехота и техника. Выбери значок и тапни по карте."),
      },
      {
        at: q(".dock .tools"),
        title: tr("Рисование"),
        text: tr(
          "Стрелки, маршруты, удары, кисть, метки, абилки командира и зоны огня, полоску можно листать. Долгое нажатие на значок или линию удаляет его.",
        ),
      },
      mortar,
      phases,
      {
        at: q(`.topbar button[aria-label='${tr("Слой и настройки")}']`),
        title: tr("Деки и тактики"),
        text: tr(
          "Под шестерёнкой фракции с деками, значки на карте, тактики и вид карты. Тактики сохраняются в библиотеку, их можно править вместе онлайн.",
        ),
      },
      share,
    ];
  return [
    auth,
    {
      at: q(".topbar .dropdown"),
      title: tr("Карта"),
      text: tr(
        "Здесь выбираешь карту, справа от неё слой. Сетка и точки захвата включаются в Вид карты.",
      ),
    },
    {
      at: q(".leftbar"),
      title: tr("Значки"),
      text: tr(
        "Постройки, пехота и техника. Кликни значок, потом место на карте. Значки собираются в отряды.",
      ),
    },
    {
      at: q(".dock-bar .tools"),
      title: tr("Рисование"),
      text: tr(
        "Стрелки, маршруты со временем в пути, удары, кисть, метки, абилки командира и зоны огня. Наведи на кнопку, чтобы узнать, что она делает.",
      ),
    },
    mortar,
    phases,
    {
      at: tab(tr("Фракции")),
      title: tr("Фракции"),
      text: tr("Выбери фракции своих и противника, и увидишь их деки на этом слое."),
    },
    {
      at: tab(tr("Тактики")),
      title: tr("Тактики"),
      text: tr(
        "Сохраняй планы в библиотеку и правь их вместе с командой онлайн: все видят правки и курсоры друг друга.",
      ),
    },
    share,
  ];
}

function rectOf(el: Element | null | undefined): Box | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight) return null;
  return {
    top: r.top - PAD,
    left: r.left - PAD,
    width: r.width + PAD * 2,
    height: r.height + PAD * 2,
  };
}

function place(hole: Box | null, card: { w: number; h: number }, phone: boolean) {
  const vw = innerWidth;
  const vh = innerHeight;
  const clampX = (x: number) => Math.max(12, Math.min(vw - card.w - 12, x));
  const clampY = (y: number) => Math.max(12, Math.min(vh - card.h - 12, y));
  if (!hole) return { left: (vw - card.w) / 2, top: (vh - card.h) / 2 };
  if (phone) {
    const low = hole.top + hole.height / 2 > vh / 2;
    return {
      left: clampX((vw - card.w) / 2),
      top: low ? 12 : vh - card.h - 12,
    };
  }
  const cx = hole.left + hole.width / 2 - card.w / 2;
  if (hole.top + hole.height + GAP + card.h < vh)
    return { left: clampX(cx), top: hole.top + hole.height + GAP };
  if (hole.top - GAP - card.h > 0) return { left: clampX(cx), top: hole.top - GAP - card.h };
  const cy = clampY(hole.top + hole.height / 2 - card.h / 2);
  if (hole.left + hole.width + GAP + card.w < vw)
    return { left: hole.left + hole.width + GAP, top: cy };
  if (hole.left - GAP - card.w > 0) return { left: hole.left - GAP - card.w, top: cy };
  return { left: clampX(cx), top: vh - card.h - 12 };
}

function Hero({ title, text, children }: { title: ReactNode; text: string; children: ReactNode }) {
  return (
    <div className="tour-hero" role="dialog" aria-modal="true">
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </div>
  );
}

type Props = { phone: boolean; onClose: () => void };

export default function Tour(props: Props) {
  return useContext(GreetCtx) ? <Steps {...props} /> : null;
}

function Steps({ phone, onClose }: Props) {
  const [list] = useState(() => steps(phone));
  const [i, setI] = useState(-1);
  const [hole, setHole] = useState<Box | null>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const card = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const last = list.length;

  const measure = useCallback(() => {
    const h = i >= 0 && i < last ? rectOf(list[i].at()) : null;
    setHole(h);
    const c = card.current;
    if (c) setPos(place(h, { w: c.offsetWidth, h: c.offsetHeight }, phone));
  }, [i, last, list, phone]);

  useLayoutEffect(measure, [measure]);

  useEffect(() => {
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, [measure]);

  const next = useCallback(() => (i >= last ? onClose() : setI(i + 1)), [i, last, onClose]);
  const back = useCallback(() => setI(Math.max(-1, i - 1)), [i]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const buttons = [...(root.current?.querySelectorAll("button") ?? [])];
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "Enter" && at >= 0) return e.stopPropagation();
      if (e.key === "Tab" && buttons.length) {
        const to = at < 0 ? 0 : at + (e.shiftKey ? -1 : 1) + buttons.length;
        buttons[to % buttons.length].focus();
      } else if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" || e.key === "Enter") next();
      else if (e.key === "ArrowLeft" && i >= 0) back();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [next, back, onClose, i]);

  const step = i >= 0 && i < last ? list[i] : null;

  return createPortal(
    <div className="tour" ref={root}>
      <div
        className={hole ? "tour-hole" : "tour-hole none"}
        style={
          hole ?? {
            top: innerHeight / 2,
            left: innerWidth / 2,
            width: 0,
            height: 0,
          }
        }
      />
      {i === -1 && (
        <Hero
          title={
            <>
              Squad Planner <b className="clan-plate">PE</b>
            </>
          }
          text={tr(
            "Планировщик тактик для Squad: расставляй отряды, рисуй маршруты, считай миномёт и разбирай план с командой.",
          )}
        >
          <div className="tour-feats">
            <span>
              <MapIcon />
              {tr("Все карты и слои")}
            </span>
            <span>
              <UsersIcon />
              {tr("Вместе онлайн")}
            </span>
            <span>
              <LinkIcon />
              {tr("Ссылкой в Discord")}
            </span>
          </div>
          <div className="tour-actions">
            <button className="tour-skip" onClick={onClose}>
              {tr("Пропустить")}
            </button>
            <button className="tour-go" autoFocus onClick={() => setI(0)}>
              {tr("Показать, как тут всё устроено")}
            </button>
          </div>
        </Hero>
      )}
      {i === last && (
        <Hero
          title={tr("Готово")}
          text={tr(
            "Обучение можно пройти ещё раз: кнопка ⓘ внизу экрана, потом Пройти обучение. Удачной игры!",
          )}
        >
          <div className="tour-actions">
            <button className="tour-go" autoFocus onClick={onClose}>
              {tr("Начать планировать")}
            </button>
          </div>
        </Hero>
      )}
      {step && (
        <div key={i} ref={card} className="tour-card" role="dialog" aria-modal="true" style={pos}>
          <div className="tour-bar">
            <i style={{ width: `${((i + 1) / last) * 100}%` }} />
          </div>
          <span className="tour-n">
            {i + 1} / {last}
          </span>
          <h3>{step.title}</h3>
          <p>{step.text}</p>
          <div className="tour-actions">
            {i < last - 1 && (
              <button className="tour-skip tour-done" onClick={onClose}>
                {tr("Мне всё понятно")}
              </button>
            )}
            <button className="tour-skip" onClick={back}>
              {tr("Назад")}
            </button>
            <button className="tour-go" autoFocus onClick={next}>
              {i === last - 1 ? tr("Готово") : tr("Далее")}
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
