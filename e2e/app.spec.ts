import {
  devices,
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
  type WebSocketRoute,
} from "@playwright/test";
import { api, count, online, open, place, plan, tactics, uniq } from "./util.ts";

test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((c) => c.close()));
});

test("a computer gets the chevron cursor, gold over buttons, a phone keeps the usual one", async ({
  browser,
}) => {
  const cursor = (l: Locator) => l.first().evaluate((e) => getComputedStyle(e).cursor);
  const undo = ".topbar button[aria-label='Отменить (Ctrl+Z)']";
  const pc = await open(browser, null);
  await expect.poll(() => cursor(pc.locator(".leaflet-container"))).toContain("/cursor.svg");
  expect(await cursor(pc.locator(undo))).toContain("/cursor-link.svg");
  const ctx = await browser.newContext({
    ...devices["Pixel 7"],
    baseURL: "http://localhost:5180",
  });
  const phone = await ctx.newPage();
  await phone.goto("/");
  await phone.locator(".leaflet-container").waitFor();
  expect(await cursor(phone.locator(".leaflet-container"))).not.toContain(".svg");
  expect(await cursor(phone.locator(undo))).toBe("pointer");
});

test("the move cursor shows over a route, not over grid lines", async ({ browser }) => {
  const p = await open(browser, null);
  const canvas = p.locator(".leaflet-overlay-pane canvas");
  const hover = async (x: number, y: number) => {
    await p.waitForTimeout(40);
    await p.mouse.move(x, y);
    return canvas.evaluate((e) => getComputedStyle(e).cursor);
  };
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const labels = () =>
    p.locator(".grid-label", { hasText: /^[A-Z]$/ }).evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return r.x + r.width / 2;
      }),
    );
  let cols: number[] = [];
  await expect
    .poll(
      async () => {
        const prev = JSON.stringify(cols);
        cols = await labels();
        return cols.length > 1 && JSON.stringify(cols) === prev;
      },
      { intervals: [400] },
    )
    .toBe(true);
  const x = Math.round(
    cols
      .slice(1)
      .map((c, i) => (c + cols[i]) / 2)
      .reduce((a, b) => (Math.abs(b - cx) < Math.abs(a - cx) ? b : a)),
  );
  for (let dx = -4; dx <= 4; dx++) expect(await hover(x + dx, cy)).not.toBe("move");

  await p.click(".tool[aria-label='Маршрут']:visible");
  await p.mouse.click(cx - 120, cy + 60);
  await p.mouse.click(cx + 120, cy + 60);
  await p.keyboard.press("Enter");
  await p.keyboard.press("Escape");
  expect(await hover(cx + 30, cy + 60)).toBe("move");
});

test("a guest can draw on the map, but tactics require login", async ({ browser }) => {
  const p = await open(browser, null);
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await expect(p.locator(".topbar .discord-in")).toBeVisible();
  await place(p, 520, 420);
  expect(await count(p)).toBe(1);
  await tactics(p);
  await expect(p.locator(".tac-guest .discord")).toBeVisible();
  await expect(p.locator(".tac-save")).toHaveCount(0);
  await expect(p.locator(".tac-list")).toHaveCount(0);
});

test("save a tactic, change the map, load it back, undo the load", async ({ browser }) => {
  const name = uniq("E2E save");
  const p = await open(browser, "a");
  await place(p, 520, 420);
  await tactics(p);
  await p.fill(".tac-save input", name);
  await p.press(".tac-save input", "Enter");
  await expect(p.locator(".tac-open b", { hasText: name })).toBeVisible();
  await place(p, 600, 480);
  expect(await count(p)).toBe(2);
  await p.locator(".tac-open", { hasText: name }).click();
  await p.locator(".dialog .dialog-actions button").last().click();
  await expect.poll(() => count(p)).toBe(1);
  await p.mouse.click(1200, 700);
  await p.keyboard.press("Control+z");
  await expect.poll(() => count(p)).toBe(2);
});

test("one eraser swipe over several objects is undone with one ctrl+z, even a slow one", async ({
  browser,
}) => {
  const p = await open(browser, null);
  for (let x = 460; x <= 700; x += 60) await place(p, x, 420);
  expect(await count(p)).toBe(5);
  await p.locator("button.tool[aria-label='Ластик']:visible").click();
  await p.mouse.move(420, 420);
  await p.mouse.down();
  for (let x = 460; x <= 700; x += 60) {
    await p.mouse.move(x, 420, { steps: 6 });
    await p.waitForTimeout(700);
  }
  await p.mouse.up();
  await expect.poll(() => count(p)).toBe(0);
  await p.keyboard.press("Escape");
  await p.keyboard.press("Control+z");
  await expect.poll(() => count(p)).toBe(5);
});

