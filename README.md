<a id="top"></a>

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.svg">
  <img alt="Squad Planner [PE]" src=".github/assets/banner-light.svg" width="100%">
</picture>

<p><b>Планировщик тактик для Squad.</b><br>
Делаем его для клана ПЕХ ЭЛИТА [PE]. Ставишь отряды и технику на карту, рисуешь маршруты, смотришь, кто куда и когда доедет, и обсуждаешь план с остальными прямо на сайте.</p>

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
<a href="#team">Авторы</a>

</div>

> [!TIP]
> Входить не обязательно. Без входа план живёт в браузере, его можно скинуть ссылкой или сохранить картинкой. Вход через Discord нужен для библиотеки тактик и совместной работы.

<a id="features"></a>

## Возможности

<table>
<tr>
<td width="33%" valign="top">

### Карта
- Все карты и слои, сетка 300 м
- Зоны захвата точно как в игре
- Точки нумеруются от своего мейна, выпавшие точки RAAS и Invasion отмечаются
- У каждой карты свой коэффициент скорости

</td>
<td width="33%" valign="top">

### Отряды
- Свои и противник: FOB, HAB, Rally, пехота, техника
- Отряды с номером, названием и цветом
- Построения: стрелковая цепь, огневая карусель, бронестрела
- Деки фракций со счётчиком «поставлено / доступно»

</td>
<td width="33%" valign="top">

### Маршруты
- Стрелки, маршруты и стрелки удара
- Время в пути для каждого вида техники
- Остановки на точках, задержка старта, посадка
- Штрафы за резкие повороты и разгон

</td>
</tr>
<tr>
<td valign="top">

### Симуляция
- Движение по времени со стартом, паузой и перемоткой
- Ускорение ×1, ×5, ×10
- До 9 фаз плана на карту

</td>
<td valign="top">

### Огонь и абилки
- Абилки командира в настоящем размере
- Зоны миномётного и ракетного обстрела
- Сектора огня

</td>
<td valign="top">

### Вместе
- Вход через Discord
- Личные, клановые и публичные тактики
- Совместная правка онлайн с курсорами
- История версий и корзина на 30 дней

</td>
</tr>
<tr>
<td valign="top">

### Телефон
- Отдельная вёрстка и жесты
- Панель выделения с отрядом, поворотом и удалением
- Свои подсказки для телефона и компьютера

</td>
<td valign="top">

### Обмен
- Короткие ссылки на план
- Картинка плана в JPG
- Автосохранение в браузере

</td>
<td valign="top">

### Прочее
- Русский и английский
- Отмена и повтор
- Номер сборки под картой

</td>
</tr>
</table>

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="controls"></a>

## Управление

Все клавиши и жесты есть на самом сайте, кнопка <kbd>i</kbd> внизу или <kbd>?</kbd> на клавиатуре. На компьютере там показаны клавиши и мышь, на телефоне жесты.

<table>
<tr>
<td align="center"><img src=".github/assets/controls-pc.png" width="360" alt="Управление на компьютере"><br><sub>Компьютер</sub></td>
<td align="center"><img src=".github/assets/controls-phone.png" width="300" alt="Управление на телефоне"><br><sub>Телефон</sub></td>
</tr>
</table>

| Действие | Компьютер | Телефон |
| --- | --- | --- |
| Отменить и вернуть | <kbd>Ctrl</kbd> + <kbd>Z</kbd>, <kbd>Ctrl</kbd> + <kbd>Y</kbd> | стрелки вверху |
| Отряд из выделенного | <kbd>G</kbd> | панель выделения |
| Выделить всё | <kbd>Ctrl</kbd> + <kbd>A</kbd> | нет |
| Удалить выделенное | <kbd>Del</kbd> | корзина в панели выделения |
| Повернуть значок | <kbd>Shift</kbd> + колесо или <kbd>Shift</kbd> + тянуть | кнопки ↺ ↻ 90° |
| Закончить маршрут | двойной клик, <kbd>Enter</kbd> или ПКМ | «Готово» |
| Убрать последнюю точку | <kbd>Backspace</kbd> | «↶ Точка» |
| Выйти из инструмента | <kbd>Esc</kbd> | ✕ в панели выделения |
| Двигать карту | ЛКМ по пустому месту, зажать СКМ или <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> | одним пальцем |

<details>
<summary><b>Где что находится</b></summary>

