<a id="top"></a>

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.svg">
  <img alt="Squad Planner [PE]" src=".github/assets/banner-light.svg" width="100%">
</picture>

<p><b>Тактический планировщик для Squad от клана ПЕХ ЭЛИТА [PE].</b><br>
Расставь отряды на карте, нарисуй маршруты и удары, прогони движение по времени и разбери план с кланом онлайн.</p>

<p>
  <a href="https://elite.myftp.org"><img alt="Открыть сайт" src="https://img.shields.io/badge/-%D0%9E%D1%82%D0%BA%D1%80%D1%8B%D1%82%D1%8C%20%D1%81%D0%B0%D0%B9%D1%82-d4a73a?style=for-the-badge&logo=googlemaps&logoColor=white"></a>
  <a href="https://discord.gg/sqMyPJzgAD"><img alt="Discord" src="https://img.shields.io/discord/1470006100035371144?style=for-the-badge&logo=discord&logoColor=white&label=Discord&color=5865F2"></a>
</p>

<p>
  <a href="https://github.com/Infantry-Elite-Developers/squad-planner/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Infantry-Elite-Developers/squad-planner/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/Infantry-Elite-Developers/squad-planner/actions/workflows/deploy.yml"><img alt="Deploy" src="https://github.com/Infantry-Elite-Developers/squad-planner/actions/workflows/deploy.yml/badge.svg"></a>
  <a href="https://elite.myftp.org"><img alt="Сайт" src="https://img.shields.io/website?url=https%3A%2F%2Felite.myftp.org&style=flat-square&label=%D1%81%D0%B0%D0%B9%D1%82&up_message=%D1%80%D0%B0%D0%B1%D0%BE%D1%82%D0%B0%D0%B5%D1%82&down_message=%D0%BB%D0%B5%D0%B6%D0%B8%D1%82"></a>
  <img alt="Последний коммит" src="https://img.shields.io/github/last-commit/Infantry-Elite-Developers/squad-planner?style=flat-square&label=%D0%BA%D0%BE%D0%BC%D0%BC%D0%B8%D1%82">
  <img alt="Язык" src="https://img.shields.io/badge/%D1%8F%D0%B7%D1%8B%D0%BA-RU%20%7C%20EN-d4a73a?style=flat-square">
</p>

<p>
  <img alt="Стек" src="https://skillicons.dev/icons?i=react,ts,vite,nodejs,sqlite,githubactions">
</p>

<p>
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-%E2%89%A5%2022.18-339933?style=flat-square&logo=nodedotjs&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black">
  <img alt="Leaflet" src="https://img.shields.io/badge/Leaflet-1.9-199900?style=flat-square&logo=leaflet&logoColor=white">
  <img alt="Fastify" src="https://img.shields.io/badge/Fastify-5-000000?style=flat-square&logo=fastify&logoColor=white">
  <img alt="Yjs" src="https://img.shields.io/badge/Yjs-Hocuspocus-6E40C9?style=flat-square">
  <img alt="Playwright" src="https://img.shields.io/badge/Playwright-e2e-2EAD33?style=flat-square">
</p>

<a href="#features">Возможности</a> ·
<a href="#controls">Управление</a> ·
<a href="#tactics">Тактики и онлайн</a> ·
<a href="#architecture">Как устроено</a> ·
<a href="#start">Как запустить</a> ·
<a href="#dev">Разработка</a> ·
<a href="#roadmap">Планы</a> ·
<a href="#team">Команда</a>

</div>

> [!TIP]
> Сайт работает без входа: план хранится в браузере, им можно поделиться ссылкой или сохранить картинкой. Вход через Discord нужен для библиотеки тактик и совместной работы онлайн.

<a id="features"></a>

## ✨ Возможности

<table>
<tr>
<td width="33%" valign="top">

### 🗺️ Карта
- Все карты и слои, сетка 300 м
- Точные зоны захвата, как в игре
- Нумерация точек от своего мейна, выпавшие точки RAAS и Invasion
- Коэффициент скорости для каждой карты

</td>
<td width="33%" valign="top">

### 🪖 Отряды
- Свои и противник: FOB, HAB, Rally, пехота, техника
- Отряды с номером, названием и цветом
- Построения: стрелковая цепь, огневая карусель, бронестрела
- Колоды фракций со счётчиком «поставлено / доступно»

</td>
<td width="33%" valign="top">