test("a tactic saved from an empty map can be edited online from scratch", async ({ browser }) => {
  const name = uniq("E2E empty");
  const p = await open(browser, "a");
  expect(await count(p)).toBe(0);
  await tactics(p);
  await p.fill(".tac-save input", name);
  await p.click(".tac-save button[type=submit]");
  await expect(p.locator(".tac-open b", { hasText: name })).toBeVisible();
  await online(p, name, "Редактировать вместе онлайн");
  await expect(p.locator(".live-bar .live-txt")).toHaveText("Онлайн");
  await place(p, 520, 420);
  await expect.poll(() => count(p)).toBe(1);
});

test("two people edit online and see each other's cursor", async ({ browser }) => {
  const name = uniq("E2E live");
  const a = await open(browser, "a");
  const t = (await api(a, "POST", "/api/tactics", { name, plan: plan() }))!;
  await api(a, "PUT", `/api/tactics/${t.id}/editors/2`);
  const b = await open(browser, "b");
  for (const p of [a, b]) {
    await p.reload();
    await tactics(p);
    await online(p, name, "Редактировать вместе онлайн");
    await expect(p.locator(".live-bar .live-txt")).toHaveText("Онлайн");
  }
  await place(a, 600, 480);
  await expect.poll(() => count(b)).toBe(2);
  for (let i = 0; i < 6; i++) await b.mouse.move(400 + i * 30, 300);
  await expect(a.locator(".peer-cursor span")).toHaveText("Bravo");
});

test("a published tactic can be watched online but not changed", async ({ browser }) => {
  const name = uniq("E2E watch");
  const a = await open(browser, "a");
  const t = (await api(a, "POST", "/api/tactics", { name, plan: plan() }))!;
  await api(a, "PATCH", `/api/tactics/${t.id}`, { vis: "public" });
  await a.reload();
  await tactics(a);
  await online(a, name, "Редактировать вместе онлайн");
  const b = await open(browser, "b");
  await tactics(b, "Публичные");
  await online(b, name, "Смотреть онлайн");
  await expect(b.locator(".live-bar .live-txt")).toHaveText("Онлайн, только просмотр");
  await place(a, 600, 480);
  await expect.poll(() => count(b)).toBe(2);
  await place(b, 450, 560);
  await expect.poll(() => count(b)).toBe(2);
  expect(await count(a)).toBe(2);
});

test("after a deploy an online editor keeps the drawing, gets the update bar and is back online after reload", async ({
  browser,
}) => {
  const name = uniq("E2E deploy");
  const a = await open(browser, "a");
  const t = (await api(a, "POST", "/api/tactics", { name, plan: plan() }))!;
  await api(a, "PUT", `/api/tactics/${t.id}/editors/2`);
  let down = false;
  const socks: WebSocketRoute[] = [];
  await a.routeWebSocket(/\/api\/collab/, (ws) => {
    if (down) return void ws.close();
    ws.connectToServer();
    socks.push(ws);
  });
  const b = await open(browser, "b");
  for (const p of [a, b]) {
    await p.reload();
    await tactics(p);
    await online(p, name, "Редактировать вместе онлайн");
    await expect(p.locator(".live-bar .live-txt")).toHaveText("Онлайн");
  }
  await a.route("**/version.json", (r) => r.fulfill({ json: { sha: "next" } }));
  down = true;
  await Promise.all(socks.map((s) => s.close()));
  await expect(a.locator(".live-bar .live-txt")).toHaveText("Нет связи, переподключаюсь...");
  await place(a, 600, 480);
  await expect(a.locator(".update-bar")).toHaveCount(0);
  down = false;
  await expect.poll(() => count(b), { timeout: 15000 }).toBe(2);
  await expect(a.locator(".update-bar")).toBeVisible();
  await a.unroute("**/version.json");
  await a.locator(".update-bar button").click();
  await expect(a.locator(".live-bar .live-txt")).toHaveText("Онлайн");
  await expect(a.locator(".live-bar .live-name")).toHaveText(name);
  await expect.poll(() => count(a)).toBe(2);
  await expect(a.locator(".update-bar")).toHaveCount(0);
});