| Действие | Компьютер | Телефон |
| --- | --- | --- |
| Значки и отряды | левая панель | меню слева вверху |
| Инструменты | панель снизу | меню слева вверху |
| Фракции, объекты, тактики | правая панель | кнопка справа вверху |
| Слой и точки | кнопка «Слои» у карты | правая панель, вкладка «Слои» |
| Выделить | инструмент «Выделение» или <kbd>Ctrl</kbd> + рамка, добавить <kbd>Ctrl</kbd> + клик | инструмент «Выделение», тап добавляет или убирает |
| Группа противника | выделить значки противника и нажать <kbd>G</kbd> | выделить, панель выделения |
| Стрелка | клик в начале, клик в конце | тап в начале, тап в конце |
| Абилка командира | выбрать в левой панели, клик в центр или начало, клик для размера или конца, ПКМ отменяет | выбрать в меню, тап, тап |
| Удалить объект, линию или зону | ПКМ или ластик | долгое нажатие или ластик |
| Переместить линию | тянуть линию | нет |
| Повернуть линию | <kbd>Shift</kbd> + тянуть линию | выделить, кнопки ↺ ↻ |
| Время в пути, техника, разворот | клик по линии | тап по линии |
| Остановка на точке маршрута | клик по точке выделенного маршрута | тап по точке |
| Симуляция | ▶, ползунок, ×1 ×5 ×10, «Посадка» | то же внизу |
| Фазы | «+» добавляет фазу, клик по текущей переименовывает, × удаляет | то же |
| Очистить карту | корзина вверху справа | меню, «Ещё» |
| Поделиться ссылкой | «Поделиться» вверху справа | кнопка со звеньями цепи |
| Картинка плана | кнопка с картинкой вверху справа | меню, «Ещё» |
| Подсказки | галочка в окне <kbd>i</kbd> или × на подсказке | меню, «Ещё» |
| Язык | RU / EN вверху справа | меню, «Ещё» |
| Кисть | выбрать кисть, толщину и цвет, зажать ЛКМ | выбрать, рисовать от руки |

</details>

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="tactics"></a>

## Тактики и онлайн

Тактики хранятся на сервере. Новая тактика видна только тебе и тем, кого ты позвал в редакторы. В меню тактики, в пункте «Кто видит», можно выбрать «Только я», «Клан» или «Все». Клановые видит весь клан, публичные видят все, и их можно смотреть онлайн. Любую чужую тактику можно сохранить себе копией.

Во вкладке «Тактики» четыре плитки: «Мои», «Клан», «Публичные» и «Корзина». Удалённое лежит в корзине 30 дней.

> [!NOTE]
> Без входа работает всё, кроме библиотеки тактик. Войти может любой, кто есть на Discord-сервере клана. Вкладка «Клан» открывается тем, у кого клановая роль.

<details>
<summary><b>Редакторы и приглашения</b></summary>

Редакторов зовут через меню тактики, пункт «Кто может редактировать».
- В «Пригласить» есть все, кто хоть раз заходил на сайт. Зелёная точка значит, что человек сейчас онлайн и приглашение придёт ему сразу. Остальные увидят его при следующем входе.
- Редактором человек становится, когда нажмёт «Принять». До этого у автора он висит как «ждёт ответа», и приглашение можно отозвать.
- Если человека нет в списке, есть «Скопировать ссылку-приглашение». Ссылка живёт сутки, её кидают в Discord.

</details>

<details>
<summary><b>Совместная работа и ссылки</b></summary>

«Редактировать вместе онлайн» превращает тактику в общую комнату. Правки и курсоры остальных видно сразу, всё сохраняется само. <kbd>Ctrl</kbd> + <kbd>Z</kbd> отменяет только твои действия. Если просто кликнуть по тактике, она загрузится к тебе без онлайна.

«Поделиться» даёт короткую ссылку, сам план при этом лежит на сервере. Если сервер не отвечает, ссылка получится длинной и весь план будет прямо в ней. Старые длинные ссылки тоже открываются.

</details>

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="architecture"></a>

## Как устроено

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
  PR[Pull request] --> CI{CI<br/>линтер, типы,<br/>сборка, тесты}
  CI -->|красный| FIX[Чиним в том же PR]
  FIX --> CI
  CI -->|зелёный| M[Слияние в main]
  M --> CI2{CI на main}
  CI2 -->|зелёный| DEP[Автодеплой]
  DEP --> SITE([Сайт обновлён])
