# Настройка

Как поднять сайт с сервером, входом через Discord, библиотекой тактик и онлайн-редактированием. Локально и на VPS.

## Что нужно

- Node.js 22.18 или новее (LTS 24 подходит). Сервер запускает TypeScript напрямую, без сборки, старые версии так не умеют.
- Карты, значки и шрифты из [Releases](https://github.com/Infantry-Elite-Developers/squad-planner/releases): `maps.zip` в `public/maps/`, `markers.zip` в `public/markers/`, `fonts.zip` в `public/fonts/`.

## Discord-приложение

Одно на всех, делается один раз.

1. https://discord.com/developers/applications, **New Application**.
2. **OAuth2**: скопировать **Client ID**, нажать **Reset Secret** и скопировать секрет (показывается один раз).
3. **Redirects**, оба адреса, потом **Save Changes**:
   - `http://localhost:5173/api/auth/callback`
   - `https://elite.myftp.org/api/auth/callback`
4. Чтобы второй разработчик тоже видел ключи: **Teams**, создать команду, добавить его и перенести туда приложение. Тогда секрет не нужно пересылать в чат.

ID сервера клана: в Discord включить Настройки, Расширенные, **Режим разработчика**, потом ПКМ по иконке сервера, **Копировать ID сервера**.

## .env

Файл в корне проекта, в git не попадает.

```
DISCORD_ID=
DISCORD_SECRET=
DISCORD_GUILD=
DISCORD_ROLE=
DISCORD_ADMIN=
DISCORD_ADMINS=
```

| Ключ | Что это |
| --- | --- |
| `DISCORD_ID` | Client ID приложения |
| `DISCORD_SECRET` | Client Secret, никому не показывать |
| `DISCORD_GUILD` | ID сервера клана, войти могут только его участники |
| `DISCORD_ROLE` | ID роли, без которой не пускает. Можно несколько через запятую. Пусто: пускает весь сервер |
| `DISCORD_ADMIN` | ID роли админов: удаляют и правят любые тактики |
| `DISCORD_ADMINS` | Админы по имени пользователя Discord или ID, через запятую |
| `PUBLIC_URL` | Только на проде: `https://elite.myftp.org` |
| `SQP_DB` | Путь к базе, по умолчанию `server/sqp.db` |
| `PORT` | Порт сервера, по умолчанию `8787` |

Админские права выдаются при входе. Поменял список, значит человеку надо выйти и войти заново.

## Локально

Два терминала:

```bash
npm run server
npm run dev
```

Открыть http://localhost:5173. Vite сам передаёт `/api` и WebSocket на сервер.

Если нужен только интерфейс, можно запустить один `npm run dev`. Без сервера сайт открывается без входа и без библиотеки тактик.

Сервер читает `.env` только при старте. Поменял ключи, перезапусти `npm run server`.

## VPS

Один раз, под root.

Пользователь и папки:

```bash
useradd --system --no-create-home squad-planner
mkdir -p /opt/squad-planner /var/lib/squad-planner
chown squad-planner /var/lib/squad-planner
```

`/etc/squad-planner.env`, права `600`:

```
DISCORD_ID=
DISCORD_SECRET=
DISCORD_GUILD=
DISCORD_ROLE=
DISCORD_ADMIN=
DISCORD_ADMINS=
PUBLIC_URL=https://elite.myftp.org
SQP_DB=/var/lib/squad-planner/sqp.db
```

`/etc/systemd/system/squad-planner.service`:

```ini
[Unit]
Description=Squad Planner API
After=network.target

[Service]
User=squad-planner
WorkingDirectory=/opt/squad-planner
EnvironmentFile=/etc/squad-planner.env
ExecStart=/usr/bin/node server/index.ts
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
systemctl daemon-reload
systemctl enable --now squad-planner
```

nginx, внутри `server { ... }` сайта. `Host` и `X-Forwarded-For` обязательны: без первого сервер отклоняет сохранения, без второго лимиты считают всех одним человеком.

```nginx
location /api/collab {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 1h;
}

location /api/ {
    proxy_pass http://127.0.0.1:8787;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

```bash
nginx -t && systemctl reload nginx
```

Шрифты `npm run deploy` не копирует, их надо один раз залить в `/var/www/squad-planner/fonts/`.

## Выкладка

Только с `main`:

```bash
npm run deploy
npm run deploy:server
```

Первая команда заливает сайт, вторая сервер: копирует код, ставит зависимости и перезапускает сервис.

Логи сервера:

```bash
journalctl -u squad-planner -f
```

## Если что-то не так

| Что видно | В чём дело |
| --- | --- |
| На странице Discord `Invalid OAuth2 redirect_uri` | Адрес не добавлен в Redirects или не нажат Save Changes |
| На сайте «Нет доступа» | Человек не на сервере `DISCORD_GUILD` или без роли из `DISCORD_ROLE` |
| Вход отвечает 503 | Сервер не видит `DISCORD_ID`, `DISCORD_SECRET` или `DISCORD_GUILD` |
| Сохранение тактики отвечает 403 | nginx не передаёт `Host` |
| Онлайн висит на «Подключаюсь...» | nginx не пропускает WebSocket на `/api/collab` |