test("route vehicle buttons change the vehicle, flip carries stops", async ({ browser }) => {
  type Line = {
    pts: { x: number; y: number }[];
    mv?: string;
    mvs?: string[];
    stops?: Record<string, number>;
  };
  const p = await open(browser, "a");
  const route = () =>
    p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("sqp:v1") ?? "{}");
      return Object.values(s.lines ?? {}).flat()[0] as Line | undefined;
    });
  await p.click(".tool[aria-label='Маршрут']:visible");
  for (const [x, y] of [
    [480, 330],
    [620, 330],
    [620, 470],
    [760, 470],
  ])
    await p.mouse.click(x, y);
  await p.keyboard.press("Enter");
  await p.keyboard.press("Escape");
  await expect.poll(async () => (await route())?.pts.length).toBe(4);
  const drawn = (await route())!.pts;

  await p.mouse.click(520, 330);
  await p.click(".leaflet-popup-close-button");
  await p.locator(".vx").nth(1).click();
  await p
    .locator(".leaflet-popup", { hasText: "Остановка на точке" })
    .locator("button", { hasText: "30 с" })
    .click();
  await expect.poll(async () => (await route())?.stops).toEqual({ 1: 30 });
  await p.keyboard.press("Escape");

  const pop = p.locator(".leaflet-popup", { hasText: "Техника" });
  await p.mouse.click(550, 330);
  await pop.locator(".mv-list button[title='Танк']").click();
  await expect.poll(async () => (await route())?.mvs).toEqual(expect.arrayContaining(["tank"]));
  expect((await route())!.pts).toEqual(drawn);

  await p.mouse.click(550, 330);
  await pop.locator(".flip").click();
  await expect.poll(async () => (await route())?.pts).toEqual([...drawn].reverse());
  expect((await route())!.stops).toEqual({ 2: 30 });
});

test("a long brush stroke stays small enough to save many of them", async ({ browser }) => {
  const p = await open(browser, null);
  await p.locator("button.tool[aria-label='Кисть']:visible").click();
  await p.mouse.move(300, 300);
  await p.mouse.down();
  for (let i = 1; i <= 24; i++)
    await p.mouse.move(300 + i * 30, 300 + Math.sin(i / 1.2) * 120, {
      steps: 5,
    });
  await p.mouse.up();
  await p.keyboard.press("Escape");
  const size = () =>
    p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("sqp:v1") ?? "{}");
      const all = Object.values((s.lines ?? {}) as Record<string, { pts: unknown[] }[]>).flat();
      return all.length ? JSON.stringify(all[0]).length : 0;
    });
  await expect.poll(size).toBeGreaterThan(0);
  console.log("brush stroke bytes:", await size());
  expect(await size()).toBeLessThan(3000);
});

test("a short share link opens the same plan for someone else", async ({ browser }) => {
  const a = await open(browser, "a");
  await a.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await place(a, 520, 420);
  await a.click(".topbar .primary");
  await expect(a.locator(".toast .toast-body")).toHaveText("Ссылка скопирована");
  const url = await a.evaluate(() => navigator.clipboard.readText());
  expect(url).toMatch(/#s=[\w-]{10}$/);
  const b = await open(browser, "b");
  await b.goto(url);
  await b.reload();
  await expect(b.locator(".toast .toast-body")).toHaveText("План загружен из ссылки");
  expect(await count(b)).toBe(1);
});

test("saving an empty map into a tactic asks to clear it", async ({ browser }) => {
  const name = uniq("E2E clear");
  const a = await open(browser, "a");
  const t = (await api(a, "POST", "/api/tactics", { name, plan: plan() }))!;
  await a.reload();
  await tactics(a);
  expect(await count(a)).toBe(0);
  await online(a, name, "Сохранить карту в тактику");
  const ask = a.locator(".dialog");
  await expect(ask.locator("h2")).toHaveText("Очистить тактику?");
  await expect(ask.locator("p")).toContainText("станет пустой");
  await ask.locator("button", { hasText: "Очистить" }).click();
  await expect
    .poll(async () => {
      const r = (await api(a, "GET", `/api/tactics/${t.id}`)) as unknown;
      return (r as { plan: { o: unknown[] } }).plan.o.length;
    })
    .toBe(0);
});

const objs = async (p: Page, id: string) =>
  (
    (await api(p, "GET", `/api/tactics/${id}`)) as unknown as {
      plan: { o: unknown[] };
    }
  ).plan.o.length;

test("the plus starts a new tactic on a clean map, the open one stays as it was", async ({
  browser,
}) => {
  const old = uniq("E2E open");
  const name = uniq("E2E new");
  const p = await open(browser, "a");
  const t = (await api(p, "POST", "/api/tactics", { name: old, plan: plan() }))!;
  await tactics(p);
  await p.locator(".tac-open", { hasText: old }).click();
  await expect.poll(() => count(p)).toBe(1);
  await expect(p.locator(".tac-list > li.active")).toContainText(old);
  await place(p, 520, 420);
  await p.click(".tac-new");
  const ask = p.locator(".dialog.save-ask");
  await expect(ask.locator("p")).toContainText(old);
  await expect(ask.locator("input")).toHaveCount(0);
  await ask.locator("button", { hasText: "Не сохранять" }).click();
  await expect.poll(() => count(p)).toBe(0);
  await expect(p.locator(".tac-list > li.active")).toHaveCount(0);
  await place(p, 600, 480);
  await p.fill(".tac-save input", name);
  await p.press(".tac-save input", "Enter");
  await expect(p.locator(".tac-list > li.active")).toContainText(name);
  expect(await objs(p, t.id)).toBe(1);
  const mine = (await api(p, "GET", "/api/tactics?map=albasrah&scope=mine")) as unknown as {
    id: string;
    name: string;
  }[];
  expect(await objs(p, mine.find((x) => x.name === name)!.id)).toBe(1);
});

test("after clearing the map a new plan is not saved over the tactic that was open", async ({
  browser,
}) => {
  const name = uniq("E2E cleared");
  const p = await open(browser, "b");
  await api(p, "POST", "/api/tactics", { name, plan: plan() });
  await tactics(p);
  await p.locator(".tac-open", { hasText: name }).click();
  await expect.poll(() => count(p)).toBe(1);
  await p.locator("button[aria-label='Очистить карту']:visible").click();
  await p.locator(".dialog button", { hasText: "Очистить" }).click();
  await expect.poll(() => count(p)).toBe(0);
  await expect(p.locator(".tac-list > li.active")).toHaveCount(0);
  await place(p, 520, 420);
  await p.click(".tac-new");
  await expect(p.locator(".dialog.save-ask input")).toBeVisible();
});

test("the plus in an online tactic leaves the room and keeps the tactic", async ({ browser }) => {
  const name = uniq("E2E live plus");
  const p = await open(browser, "b");
  await api(p, "POST", "/api/tactics", { name, plan: plan() });
  await tactics(p);
  await online(p, name, "Редактировать вместе онлайн");
  await expect(p.locator(".live-bar .live-txt")).toHaveText("Онлайн");
  await expect.poll(() => count(p)).toBe(1);
  await p.click(".tac-new");
  await expect(p.locator(".live-bar")).toHaveCount(0);
  await expect.poll(() => count(p)).toBe(0);
  await online(p, name, "Редактировать вместе онлайн");
  await expect(p.locator(".live-bar .live-txt")).toHaveText("Онлайн");
  await expect.poll(() => count(p)).toBe(1);
});

test("the tactics guide opens from the tactic menu, the list header and for guests", async ({
  browser,
}) => {
  const name = uniq("E2E guide");
  const a = await open(browser, "a");
  await api(a, "POST", "/api/tactics", { name, plan: plan() });
  await a.reload();
  await tactics(a);
  await a.locator(".tac-list > li", { hasText: name }).locator(".tac-more > button").click();
  await a.locator(".tac-menu-help").click();
  const guide = a.locator(".tac-guide");
  await expect(guide).toBeVisible();
  await expect(a.locator(".tac-menu")).toHaveCount(0);
  await expect(guide.locator(".tac-item")).toHaveCount(11);
  await guide.getByRole("button", { name: "Понятно" }).click();
  await expect(guide).toHaveCount(0);
  await a.locator(".tac-scope .tac-help").click();
  await expect(guide).toBeVisible();
  await a.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);
  const g = await open(browser, null);
  await g.click(".sidebar .tab:has-text('Тактики')");
  await g.locator(".tac-guide-link").click();
  await expect(g.locator(".tac-guide")).toBeVisible();
});

