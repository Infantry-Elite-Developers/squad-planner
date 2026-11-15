# Squad Planner

Планировщик тактик для Squad от клана **ПЕХ ЭЛИТА [PE]**.

Сайт: https://elite.myftp.org

## Возможности

- [x] Карта с зумом и перемещением
- [x] Сетка 300 м
- [x] Выбор карты
- [x] Слои и точки захвата
- [x] Маркеры: FOB, HAB, Rally...
- [x] Стрелки и маршруты
- [x] Сохранение
- [x] Время в пути по стрелкам и маршрутам
- [x] Нумерация точек от своего мейна, выбор выпавших точек
- [x] Поделиться планом ссылкой
- [x] Работает с телефона
- [ ] Вход через Discord
- [ ] Настройка скоростей
- [ ] Поворот значков с телефона

## Управление

| Действие | Компьютер | Телефон |
| --- | --- | --- |
| Инструменты и значки | левая панель | кнопка ☰ |
| Слой, точки, техника | правая панель | кнопка ⚙ |
| Стрелка | клик: начало, клик: конец | тап: начало, тап: конец |
| Маршрут | клики, потом двойной клик, Enter или ПКМ | тапы, потом «Готово» |
| Убрать последнюю точку | Backspace | «↶ Точка» |
| Время в пути по линии | навести на линию | тап по линии |
| Удалить объект или линию | ПКМ или ластик | долгое нажатие или ластик |
| Повернуть значок | Shift + колесо или Shift + тянуть | пока нет |

## Стек

React + TypeScript / JS, сборка Vite, Leaflet maps.

## Как запустить

Нужен [Node.js](https://nodejs.org) LTS.

```bash
git clone https://github.com/Infantry-Elite-Developers/squad-planner.git
cd squad-planner
npm install
```

Карты не хранятся в git. Скачать `maps.zip` из
[Releases](https://github.com/Infantry-Elite-Developers/squad-planner/releases)
и распаковать в `public/maps/`.

Значки так же: `markers.zip` из Releases распаковать в `public/markers/`.

Запуск:

```bash
npm run dev
```

Открыть адрес из терминала (http://localhost:5173).

## Коммиты

[Conventional Commits](https://www.conventionalcommits.org):
`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`, `build:`.

## Авторы данных

Карты и значки © Offworld Industries, данные слоёв — squadmaps.com
