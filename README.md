# Squad Planner

Планировщик тактик для Squad от клана **ПЕХ ЭЛИТА [PE]**.

В РАЗРАБОТКЕ....

## Возможности

- [x] Карта с зумом и перемещением
- [x] Сетка 300 м
- [x] Выбор карты
- [ ] Слои и точки захвата
- [x] Маркеры: FOB, HAB, Rally...
- [ ] Стрелки и маршруты
- [ ] Сохранение
...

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

## Иконки

Значки карты из Squad SDK, © [Offworld Industries](https://www.offworldindustries.com).
Взяты из [SquadCalc](https://github.com/sh4rkman/SquadCalc).

## .....
