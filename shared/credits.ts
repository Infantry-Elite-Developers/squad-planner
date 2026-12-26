export const INVITE = "https://discord.gg/sqMyPJzgAD";

export type Person = {
  id: string;
  name: string;
  role: string;
  work: string[];
  github?: string;
  links?: { kind: "youtube" | "twitch" | "discord" | "boosty"; url: string }[];
};

export const LEADER: Person = {
  id: "420909100419907595",
  name: "Skatmay",
  role: "Главнокомандующий ПЕХ ЭЛИТОЙ",
  work: [],
  links: [
    { kind: "youtube", url: "https://www.youtube.com/@skatmaySQUAD" },
    { kind: "twitch", url: "https://www.twitch.tv/skatmaysquad" },
    { kind: "discord", url: INVITE },
  ],
};

export const TEAM: Person[] = [
  {
    id: "317212797878403084",
    name: "mrklv_vn",
    role: "Разработчик",
    github: "https://github.com/mrklv01",
    links: [{ kind: "boosty", url: "https://boosty.to/mrklv_vn" }],
    work: [
      "Палитра значков",
      "Отряды и группы",
      "Деки фракций",
      "Абилки CMD",
      "Новый интерфейс",
      "Мобильная версия",
      "Локализация",
      "Сервер и база тактик",
      "Вход через Discord",
      "Библиотека тактик",
      "Совместная работа",
      "Зоны огня",
      "Зоны захвата",
      "Обучение и подсказки",
      "Обращения",
      "Безопасность",
      "Бэкапы и мониторинг",
      "Миномёт",
      "Территориальный контроль",
      "Данные из игры",
      "Таймер респауна",
      "Статистика",
      "Лицензия",
    ],
  },
  {
    id: "1249111099333414976",
    name: "xreddead",
    role: "Разработчик",
    github: "https://github.com/xreddead",
    links: [{ kind: "boosty", url: "https://boosty.to/xreddead" }],
    work: [
      "Основа проекта",
      "Карты и границы",
      "Сетка и слои",
      "Стрелки и маршруты",
      "Симуляция движения",
      "Автосохранение",
      "Ссылки на план",
      "Экспорт JPG",
      "Отмена и повтор",
      "Расстановка из деки",
      "Панель отрядов",
      "Фазы плана",
      "Управление WASD",
      "Видимость тактик",
      "Фракции по слоям",
      "Плеер стримов",
      "Кисть и ластик",
      "Тайлы карты",
      "Автодеплой",
      "Anvil TC",
      "Защита онлайн-редактора",
    ],
  },
];