```

Фронт на React и TypeScript, собирается Vite, карта на Leaflet. Сервер на Fastify с SQLite, которая встроена в Node. Вход через Discord, онлайн на Yjs и Hocuspocus. Сервер проверяем встроенным в Node test runner, интерфейс через Playwright.

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="start"></a>

## Как запустить

Нужен [Node.js](https://nodejs.org) 22.18 или новее, LTS 24 подойдёт. Сервер запускает TypeScript как есть, собирать его не надо.

```bash
git clone https://github.com/Infantry-Elite-Developers/squad-planner.git
cd squad-planner
npm install
```

> [!IMPORTANT]
> Карт, значков, шрифтов, флагов и тайлов в git нет. Их надо скачать из [Releases](https://github.com/Infantry-Elite-Developers/squad-planner/releases) и распаковать:
> - `maps.zip` в `public/maps/`
> - `markers.zip` в `public/markers/`
> - `fonts.zip` в `public/fonts/`
> - `factions.zip` в `public/factions/`
> - `tiles.zip` в `public/tiles/`
Если нужен только интерфейс, без входа и библиотеки:

```bash
npm run dev
```

Если целиком, с сервером, то в двух терминалах:

```bash
npm run server
npm run dev
```

Дальше открыть адрес, который напишет терминал, обычно это http://localhost:5173. Запросы к `/api` и онлайн Vite сам перекидывает на сервер. Серверу нужен `.env`, про него ниже. База создаётся сама в `server/sqp.db` и в git не попадает.

<details>
<summary><b>Вход через Discord и <code>.env</code></b></summary>

Discord-приложение одно на всех, создаётся один раз.

1. Открыть https://discord.com/developers/applications и нажать **New Application**.
2. В **OAuth2** скопировать **Client ID**, нажать **Reset Secret** и сразу скопировать секрет, второй раз Discord его не покажет.
3. В **Redirects** добавить адрес и нажать **Save Changes**:
   - `http://localhost:5173/api/auth/callback`
4. Чтобы второй разработчик тоже видел ключи, создайте в **Teams** команду, добавьте его и перенесите туда приложение. Тогда секрет не придётся пересылать в чат.

ID сервера и ролей видно в Discord после того, как включишь режим разработчика (Настройки, Расширенные, **Режим разработчика**). ID сервера копируется правым кликом по его иконке, ID роли в настройках сервера в разделе «Роли».

`.env` лежит в корне проекта и в git не попадает. Шаблон есть в `.env.example`.

| Ключ | Что это |
| --- | --- |
| `DISCORD_ID` | Client ID приложения |
| `DISCORD_SECRET` | Client Secret. Никому не показывать, а если утёк, сделать Reset Secret |
| `DISCORD_GUILD` | ID сервера клана. Войти могут только его участники |
| `DISCORD_ROLE` | ID клановых ролей через запятую. Они открывают вкладку «Клан» и клановые тактики |
| `DISCORD_ADMIN` | ID роли админов. Админы могут править и удалять любые тактики |
| `DISCORD_ADMINS` | ID пользователей через запятую, только числа. Ник можно сменить, и его займёт кто-то другой |
| `DISCORD_BOT` | Токен бота для ников и аватарок в «Авторах». Без него берутся данные последнего входа |
| `SQP_DB` | Путь к базе, по умолчанию `server/sqp.db` |
| `PORT` | Порт сервера, по умолчанию `8787` |

> `.env` с секретами в git не коммитим. Сервер читает его только при запуске, так что после смены ключей перезапусти `npm run server`. Права админа выдаются при входе, поэтому после смены списка админов человеку нужно выйти и зайти снова.

</details>

<details>
<summary><b>Если что-то не работает</b></summary>

| Что видно | В чём дело |
| --- | --- |
| На странице Discord `Invalid OAuth2 redirect_uri` | Адрес не добавлен в Redirects или забыли нажать Save Changes |
| На сайте «Нет доступа» | Человека нет на сервере `DISCORD_GUILD` |
| Вход отвечает 503 | Сервер не видит `DISCORD_ID`, `DISCORD_SECRET` или `DISCORD_GUILD` |
| Сайт открылся без входа | Сервер не запущен или упал, загляни в логи |

</details>

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="dev"></a>

## Разработка

| Команда | Что делает |
| --- | --- |
| `npm run dev` | интерфейс с горячей перезагрузкой |
| `npm run server` | сервер, сам перезапускается при правках |
| `npm test` | тесты сервера, Discord в них подменён, ключи не нужны |
| `npm run e2e` | тесты в браузере на отдельном сервере со своей базой |
| `npm run lint` | линтер |
| `npm run format` | автоформатирование кода через Prettier |
| `npm run format:check` | проверка форматирования без правок |
| `npm run build` | проверка типов и сборка |
| `npm run units` | обновить деки фракций после патча игры |
| `npm run zones` | обновить зоны захвата после патча игры |
| `npm run factions` | обновить фракции на слоях, после `npm run zones` |
| `npm run layers` | добавить карте новые слои из игры |
| `node tools/build-tiles.mjs` | нарезка тайлов (аналог ручного скачивания), для одной карты `node tools/build-tiles.mjs oskil_river` |