test("a problem report opens from the profile menu", async ({ browser }) => {
  const p = await open(browser, "a");
  await p.click(".acct-btn");
  await p.click(".acct-pop button:has-text('Сообщить о проблеме')");
  await p.fill(".dialog.report textarea", "точка пропала после обновления");
  await p.screenshot({ path: process.env.SHOT ?? "test-results/report.png" });
  await p.click(".dialog.report button.primary");
  await expect(p.getByText("Отправка пока не настроена")).toBeVisible();
  await expect(p.locator(".dialog.report")).toBeVisible();
});

test("the tour shows on the first visit, can be skipped and replayed", async ({ browser }) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 1366, height: 768 },
  });
  const p = await ctx.newPage();
  await p.goto("/");
  await expect(p.locator(".tour-hero")).toBeVisible();
  await p.click(".tour-hero .tour-skip");
  await expect(p.locator(".tour")).toHaveCount(0);
  await p.reload();
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await expect(p.locator(".tour")).toHaveCount(0);
  await p.click(".dock-bar button[aria-label='Управление (?)']");
  await p.click(".dialog button:has-text('Пройти обучение')");
  await p.click(".tour-go");
  await expect(p.locator(".tour-card h3")).toHaveText("Вход через Discord");
  await p.keyboard.press("ArrowRight");
  await expect(p.locator(".tour-card h3")).toHaveText("Карта");
  await p.keyboard.press("Escape");
  await expect(p.locator(".tour")).toHaveCount(0);
  await ctx.close();
});

