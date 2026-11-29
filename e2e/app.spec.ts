import { expect, test } from "@playwright/test";
import { api, count, online, open, place, plan, tactics } from "./util.ts";

test("a guest can draw on the map, but tactics require login", async ({
  browser,
}) => {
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

test("save a tactic, change the map, load it back, undo the load", async ({
  browser,
}) => {
  const p = await open(browser, "a");
  await place(p, 520, 420);
  await tactics(p);
  await p.fill(".tac-save input", "E2E save");
  await p.press(".tac-save input", "Enter");
  await expect(p.locator(".tac-open b", { hasText: "E2E save" })).toBeVisible();
  await place(p, 600, 480);
  expect(await count(p)).toBe(2);
  await p.locator(".tac-open", { hasText: "E2E save" }).click();
  await p.locator(".dialog .dialog-actions button").last().click();
  await expect.poll(() => count(p)).toBe(1);
  await p.mouse.click(1200, 700);
  await p.keyboard.press("Control+z");
  await expect.poll(() => count(p)).toBe(2);
});

test("two people edit online and see each other's cursor", async ({
  browser,
}) => {
  const a = await open(browser, "a");
  const t = (await api(a, "POST", "/api/tactics", {
    name: "E2E live",
    plan: plan(),
  }))!;
  await api(a, "PUT", `/api/tactics/${t.id}/editors/2`);
  const b = await open(browser, "b");
  for (const p of [a, b]) {
    await p.reload();
    await tactics(p);
    await online(p, "E2E live", "Редактировать вместе онлайн");
    await expect(p.locator(".live-bar .live-txt")).toHaveText("Онлайн");
  }
  await place(a, 600, 480);
  await expect.poll(() => count(b)).toBe(2);
  for (let i = 0; i < 6; i++) await b.mouse.move(400 + i * 30, 300);
  await expect(a.locator(".peer-cursor span")).toHaveText("Bravo");
});

test("a published tactic can be watched online but not changed", async ({
  browser,
}) => {
  const a = await open(browser, "a");
  const t = (await api(a, "POST", "/api/tactics", {
    name: "E2E watch",
    plan: plan(),
  }))!;
  await api(a, "PATCH", `/api/tactics/${t.id}`, { vis: "public" });
  await a.reload();
  await tactics(a);
  await online(a, "E2E watch", "Редактировать вместе онлайн");
  const b = await open(browser, "b");
  await tactics(b, "Публичные");
  await online(b, "E2E watch", "Смотреть онлайн");
  await expect(b.locator(".live-bar .live-txt")).toHaveText(
    "Онлайн, только просмотр",
  );
  await place(a, 600, 480);
  await expect.poll(() => count(b)).toBe(2);
  await place(b, 450, 560);
  await expect.poll(() => count(b)).toBe(2);
  expect(await count(a)).toBe(2);
});

test("route vehicle buttons change the vehicle, flip carries stops", async ({
  browser,
}) => {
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
  await expect
    .poll(async () => (await route())?.mvs)
    .toEqual(expect.arrayContaining(["tank"]));
  expect((await route())!.pts).toEqual(drawn);

  await p.mouse.click(550, 330);
  await pop.locator(".flip").click();
  await expect
    .poll(async () => (await route())?.pts)
    .toEqual([...drawn].reverse());
  expect((await route())!.stops).toEqual({ 2: 30 });
});

test("a short share link opens the same plan for someone else", async ({
  browser,
}) => {
  const a = await open(browser, "a");
  await a.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await place(a, 520, 420);
  await a.click(".topbar .primary");
  await expect(a.locator(".toast")).toHaveText("Ссылка скопирована");
  const url = await a.evaluate(() => navigator.clipboard.readText());
  expect(url).toMatch(/#s=[\w-]{10}$/);
  const b = await open(browser, "b");
  await b.goto(url);
  await b.reload();
  await expect(b.locator(".toast")).toHaveText("План загружен из ссылки");
  expect(await count(b)).toBe(1);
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
  const ctx = await browser.newContext({ baseURL: "http://localhost:5180", viewport: { width: 1366, height: 768 } });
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
  await expect(p.locator(".tour-card h3")).toHaveText("Карта");
  await p.keyboard.press("ArrowRight");
  await expect(p.locator(".tour-card h3")).toHaveText("Значки");
  await p.keyboard.press("Escape");
  await expect(p.locator(".tour")).toHaveCount(0);
  await ctx.close();
});

test("a closed stream stays closed until the next broadcast, ui settings survive a reload", async ({ browser }) => {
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
  started = "2026-11-30T10:00:00Z";
  await p.reload();
  await expect(box).toBeVisible();
  await p.locator(".sidebar .tab", { hasText: "Объекты" }).click();
  await p.locator(".layers-btn").click();
  await p.locator(".layers-pop label", { hasText: "Сетка" }).locator("input").uncheck();
  await p.keyboard.press("Escape");
  await p.reload();
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await expect(p.locator(".sidebar .tab.active")).toContainText("Объекты");
  await p.locator(".layers-btn").click();
  await expect(p.locator(".layers-pop label", { hasText: "Сетка" }).locator("input")).not.toBeChecked();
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
  await expect(p.locator(".ticket-list li")).toHaveCount(1);
  await expect(p.locator(".ticket-st.done")).toHaveText("Готово");
  await expect(p.locator(".ticket-reply")).toContainText("Исправили в сборке #495");
});