Перед коммитом можно включить локальный хук `git config core.hooksPath .githooks` (проверяет форматирование и линтер), а на каждый PR и пуш в `main` GitHub Actions прогоняет линтер, типы, сборку, тесты сервера и тесты в браузере. Красный PR не сливаем. Коммиты пишем по [Conventional Commits](https://www.conventionalcommits.org), это `feat:`, `fix:`, `refactor:`, `docs:`, `chore:` и `build:`.

Как прислать правку, написано в [CONTRIBUTING.md](CONTRIBUTING.md). Если нашёл уязвимость, не пиши её в issue, загляни в [SECURITY.md](SECURITY.md).

<details>
<summary><b>Деки фракций</b></summary>

Лежат в `src/data/units.json`. Техника, задержки, особенности подразделений и постройки FOB как в игре. Постройки FOB `npm run units` не скачивает, а берёт из текущего файла, так что после патча их правят руками. У дек обороны списки построек наши, сверить их не с чем. Набор подразделений зависит от слоя. На средних и маленьких картах (список в `src/data/sizes.json`) деки урезанные, а морской десант есть только на нескольких слоях Invasion. После патча игры деки обновляются командой `npm run units`. Скрипт делает один запрос в 1,5 секунды и кэширует ответы в `node_modules/.cache/zones/`, так что если надо скачать всё заново, удали кэш. Новые названия переводятся в `src/data/ru.json`, украинские в `src/data/uk.json`.

Какие фракции и подразделения можно взять на слое, лежит в `src/data/layer_factions.json`. Собирается командой `npm run factions` из того же кэша, поэтому сначала `npm run zones`. Если какого-то слоя в кэше нет, скрипт остановится и назовёт его.

У каждой машины в деке есть тикеты, время респавна и число мест вместе с водителем. С танками отдельная история. В исходных данных у части танков лишние места (у T-62 Ирана 4, у T-62 ополчения и повстанцев 8, у M1A2, Leopard и Challenger 4), а в игре у танка их 3: водитель, наводчик и командир. Поэтому в `tools/units.ts` танкам всегда ставится 3 (`TANK_SEATS`).

</details>

<details>
<summary><b>Зоны захвата</b></summary>

Лежат в `src/data/zones/`, по файлу на карту. После патча игры обновляются командой `npm run zones`, а для отдельных карт так: `npm run zones -- gorodok narva`. Скрипт делает один запрос в 1,5 секунды и кэширует ответы в `node_modules/.cache/zones/`, так что если надо скачать заново, удали кэш. Точки без данных рисуются кругом.

</details>

<details>
<summary><b>Новая карта или слой</b></summary>

Слои, точки и линии лежат в `src/data/layers.json`. Новые слои добавляются так: `npm run layers -- oskil_river OskilRiver_AAS_v1 OskilRiver_RAAS_v1`. Скрипт скачивает слои в тот же кэш, берёт точки, которые на карте уже есть, а новые дописывает. После него `npm run zones -- oskil_river`, `npm run factions` и `npm run units`.

Для новой карты ещё нужны строка в `src/map/maps.ts`, картинка `public/maps/<карта>.webp` и тайлы `node tools/build-tiles.mjs <карта>`. Картинку и тайлы потом кладём в `maps.zip` и `tiles.zip` в Releases.

</details>

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="roadmap"></a>

## Планы

- [x] Карты, слои, точные зоны захвата
- [x] Отряды, построения, деки фракций
- [x] Маршруты со временем в пути, остановками и скоростью карты
- [x] Симуляция движения и фазы плана
- [x] Зоны огня, стрелки удара, абилки командира
- [x] Библиотека тактик, история версий, корзина
- [x] Совместная работа онлайн
- [x] Управление с телефона и отдельные подсказки для него
- [x] Инструменты на нижней панели телефона
- [x] Своё долгое нажатие с откликом
- [x] Настройки зоны огня и абилок под рукой на телефоне
- [x] Горизонтальная ориентация телефона
- [ ] Возможность добавлять пресеты для составления к ним тактик

<p align="right"><a href="#top">↑ наверх</a></p>

<a id="team"></a>

## Авторы

Кто что делал, можно посмотреть на самом сайте, если кликнуть по логотипу вверху слева.

<img src=".github/assets/credits.jpg" alt="Экран «Авторы»" width="100%">

### Авторы данных

Карты и значки © Offworld Industries, данные слоёв с squadmaps.com, зоны захвата точек и зоны мейнов из [SquadCalc](https://squadcalc.app) (sh4rkman) и [SquadPipeline](https://github.com/yobaNGE/squad-map-data-CUE4Parse) (yobaNGE).

<div align="center">
<br>
<sub>Сделано для <b>[PE] ПЕХ ЭЛИТА</b> · <a href="#top">↑ наверх</a></sub>
</div>