test("a closed stream stays closed until the next broadcast or the live badge, ui settings survive a reload", async ({
  browser,
}) => {
  const p = await open(browser, null);
  let started = "2026-11-29T10:00:00Z";
  await p.route("**/api/stream", (r) =>
    r.fulfill({
      json: {
        live: true,
        channel: "pe",
        title: "PE live",
        watchUrl: "http://localhost:5180/",
        embedUrl: "http://localhost:5180/favicon.svg",
        started,
      },
    }),
  );
  await p.reload();
  const box = p.locator(".stream-box");
  await expect(box).toBeVisible();
  await box.locator("button[aria-label='Закрыть']").click();
  await expect(box).toHaveCount(0);
  await p.reload();
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await p.waitForTimeout(1500);
  expect(await box.count()).toBe(0);
  await p.locator(".stream-back").click();
  await expect(box).toBeVisible();
  await expect(p.locator(".stream-back")).toHaveCount(0);
  await box.locator("button[aria-label='Закрыть']").click();
  await expect(box).toHaveCount(0);
  await expect(p.locator(".stream-back")).toBeVisible();
  started = "2026-11-30T10:00:00Z";
  await p.reload();
  await expect(box).toBeVisible();
  await p.locator(".sidebar .tab", { hasText: "Объекты" }).click();
  await p.locator(".layers-btn").click();
  await p.locator(".layers-pop label", { hasText: "Сетка 300 м" }).locator("input").uncheck();
  await p.keyboard.press("Escape");
  await p.reload();
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await expect(p.locator(".sidebar .tab.active")).toContainText("Объекты");
  await p.locator(".layers-btn").click();
  await expect(
    p.locator(".layers-pop label", { hasText: "Сетка 300 м" }).locator("input"),
  ).not.toBeChecked();
});

test("a report tells what the player did before sending it, failed requests included", async ({
  browser,
}) => {
  const p = await open(browser, null);
  let tries = 0;
  let body: { diag?: string[]; trail?: string[] } = {};
  await p.route("**/api/report", (r) => {
    tries++;
    if (tries === 1) return r.fulfill({ status: 500, json: { error: "boom" } });
    body = r.request().postDataJSON();
    return r.fulfill({ status: 201, json: { id: 9, key: "k9" } });
  });
  await place(p, 520, 420);
  await p.click(".dock-bar button[aria-label='Управление (?)']");
  await p.click(".keys-help button:has-text('Сообщить о проблеме')");
  await p.fill(".dialog.report textarea", "Тактика не сохраняется");
  await p.click(".dialog.report button.primary");
  await expect.poll(() => tries).toBe(1);
  await p.click(".dialog.report button.primary");
  await expect(p.getByText("Обращение #9 принято")).toBeVisible();
  const trail = (body.trail ?? []).join("\n");
  expect(trail).toContain("значков: 0 → 1");
  expect(trail).toContain("нажал «Управление (?)»");
  expect(trail).toContain("✖ POST /api/report → 500 boom");
  expect((body.diag ?? []).join("\n")).toContain("свой черновик, без тактики");
});

test("a guest reports from the help window and follows the status", async ({ browser }) => {
  const p = await open(browser, null);
  let status = "open";
  await p.route("**/api/report", (r) => r.fulfill({ status: 201, json: { id: 7, key: "k7" } }));
  await p.route("**/api/reports/check", (r) =>
    r.fulfill({
      json: [
        {
          id: 7,
          status,
          reply: status === "done" ? "Исправили в сборке #495" : null,
          at: Date.now() - 60000,
          changed: Date.now(),
          body: "Пропала точка на Gorodok",
          log: [
            {
              status: "open",
              name: null,
              reply: null,
              at: Date.now() - 60000,
              via: "site",
            },
            ...(status === "done"
              ? [
                  {
                    status: "work",
                    name: "xreddead",
                    reply: null,
                    at: Date.now() - 30000,
                    via: "discord",
                  },
                  {
                    status: "done",
                    name: "mrklv_vn",
                    reply: "Исправили в сборке #495",
                    at: Date.now(),
                    via: "site",
                  },
                ]
              : []),
          ],
        },
      ],
    }),
  );
  await p.click(".dock-bar button[aria-label='Управление (?)']");
  await p.click(".keys-help button:has-text('Сообщить о проблеме')");
  await expect(p.locator(".dialog.report .check")).toHaveCount(0);
  await p.fill(".dialog.report textarea", "Пропала точка на Gorodok");
  await p.click(".dialog.report button.primary");
  await expect(p.getByText("Обращение #7 принято")).toBeVisible();
  status = "done";
  await p.reload();
  await expect(p.getByText("Обращение #7: Готово · Исправили в сборке #495")).toBeVisible();
  await p.click(".dock-bar button[aria-label='Управление (?)']");
  await p.click(".keys-help button:has-text('Мои обращения')");
  await expect(p.locator(".ticket-list > li")).toHaveCount(1);
  await expect(p.locator(".ticket-st.done")).toHaveText("Готово");
  await expect(p.locator(".tlog li")).toHaveCount(3);
  await expect(p.locator(".tlog .tlog-work")).toContainText("xreddead");
  await expect(p.locator(".tlog .tlog-work em")).toHaveText("Discord");
  await expect(p.locator(".tlog .tlog-done")).toContainText("Исправили в сборке #495");
});