### 🧭 Маршруты
- Стрелки, маршруты и стрелки удара
- Время в пути для каждого вида техники
- Остановки на точках, задержка старта, посадка
- Штрафы за резкие повороты и разгон

</td>
</tr>
<tr>
<td valign="top">

### ▶️ Симуляция
- Движение по времени: старт, пауза, перемотка
- Ускорение ×1, ×5, ×10
- Фазы плана: до 9 на карту

</td>
<td valign="top">

### 💥 Огонь и абилки
- Абилки командира в реальном размере
- Зоны миномётного и ракетного обстрела
- Сектора огня

</td>
<td valign="top">

### 🤝 Вместе
- Вход через Discord
- Тактики: личные, клановые, публичные
- Совместная правка онлайн с курсорами
- История версий и корзина на 30 дней

</td>
</tr>
<tr>
<td valign="top">

### 📱 Телефон
- Своя вёрстка и жесты
- Панель выделения: отряд, поворот, удаление
- Подсказки для телефона и компьютера раздельно

</td>
<td valign="top">

### 🔗 Обмен
- Короткие ссылки на план
- Экспорт в PNG
- Автосохранение в браузере

</td>
<td valign="top">

### 🌐 Прочее
- Русский и английский
- Отмена и повтор
- Номер сборки под картой

</td>
</tr>
</table>

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="controls"></a>

## 🎮 Управление

Полный список всегда под рукой на сайте: кнопка <kbd>i</kbd> внизу или клавиша <kbd>?</kbd>. На компьютере там клавиши и мышь, на телефоне только жесты.

<table>
<tr>
<td align="center"><img src=".github/assets/controls-pc.png" width="360" alt="Управление на компьютере"><br><sub>Компьютер</sub></td>
<td align="center"><img src=".github/assets/controls-phone.png" width="300" alt="Управление на телефоне"><br><sub>Телефон</sub></td>
</tr>
</table>

| Действие | Компьютер | Телефон |
| --- | --- | --- |
| Отменить, вернуть | <kbd>Ctrl</kbd> + <kbd>Z</kbd>, <kbd>Ctrl</kbd> + <kbd>Y</kbd> | стрелки вверху |
| Отряд из выделенного | <kbd>G</kbd> | панель выделения |
| Выделить всё | <kbd>Ctrl</kbd> + <kbd>A</kbd> | — |
| Удалить выделенное | <kbd>Del</kbd> | корзина в панели выделения |
| Повернуть значок | <kbd>Shift</kbd> + колесо или <kbd>Shift</kbd> + тянуть | кнопки ↺ ↻ 90° |
| Закончить маршрут | двойной клик, <kbd>Enter</kbd> или ПКМ | «Готово» |
| Убрать последнюю точку | <kbd>Backspace</kbd> | «↶ Точка» |
| Выйти из инструмента | <kbd>Esc</kbd> | ✕ в панели выделения |

<details>
<summary><b>Где что находится: полная таблица</b></summary>

| Действие | Компьютер | Телефон |
| --- | --- | --- |
| Значки и отряды | левая панель | меню слева вверху |
| Инструменты | панель снизу | меню слева вверху |
| Фракции, объекты, тактики | правая панель | кнопка справа вверху |
| Слой и точки | кнопка «Слои» у карты | правая панель, вкладка «Слои» |
| Выделить | инструмент «Выделение» или <kbd>Ctrl</kbd> + рамка, <kbd>Ctrl</kbd> + клик: добавить | инструмент «Выделение»: тап добавляет или убирает |
| Группа противника | выделить значки противника, <kbd>G</kbd> | выделить, панель выделения |
| Стрелка | клик: начало, клик: конец | тап: начало, тап: конец |
| Абилка командира | выбрать в левой панели, клик: центр или начало, клик: размер или конец, ПКМ: отмена | выбрать в меню, тап, тап |
| Удалить объект, линию или зону | ПКМ или ластик | долгое нажатие или ластик |
| Переместить линию | тянуть линию | — |
| Повернуть линию | <kbd>Shift</kbd> + тянуть линию | выделить, кнопки ↺ ↻ |
| Время в пути, техника, развернуть | клик по линии | тап по линии |
| Остановка на точке маршрута | клик по точке выделенного маршрута | тап по точке |
| Симуляция | ▶, ползунок, ×1 ×5 ×10, «Посадка» | то же внизу |
| Фазы | «+»: новая фаза, клик по текущей: переименовать, ×: удалить | то же |
| Очистить карту | корзина вверху справа | меню, «Ещё» |
| Поделиться ссылкой | «Поделиться» вверху справа | кнопка со звеньями цепи |
| Картинка плана | кнопка с картинкой вверху справа | меню, «Ещё» |
| Подсказки | галочка в окне <kbd>i</kbd> или × на подсказке | меню, «Ещё» |
| Язык | RU / EN вверху справа | меню, «Ещё» |

