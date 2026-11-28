export const INVITE = "https://discord.gg/sqMyPJzgAD";

export type Person = {
  id: string;
  name: string;
  role: string;
  work: string[];
  github?: string;
  links?: { kind: "youtube" | "twitch" | "discord"; url: string }[];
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
    work: [
      "Палитра значков, перемещение и поворот",
      "Отряды и группы",
      "Деки фракций",
      "Абилки CMD",
      "Новый интерфейс и мобильная вёрстка",
      "Локализация",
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
    github: "https://github.com/xreddead",
    work: [
      "Основа проекта и карты",
      "Сетка, слои и точки RAAS",
      "Стрелки и маршруты со временем в пути",
      "Автосохранение и ссылки на план",
      "Симуляция движения",
      "Экспорт PNG, отмена и повтор",
      "Подсчёт и быстрое перемещение из деки на карту",
      "Панель отрядов и групповые маршруты",
      "Фазы плана",
      "Мобильное управление",
      "Видимость тактик и проверка ролей",
      "Построения отрядов",
    ],
  },
];