const now = Date.now();
const rows = [
  {
    id: 9,
    status: "open",
    level: "high",
    body: "После обновления пропали все точки на Gorodok",
    at: now - 6e5,
    changed: null,
    reply: null,
    user: "5",
    author: "vepbuyr",
    byName: null,
  },
  {
    id: 8,
    status: "work",
    level: "mid",
    body: "Маршрут не считает время для БМП",
    at: now - 36e5,
    changed: now - 18e5,
    reply: null,
    user: "",
    author: null,
    byName: "mrklv_vn",
  },
  {
    id: 7,
    status: "done",
    level: "low",
    body: "Кнопка «Поделиться» съехала на телефоне",
    at: now - 864e5,
    changed: now - 432e5,
    reply: "Исправили в #495",
    user: "6",
    author: "maloy503_",
    byName: "xreddead",
  },
];
const full = {
  ...rows[0],
  pic: null,
  log: [
    {
      status: "open",
      name: "vepbuyr",
      reply: null,
      at: now - 6e5,
      via: "site",
    },
  ],
  fields: [
    { name: "Статус", value: "Открыта" },
    { name: "Время", value: `<t:${Math.floor((now - 6e5) / 1000)}:f>` },
    { name: "Важность", value: "Не работает" },
    { name: "Карта", value: "Gorodok · RAAS v2" },
    { name: "Сборка", value: "#495 · 2bf9f37" },
    { name: "Браузер", value: "Chrome 158 · Windows" },
    { name: "План", value: "[открыть](https://elite.myftp.org/#s=abcdefghij)" },
    {
      name: "Диагностика",
      value:
        "```\nэкран   1920×951 @1 · ПК\nязык    ru\nсессия  клан · локальный план\nкарта   Перемещение · фаза 1/1 · значков 51, линий 0\nоткрыта 3 мин назад\n```",
    },
    {
      name: "Последние ошибки",
      value: "```\n16:01:02 TypeError: x is undefined (CurPoints.tsx:88)\n```",
    },
  ],
};

async function panel(browser: Browser, w: number, h: number, phone: boolean) {
  const first = await open(browser, "a");
  const cookies = await first.context().cookies();
  await first.context().close();
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: w, height: h },
    hasTouch: phone,
    isMobile: phone,
  });
  await ctx.addCookies(cookies);
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const p = await ctx.newPage();
  await p.route("**/api/me", async (r) => {
    const res = await r.fetch();
    await r.fulfill({
      response: res,
      json: { ...(await res.json()), staff: true },
    });
  });
  await p.route("**/api/reports?**", (r) => r.fulfill({ json: rows }));
  await p.route("**/api/reports/9", (r) => r.fulfill({ json: full }));
  await p.goto("/");
  await p.locator(".acct-btn").click();
  await p.locator(".acct-pop button", { hasText: "Тикеты" }).click();
  await expect(p.locator(".tadmin-list li")).toHaveCount(3);
  await p.locator(".tadmin-list li button").first().click();
  await expect(p.locator(".tadmin-title h3")).toContainText("#9");
  await expect(p.locator(".tadmin-one .tlog li")).toHaveText(/Создано\s*vepbuyr/);
  let moved = "";
  await p.route("**/api/reports/9/status", async (r) => {
    moved = r.request().postDataJSON().action;
    await r.fulfill({ json: { ok: true } });
  });
  await p.locator(".tadmin-acts .act-work").click();
  await expect.poll(() => moved).toBe("work");
  await ctx.close();
}

test("staff open the ticket panel, read a ticket and take it, on a computer and a phone", async ({
  browser,
}) => {
  await panel(browser, 1366, 768, false);
  await panel(browser, 390, 844, true);
});

test("staff get a notice about a new ticket and open it from the profile menu", async ({
  browser,
}) => {
  const first = await open(browser, "a");
  const cookies = await first.context().cookies();
  await first.context().close();
  const ctx = await browser.newContext({ baseURL: "http://localhost:5180" });
  await ctx.addCookies(cookies);
  await ctx.addInitScript(() => {
    localStorage.setItem("sqp:tour", "done");
    localStorage.setItem("sqp:desk-seen", "8");
  });
  const p = await ctx.newPage();
  await p.route("**/api/me", async (r) => {
    const res = await r.fetch();
    await r.fulfill({
      response: res,
      json: { ...(await res.json()), staff: true },
    });
  });
  await p.route("**/api/reports?**", (r) => r.fulfill({ json: rows }));
  await p.route("**/api/reports/9", (r) => r.fulfill({ json: full }));
  await p.goto("/");
  await expect(p.locator(".toast .toast-body")).toContainText("Новое обращение #9");
  await expect(p.locator(".acct-btn .badge")).toHaveText("1");
  await p.locator(".acct-btn").click();
  await expect(p.locator(".acct-item .acct-count")).toHaveText("3");
  await p.locator(".acct-note", { hasText: "#9" }).click();
  await expect(p.locator(".tadmin-title h3")).toContainText("#9");
  await expect(p.locator(".acct-btn .badge")).toHaveCount(0);
  await ctx.close();
});

