export const INVITE = "https://discord.gg/sqMyPJzgAD";

export type Person = {
  id: string;
  name: string;
  role: string;
  work: string[];
  links?: { kind: "youtube" | "twitch" | "discord"; url: string }[];
};

export const LEADER: Person = {
  id: "420909100419907595",
  name: "Skatmay",
  role: "Глава Пех Элиты",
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
    name: "CyberSlon",
    role: "Разработчик",
    work: [
      "Палитра значков, перетаскивание и поворот",
      "Отряды и группы",
      "Колоды фракций",
      "Абилки командира",
      "Новый интерфейс и мобильная вёрстка",
      "Русский и английский",
      "Сервер и база тактик",
      "Вход через Discord и роли",
      "Библиотека, версии и корзина",
      "Совместная работа онлайн",
      "Зоны огня и стрелки удара",
      "Тесты и безопасность",
    ],
  },
  {
    id: "1249111099333414976",
    name: "xreddead",
    role: "Разработчик",
    work: [
      "Основа проекта и карты",
      "Сетка, слои и точки RAAS",
      "Стрелки и маршруты со временем в пути",
      "Автосохранение и ссылки на план",
      "Симуляция движения",
      "Экспорт PNG, отмена и повтор",
      "Техника и FOB из колоды",
      "Панель отрядов и групповые маршруты",
      "Фазы плана",
      "Мобильное управление",
      "Видимость тактик и проверка ролей",
      "Построения отрядов",
    ],
  },
];