</details>

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="tactics"></a>

## 🤝 Тактики и онлайн

Тактики живут на сервере. Новая тактика личная: её видят только автор и редакторы. В меню тактики, «Кто видит», автор выбирает **Только я**, **Клан** или **Все**. Клановые видит весь клан, публичные видят все и могут смотреть их онлайн. Себе любую из них можно добавить копией.

Вкладка «Тактики» открывается плитками: **Мои**, **Клан**, **Публичные** и **Корзина**, где удалённые тактики хранятся 30 дней.

> [!NOTE]
> Без входа сайт работает полностью, кроме библиотеки тактик. Войти может любой участник Discord-сервера клана, клановая роль открывает вкладку «Клан».

<details>
<summary><b>Редакторы и приглашения</b></summary>

Редакторов автор зовёт в меню тактики, «Кто может редактировать»:
- «Пригласить» показывает всех, кто хоть раз входил на сайт. Зелёная точка значит, что человек сейчас на сайте: приглашение всплывёт у него сразу. Остальные увидят его при следующем входе.
- Редактором человек становится, только когда нажмёт «Принять». Пока он не ответил, у автора в списке «ждёт ответа», приглашение можно отменить.
- «Скопировать ссылку-приглашение» даёт ссылку на 24 часа для тех, кого нет в списке. Её кидают в Discord: человек открывает, входит и принимает.

</details>

<details>
<summary><b>Совместная работа и ссылки</b></summary>

«Редактировать вместе онлайн» открывает тактику как общую комнату. Все, кто в ней, видят правки друг друга сразу и курсоры с никами, всё сохраняется само. <kbd>Ctrl</kbd> + <kbd>Z</kbd> отменяет только свои действия. Обычный клик по тактике просто загружает её себе, без онлайна.

«Поделиться» делает короткую ссылку, план хранится на сервере. Если сервер недоступен, ссылка будет длинной, со всем планом внутри. Старые длинные ссылки открываются как раньше.

</details>

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="architecture"></a>

## 🧩 Как устроено

```mermaid
flowchart LR
  subgraph B[Браузер]
    UI[React + Leaflet<br/>карта, отряды, маршруты]
    LS[(Автосохранение<br/>в браузере)]
  end
  subgraph S[Сервер]
    API[Fastify API<br/>тактики, ссылки, приглашения]
    RT[Онлайн-комнаты<br/>Yjs + Hocuspocus]
    DB[(SQLite)]
  end
  D[Discord<br/>вход и роли]
  UI <--> LS
  UI -->|HTTPS| API
  UI <-->|WebSocket| RT
  API --> DB
  RT --> DB
  API -->|OAuth| D
```

```mermaid
flowchart LR
  PR[Pull request] --> CI{CI: линтер, типы,<br/>сборка, тесты}
  CI -->|красный| FIX[Чиним в том же PR]
  FIX --> CI
  CI -->|зелёный| M[Слияние в main]
  M --> CI2{CI на main}
  CI2 -->|зелёный| DEP[Автодеплой]
  DEP --> SITE([Сайт обновлён])
```

**Стек.** React + TypeScript, сборка Vite, карта на Leaflet. Сервер: Fastify, SQLite (встроенный в Node), вход через Discord, онлайн на Yjs и Hocuspocus. Тесты: Node test runner для сервера и Playwright в браузере.

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="start"></a>

## 🚀 Как запустить