const invasion = (map: string, layer: string) => ({
  mapId: map,
  layerId: layer,
  us: 1,
  picked: [],
  plans: {},
  lines: {},
  teams: {
    blue: { faction: "ADF", type: "Combined Arms", def: true },
    red: { faction: "", type: "" },
  },
});

test("on invasion as the second team a placed defense vehicle is counted in the deck", async ({
  browser,
}) => {
  const p = await open(browser, null, invasion("albasrah", "AlBasrah_Invasion_v1"));
  await p.click(".sidebar .tab:has-text('Фракции')");
  const row = p.locator(".unit li.pick", { hasText: "ASLAV" });
  await row.click();
  await p.mouse.click(700, 420);
  await p.keyboard.press("Escape");
  expect(await count(p)).toBe(1);
  await p.click(".sidebar .tab:has-text('Фракции')");
  await expect(row.locator(".unit-n")).toHaveText(/^1\//);
});

test("on invasion as the second team a layer switch keeps a faction the layer allows", async ({
  browser,
}) => {
  const p = await open(browser, null, invasion("sanxian", "Sanxian_Invasion_v3"));
  await p.click(".sidebar .tab:has-text('Фракции')");
  await expect(p.locator(".unit")).toBeVisible();
  await p.locator("button.layers-btn").click();
  await p.locator(".layers-pop button.dropdown", { hasText: "Sanxian_Invasion_v3" }).click();
  await p.locator(".menu button", { hasText: /^Sanxian_Invasion_v1$/ }).click();
  await p.click(".sidebar .tab:has-text('Фракции')");
  await expect(p.locator(".unit")).toBeVisible();
});


test("decks show the game vehicle icons, a small map vdv deck opens with its turretless btr-d", async ({
  browser,
}) => {
  const p = await open(browser, null, {
    ...invasion("sumari", "Sumari_AAS_v1"),
    us: 0,
    teams: {
      blue: { faction: "VDV", type: "Combined Arms" },
      red: { faction: "", type: "" },
    },
  });
  await p.click(".sidebar .tab:has-text('Фракции')");
  const btr = p
    .locator(".unit li.pick")
    .filter({ has: p.locator(".pick-name", { hasText: /^БТР-Д$/ }) });
  await expect(btr.locator("img")).toHaveAttribute(
    "src",
    /T_map_trackedapc_noturret\.svg$/,
  );
  await btr.click();
  await p.mouse.click(700, 420);
  await p.keyboard.press("Escape");
  expect(await count(p)).toBe(1);
  await expect(
    p.locator(".leaflet-marker-pane img[src*='T_map_trackedapc_noturret']"),
  ).toBeVisible();
});
test("the calculator aims from the mortar, a target on an icon gets a name that survives a reload", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await place(p, 700, 420);
  const calc = ".dock-bar button[aria-label='Калькулятор']";
  await p.click(calc);
  await expect(p.locator(".calc-tab")).toBeVisible();
  await expect(p.locator(".calc-book")).not.toHaveClass(/open/);
  await p.mouse.click(600, 420);
  await expect(p.locator(".calc-gun")).toBeVisible();
  await p.mouse.click(700, 420);
  await expect(p.locator(".calc-mark")).toHaveCount(1);
  await expect(p.locator(".calc-label .cl-aim")).toHaveText(/^\d{3,4}$/);
  await expect(p.locator(".calc-tab b")).toHaveText("1");
  await p.locator(".calc-mark").click();
  const name = p.locator(".calc-book.open .calc-list input");
  await expect(name).toBeFocused();
  await p.keyboard.type("HAB у моста");
  await p.keyboard.press("Enter");
  await expect(p.locator(".calc-label .cl-name")).toHaveText("HAB у моста");
  await expect(p.locator(".calc-list .calc-nums b")).toHaveText(/^\d{3,4}$/);
  await p.reload();
  await p.click(calc);
  await expect(p.locator(".calc-label .cl-name")).toHaveText("HAB у моста");
  await p.locator(".calc-mark").click({ button: "right" });
  await expect(p.locator(".calc-mark")).toHaveCount(0);
  await expect(p.locator(".calc-gun")).toBeVisible();
  expect(await count(p)).toBe(1);
  await p.click(".dock-pop .calc-what");
  await expect(p.locator(".dock-pop .calc-legend li")).toHaveCount(10);
  await p.click(".dock-bar button[aria-label='Управление (?)']");
  await expect(p.locator(".keys .calc-legend li")).toHaveCount(10);
});

test("each hell cannon target keeps its own trajectory, flipped on the map or in the notebook", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.click(".dock-bar button[aria-label='Калькулятор']");
  await p.click(".dock-pop .calc-cur");
  await p.click(".dock-pop .calc-guns button:has-text('Адская пушка')");
  await p.click(".dock-pop button[aria-label='Свернуть']");
  await p.mouse.click(600, 420);
  await p.mouse.click(700, 420);
  await p.mouse.click(600, 340);
  const marks = p.locator(".calc-mark");
  await expect(marks).toHaveCount(2);
  const onMap = p.locator(".calc-label .calc-flip");
  await expect(onMap.nth(0)).not.toHaveClass(/low/);
  await p.click(".calc-tab");
  const aims = p.locator(".calc-list .calc-nums b");
  const flips = p.locator(".calc-list .calc-flip");
  const [a1, a2] = await aims.allInnerTexts();
  await flips.nth(0).click();
  await expect(flips.nth(0)).toHaveClass(/low/);
  await expect(aims.nth(0)).not.toHaveText(a1);
  await expect(aims.nth(1)).toHaveText(a2);
  await p.click(".calc-book .calc-x");
  await onMap.nth(1).click();
  await expect(marks).toHaveCount(2);
  await p.click(".calc-tab");
  await expect(flips.nth(1)).toHaveClass(/low/);
  await expect(aims.nth(1)).not.toHaveText(a2);
  await expect(p.locator(".calc-label.off")).toHaveCount(
    (await aims.nth(1).innerText()) === "Не достать" ? 1 : 0,
  );
  await p.mouse.click(520, 420);
  await expect(flips).toHaveCount(3);
  await expect(flips.nth(2)).not.toHaveClass(/low/);
  await p.locator(".calc-list .calc-more").first().click();
  await expect(p.locator(".calc-fly .fly-arc")).toHaveCount(1);
  await expect(p.locator(".calc-fly .fly-data dd").first()).toHaveText(/^\d+\.\d м$/);
  await expect(p.locator(".calc-fly .fly-data dt", { hasText: "Разброс вдоль" })).toBeVisible();
  await expect(p.locator(".calc-fly .fly-gun")).toHaveCount(1);
  await p.getByRole("button", { name: "У цели", exact: true }).click();
  await expect(p.locator(".calc-fly .fly-ang")).toHaveText(/падает под \d+°/);
  await expect(p.locator(".calc-fly .fly-gun")).toHaveCount(0);
  await p.getByRole("button", { name: "Весь полёт", exact: true }).click();
  await expect(p.locator(".calc-fly .fly-gun")).toHaveCount(1);
});

test("the calculator panel folds to one row, targets still go on the map, the colour survives a reload", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const calc = ".dock-bar button[aria-label='Калькулятор']";
  const ink = () =>
    p.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--sp-calc").trim(),
    );
  await p.click(calc);
  await p.locator(".dock-pop .calc-inks button").nth(1).click();
  expect(await ink()).toBe("#3ad1ff");
  await p.click(".dock-pop button[aria-label='Свернуть']");
  await expect(p.locator(".dock-pop .calc-what")).toHaveCount(0);
  await expect(p.locator(".dock-pop .calc-cur")).toBeVisible();
  await p.mouse.click(600, 420);
  await p.mouse.click(700, 420);
  await expect(p.locator(".calc-mark")).toHaveCount(1);
  await expect(p.locator(".calc-label .cl-aim")).toHaveText(/^\d{3,4}$/);
  await p.reload();
  await p.click(calc);
  await expect(p.locator(".dock-pop .calc-what")).toHaveCount(0);
  expect(await ink()).toBe("#3ad1ff");
  await p.click(".dock-pop button[aria-label='Развернуть']");
  await expect(p.locator(".dock-pop .calc-what")).toBeVisible();
});

test("hard mode aims with the speed and gravity typed in by hand", async ({ browser }) => {
  const p = await open(browser, null);
  const calc = ".dock-bar button[aria-label='Калькулятор']";
  await p.click(calc);
  await p.mouse.click(600, 420);
  await p.mouse.click(700, 420);
  const aim = p.locator(".calc-label .cl-aim");
  await expect(aim).toHaveText(/^\d{3,4}$/);
  const mortar = await aim.innerText();
  await p.click(".dock-pop .calc-cur");
  await p.click(".dock-pop .calc-guns button:has-text('Хард режим')");
  await expect(p.locator(".calc-gun svg")).toBeVisible();
  await p.click(".dock-pop .calc-units button:has-text('Мили')");
  await expect(aim).toHaveText(mortar);
  await p.locator(".dock-pop").getByLabel("Гравитация, ×").fill("1.5");
  await expect(aim).not.toHaveText(mortar);
  await p.reload();
  await p.click(calc);
  await expect(p.locator(".dock-pop .calc-cur")).toHaveText("Хард режим");
  await expect(p.locator(".dock-pop").getByLabel("Гравитация, ×")).toHaveValue("1.5");
});