Нужен [Node.js](https://nodejs.org) 22.18 или новее (LTS 24 подходит). Сервер запускает TypeScript напрямую, без сборки.

```bash
git clone https://github.com/Infantry-Elite-Developers/squad-planner.git
cd squad-planner
npm install
```

> [!IMPORTANT]
> Карты, значки и шрифты не хранятся в git. Скачать из [Releases](https://github.com/Infantry-Elite-Developers/squad-planner/releases) и распаковать:
> - `maps.zip` в `public/maps/`
> - `markers.zip` в `public/markers/`
> - `fonts.zip` в `public/fonts/`

Только интерфейс, без входа и библиотеки:

```bash
npm run dev
```

Целиком, с сервером, два терминала:

```bash
npm run server
npm run dev
```

Открыть адрес из терминала (http://localhost:5173). Vite сам передаёт `/api` и онлайн на сервер. Для сервера нужен `.env`, см. ниже. База создаётся в `server/sqp.db`, в git не попадает.

<details>
<summary><b>Вход через Discord и <code>.env</code></b></summary>

Приложение в Discord одно на всех, делается один раз.

1. https://discord.com/developers/applications, **New Application**.
2. **OAuth2**: скопировать **Client ID**, нажать **Reset Secret** и скопировать секрет. Discord показывает его один раз.
3. **Redirects**: добавить адрес и нажать **Save Changes**:
   - `http://localhost:5173/api/auth/callback`
4. Чтобы второй разработчик тоже видел ключи: **Teams**, создать команду, добавить его и перенести туда приложение. Тогда секрет не надо пересылать в чат.

ID сервера клана: в Discord включить Настройки, Расширенные, **Режим разработчика**, потом ПКМ по иконке сервера, **Копировать ID сервера**. ID роли так же: Настройки сервера, Роли, ПКМ по роли.

`.env` в корне проекта, в git не попадает. Шаблон лежит в `.env.example`.

| Ключ | Что это |
| --- | --- |
| `DISCORD_ID` | Client ID приложения |
| `DISCORD_SECRET` | Client Secret. Никому не показывать. Утёк: Reset Secret |
| `DISCORD_GUILD` | ID сервера клана, войти могут только его участники |
| `DISCORD_ROLE` | ID клановых ролей через запятую: открывают вкладку «Клан» и клановые тактики |
| `DISCORD_ADMIN` | ID роли админов: правят и удаляют любые тактики |
| `DISCORD_ADMINS` | ID пользователей Discord через запятую. Только числовые ID: имя пользователя можно сменить, и его займёт кто-то другой |
| `DISCORD_BOT` | Токен бота: ники и аватарки на экране «Авторы». Без него берутся данные последнего входа |
| `SQP_DB` | Путь к базе, по умолчанию `server/sqp.db` |
| `PORT` | Порт сервера, по умолчанию `8787` |

> ⚠️ **`.env` с секретами никогда не коммитить.** Сервер читает его только при старте: поменял ключи, перезапусти `npm run server`. Админские права выдаются при входе: поменял список, человеку надо выйти и войти заново.

</details>

<details>
<summary><b>Если что-то не так</b></summary>

| Что видно | В чём дело |
| --- | --- |
| На странице Discord `Invalid OAuth2 redirect_uri` | Адрес не добавлен в Redirects или не нажат Save Changes |
| На сайте «Нет доступа» | Человек не на сервере `DISCORD_GUILD` |
| Вход отвечает 503 | Сервер не видит `DISCORD_ID`, `DISCORD_SECRET` или `DISCORD_GUILD` |
| Сайт открылся без входа | Сервер не запущен или упал, смотреть логи |

</details>

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="dev"></a>

## 🛠️ Разработка

| Команда | Что делает |
| --- | --- |
| `npm run dev` | интерфейс с горячей перезагрузкой |
| `npm run server` | сервер, перезапускается при правках |
| `npm test` | тесты сервера, Discord в них подменён, ключи не нужны |
| `npm run e2e` | тесты в браузере на отдельном сервере и своей базе |
| `npm run lint` | линтер |
| `npm run build` | проверка типов и сборка |
| `npm run units` | обновить колоды фракций после патча игры |
| `npm run zones` | обновить зоны захвата после патча игры |

На каждый PR и пуш в `main` GitHub Actions гоняет линтер, проверку типов, сборку, тесты сервера и тесты в браузере. Красный PR не сливается. Коммиты по [Conventional Commits](https://www.conventionalcommits.org): `feat:`, `fix:`, `refactor:`, `docs:`, `chore:`, `build:`.

Как предложить правку, в [CONTRIBUTING.md](CONTRIBUTING.md). Нашёл уязвимость: [SECURITY.md](SECURITY.md), не через открытый issue.

<details>
<summary><b>Колоды фракций</b></summary>

Лежат в `src/data/units.json`. Техника, задержки и особенности подразделений взяты с [SquadCalc](https://squadcalc.app) (sh4rkman), постройки FOB остаются свои. Как в игре, набор подразделений зависит от слоя: на средних и маленьких картах (список в `src/data/sizes.json`) свои урезанные колоды, а морской десант бывает только на нескольких слоях Invasion. После патча игры обновить: `npm run units`. Скрипт качает слои с SquadCalc по одному запросу в 1,5 секунды и кэширует ответы в `node_modules/.cache/zones/`. Чтобы скачать заново, кэш удалить. Новые названия перевести в `src/data/ru.json`.

У каждой машины в колоде тикеты, время респавна и число мест из SquadCalc. Места считаются как у них: пассажирские плюс водительское. Исключение танки: в данных SquadCalc у части танков лишние места (у T-62 Ирана 4, у T-62 ополчения и повстанцев 8, у M1A2, Leopard и Challenger 4), а в игре у танка 3 места: водитель, наводчик, командир. Поэтому в `tools/units.ts` танкам всегда ставится 3 (`TANK_SEATS`).

</details>

<details>
<summary><b>Зоны захвата</b></summary>

Лежат в `src/data/zones/`, по файлу на карту. После патча игры обновить: `npm run zones` (или `npm run zones -- gorodok narva` для отдельных карт). Скрипт берёт слои с SquadCalc по одному запросу в 1,5 секунды и кэширует ответы в `node_modules/.cache/zones/`. Чтобы скачать заново, кэш удалить. Точки без данных рисуются кругом.

</details>

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="roadmap"></a>

## 🗺️ Планы

- [x] Карты, слои, точные зоны захвата
- [x] Отряды, построения, колоды фракций
- [x] Маршруты со временем в пути, остановками и скоростью карты
- [x] Симуляция движения и фазы плана
- [x] Зоны огня, стрелки удара, абилки командира
- [x] Библиотека тактик, история версий, корзина
- [x] Совместная работа онлайн
- [x] Управление с телефона и раздельные подсказки
- [ ] Инструменты на нижней панели телефона
- [ ] Настройки зоны огня и абилок под рукой на телефоне
- [ ] Своё долгое нажатие с откликом
- [ ] Горизонтальная ориентация телефона

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="team"></a>

## 👥 Команда

<table>
<tr>
<td align="center" width="33%">
<a href="https://github.com/mrklv01"><img src="https://github.com/mrklv01.png?size=192" width="96" alt="mrklv_vn"></a><br>
<b>mrklv_vn</b><br>
<sub>Разработка: интерфейс и телефон, отряды и колоды, сервер и тактики, онлайн, безопасность</sub>
</td>
<td align="center" width="34%">
🎖️<br>
<b>Skatmay</b><br>
<sub>Главнокомандующий ПЕХ ЭЛИТОЙ</sub><br><br>
<a href="https://www.youtube.com/@skatmaySQUAD"><img alt="YouTube" src="https://img.shields.io/badge/YouTube-FF0000?style=flat-square&logo=youtube&logoColor=white"></a>
<a href="https://www.twitch.tv/skatmaysquad"><img alt="Twitch" src="https://img.shields.io/badge/Twitch-9146FF?style=flat-square&logo=twitch&logoColor=white"></a>
<a href="https://discord.gg/sqMyPJzgAD"><img alt="Discord" src="https://img.shields.io/badge/Discord-5865F2?style=flat-square&logo=discord&logoColor=white"></a>
</td>
<td align="center" width="33%">
<a href="https://github.com/xreddead"><img src="https://github.com/xreddead.png?size=192" width="96" alt="xreddead"></a><br>
<b>xreddead</b><br>
<sub>Разработка: основа и карты, маршруты и симуляция, фазы, построения, автодеплой</sub>
</td>
</tr>
</table>

<details>
<summary><b>Экран «Авторы» на сайте</b></summary>
<br>
<img src=".github/assets/credits.jpg" alt="Экран «Авторы»" width="100%">
</details>

### Авторы данных

Карты и значки © Offworld Industries, данные слоёв — squadmaps.com, зоны захвата точек — [SquadCalc](https://squadcalc.app) (sh4rkman) и [SquadPipeline](https://github.com/yobaNGE/squad-map-data-CUE4Parse) (yobaNGE).

<div align="center">
<br>
<sub>Сделано для <b>[PE] ПЕХ ЭЛИТА</b> · <a href="#top">↑ наверх</a></sub>
</div>
