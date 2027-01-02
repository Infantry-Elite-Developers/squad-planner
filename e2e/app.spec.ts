import { readFileSync } from "node:fs";
import {
  devices,
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
  type WebSocketRoute,
} from "@playwright/test";
import { api, count, online, open, place, plain, plan, steps, tactics, uniq } from "./util.ts";

test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((c) => c.close()));
});

test("a computer gets the chevron cursor, gold over buttons, with no wait for a download, a phone keeps the usual one", async ({
  browser,
}) => {
  const cursor = (l: Locator) => l.first().evaluate((e) => getComputedStyle(e).cursor);
  const undo = ".topbar button[aria-label='Отменить (Ctrl+Z)']";
  const pc = await open(browser, null);
  await expect.poll(() => cursor(pc.locator(".leaflet-container"))).toContain("data:image/svg+xml");
  expect(await cursor(pc.locator(".leaflet-container"))).toContain("fff");
  expect(await cursor(pc.locator(undo))).toContain("f0c14b");
  await pc.locator(undo).hover();
  expect(
    await pc.evaluate(
      () =>
        performance.getEntriesByType("resource").filter((e) => e.name.includes("cursor")).length,
    ),
  ).toBe(0);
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

  await p.locator("button.layers-btn").click();
  await p.locator(".layers-pop label", { hasText: "Точки захвата" }).click();
  await p.locator("button.layers-btn").click();
  await p.click(".tool[aria-label='Маршрут']:visible");
  await p.mouse.click(cx - 120, cy + 60);
  await p.mouse.click(cx + 120, cy + 60);
  await p.keyboard.press("Enter");
  await p.keyboard.press("Escape");
  let n = 0;
  await expect.poll(() => hover(cx + 30 + (++n % 2), cy + 60)).toBe("move");
});

test("the side switch in the deck and in the palette is one switch", async ({ browser }) => {
  const p = await open(browser, null);
  const deck = p.locator(".sidebar .sides .side");
  const palette = p.locator(".leftbar .sides .side");
  await deck.filter({ hasText: "Противник" }).click();
  await expect(palette.filter({ hasText: "Противник" })).toHaveClass(/active/);
  await palette.filter({ hasText: "Свои" }).click();
  await expect(deck.filter({ hasText: "Свои" })).toHaveClass(/active/);
  await expect(deck.filter({ hasText: "Противник" })).not.toHaveClass(/active/);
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

test("a guest on a wide phone sees the discord login icon in the top bar", async ({ browser }) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 440, height: 956 },
    hasTouch: true,
    isMobile: true,
    extraHTTPHeaders: { "x-forwarded-for": "10.78.0.1" },
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const m = await ctx.newPage();
  await m.goto("/");
  await expect(m.locator(".topbar .discord-in .discord-ic")).toBeVisible();
});

test("a phone logs in through the discord app with the code from the browser discord opened", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    ...devices["Pixel 7"],
    baseURL: "http://localhost:5180",
    extraHTTPHeaders: { "x-forwarded-for": "10.78.1.1" },
  });
  await ctx.addInitScript(() => {
    localStorage.setItem("sqp:tour", "done");
    document.addEventListener(
      "click",
      (e) => {
        if ((e.target as Element).closest?.("a[href^='intent:']")) e.preventDefault();
      },
      true,
    );
  });
  const p = await ctx.newPage();
  await p.goto("/");
  await p.locator(".topbar .discord-in").tap();
  const app = p.getByRole("link", { name: "Через приложение Discord" });
  await expect(app).toHaveAttribute(
    "href",
    /^intent:\/\/-\/oauth2\/authorize\?.+#Intent;scheme=discord;package=com\.discord;S\.browser_fallback_url=https%3A%2F%2Fdiscord\.com%2Foauth2%2Fauthorize%3F.+;end$/,
  );
  const href = (await app.getAttribute("href"))!;
  const state = new URLSearchParams(href.slice(href.indexOf("?") + 1, href.indexOf("#"))).get(
    "state",
  );
  await app.tap();

  const other = await browser.newContext({
    baseURL: "http://localhost:5180",
    extraHTTPHeaders: { "x-forwarded-for": "10.78.1.2" },
  });
  await other.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const o = await other.newPage();
  await o.goto(`/api/auth/callback?code=e2e-alpha&state=${state}`);
  const shown = o.locator(".login-code");
  await expect(shown).toHaveText(/^\d{3} \d{3}$/);
  const code = (await shown.textContent())!.replace(/\D/g, "");
  await expect(o).not.toHaveURL(/code=/);
  await expect(o.locator(".acct-btn")).toHaveCount(0);

  const input = p.getByPlaceholder("Код из 6 цифр");
  await input.fill(code === "000000" ? "111111" : "000000");
  await expect(p.locator(".login-err")).toHaveText("Код не подходит.");
  await input.fill(code);
  await expect(p.locator(".acct-btn")).toBeVisible();
});

test("an iphone opens the discord app by its own link, a computer logs in in the browser", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    userAgent: devices["iPhone 15"].userAgent,
    viewport: { width: 393, height: 852 },
    hasTouch: true,
    isMobile: true,
    extraHTTPHeaders: { "x-forwarded-for": "10.78.2.1" },
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const m = await ctx.newPage();
  await m.goto("/");
  await m.locator(".topbar .discord-in").tap();
  await expect(m.getByRole("link", { name: "Через приложение Discord" })).toHaveAttribute(
    "href",
    /^discord:\/\/-\/oauth2\/authorize\?.*state=/,
  );

  const pc = await open(browser, null);
  await pc.route("**/api/auth/login", (r) => r.fulfill({ body: "" }));
  const went = pc.waitForRequest("**/api/auth/login");
  await pc.locator(".topbar .discord-in").click();
  await went;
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
  await expect.poll(() => count(p), { timeout: 15000 }).toBe(2);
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

test("a brush stroke shows to the others while it is being drawn", async ({ browser }) => {
  const name = uniq("E2E stroke");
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
  const ink = () =>
    b.evaluate(() => {
      let n = 0;
      const all = document.querySelectorAll<HTMLCanvasElement>(".leaflet-overlay-pane canvas");
      for (const c of all) {
        const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++;
      }
      return n;
    });
  const before = await ink();
  await a.locator("button.tool[aria-label='Кисть']:visible").click();
  await a.mouse.move(380, 320);
  await a.mouse.down();
  for (let i = 1; i <= 10; i++) await a.mouse.move(380 + i * 25, 320 + (i % 2) * 40, { steps: 3 });
  await expect.poll(ink).toBeGreaterThan(before + 300);
  await a.mouse.up();
  await a.keyboard.press("Escape");
  await a.waitForTimeout(500);
  expect(await ink()).toBeGreaterThan(before + 300);
  await a.keyboard.press("Control+z");
  await expect.poll(ink).toBeLessThan(before + 50);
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
    [480, 400],
    [620, 400],
    [620, 470],
    [760, 470],
  ])
    await p.mouse.click(x, y);
  await p.keyboard.press("Enter");
  await p.keyboard.press("Escape");
  await expect.poll(async () => (await route())?.pts.length).toBe(4);
  const drawn = (await route())!.pts;

  await p.mouse.click(520, 400);
  await p.click(".leaflet-popup-close-button");
  await p.locator(".vx").nth(1).click();
  await p
    .locator(".leaflet-popup", { hasText: "Остановка на точке" })
    .locator("button", { hasText: "30 с" })
    .click();
  await expect.poll(async () => (await route())?.stops).toEqual({ 1: 30 });
  await p.keyboard.press("Escape");
  await expect(p.locator(".leaflet-popup")).toHaveCount(0);

  const pop = p.locator(".leaflet-popup", { hasText: "Техника" });
  await p.mouse.click(550, 400);
  await pop.locator(".mv-list button[title='Танк']").click();
  await expect.poll(async () => (await route())?.mv).toBe("tank");
  expect((await route())!.pts).toEqual(drawn);

  await pop.locator(".flip").click();
  await expect.poll(async () => (await route())?.pts).toEqual([...drawn].reverse());
  expect((await route())!.stops).toEqual({ 2: 30 });
});

test("the map view box closes with Esc and with a click outside the map, not on the map", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const pop = p.locator(".layers-pop");
  await p.locator("button.layers-btn").click();
  await pop.getByText("Сетка 300 м").click();
  await expect(pop).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(pop).toHaveCount(0);
  await p.locator("button.layers-btn").click();
  await p.mouse.click(600, 400);
  await expect(pop).toBeVisible();
  await p.locator(".tool[aria-label='Стрелка']:visible").click();
  await expect(pop).toHaveCount(0);
});

test("the tactics button in the top bar opens the tactics tab and closes it again", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const btn = p.locator(".topbar button[title='Тактики']");
  const tab = p.locator(".sidebar .tab.active");
  await expect(tab).toHaveText("Фракции");
  await btn.click();
  await expect(tab).toHaveText("Тактики");
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await btn.click();
  await expect(btn).toHaveAttribute("aria-pressed", "false");
  await expect(p.locator(".panel.sidebar.shut, .sidebar.shut")).toHaveCount(1);
});

test("the gear opens the panel on its last tab other than tactics, and each top bar button is lit only for its own tabs", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const tac = p.locator(".topbar button[title='Тактики']");
  const gear = p.locator(".topbar button[aria-label='Слой и настройки']");
  const tab = p.locator(".sidebar .tab.active");
  const shut = p.locator(".sidebar.shut");
  await p.locator(".sidebar .tab", { hasText: "Объекты" }).click();
  await expect(gear).toHaveAttribute("aria-pressed", "true");
  await expect(tac).toHaveAttribute("aria-pressed", "false");
  await tac.click();
  await expect(tab).toHaveText("Тактики");
  await expect(gear).toHaveAttribute("aria-pressed", "false");
  await gear.click();
  await expect(shut).toHaveCount(0);
  await expect(tab).toHaveText(/^Объекты/);
  await expect(gear).toHaveAttribute("aria-pressed", "true");
  await expect(tac).toHaveAttribute("aria-pressed", "false");
  await tac.click();
  await tac.click();
  await expect(shut).toHaveCount(1);
  await gear.click();
  await expect(tab).toHaveText(/^Объекты/);
  await expect(tac).toHaveAttribute("aria-pressed", "false");
  await gear.click();
  await expect(shut).toHaveCount(1);
  await expect(gear).toHaveAttribute("aria-pressed", "false");
});

test("in mortar mode on a computer the top bar has neither tactics nor the gear, and the notebook opens and closes by its own buttons", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const book = p.locator(".calc-book");
  await expect(book).toBeVisible();
  await expect(p.locator(".topbar button[title='Тактики']")).toBeHidden();
  await expect(p.locator(".topbar button[aria-label='Слой и настройки']")).toBeHidden();
  await book.locator(".calc-x").click();
  await expect(book).toBeHidden();
  await p.locator(".calc-tab").click();
  await expect(book).toBeVisible();
  await p.locator(".mode-sw button", { hasText: "План" }).click();
  await expect(p.locator(".topbar button[title='Тактики']")).toBeVisible();
  await expect(p.locator(".topbar button[aria-label='Слой и настройки']")).toBeVisible();
});

test("a squad picked on the map is picked in the squads menu, and picked there it is selected on the map", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.click(".sqd-chip");
  await p.click(".squads .sqd.add");
  await place(p, 500, 400);
  await place(p, 580, 400);
  await p.keyboard.press("Escape");
  await p.keyboard.press("Escape");
  const chip = p.locator(".sqd-chip .sqd-n");
  await expect(chip).toHaveText("");
  await p.mouse.click(500, 400);
  await expect(chip).toHaveText("1");
  await p.keyboard.press("Escape");
  await p.keyboard.press("Escape");
  await expect(p.locator(".sel-anchor")).toHaveCount(0);
  await p.locator(".squads .sqd", { hasText: "Отряд 1" }).click();
  await expect(chip).toHaveText("1");
  await expect(p.locator(".sel-anchor")).toHaveCount(1);
  await p.keyboard.press("Escape");
  await expect(p.locator(".sel-anchor")).toHaveCount(0);
  await p.locator(".squads .sqd", { hasText: "Отряд 1" }).click();
  await expect(chip).toHaveText("1");
  await expect(p.locator(".sel-anchor")).toHaveCount(1);
  await expect(p.locator(".sel-anchor")).toHaveCount(1);
});

const icons = (p: Page) =>
  p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("sqp:v1") ?? "{}");
    return ((s.plans?.[s.mapId] ?? []) as { type: string; g?: number }[]).map(
      (o) => `${o.type.includes("fob") ? "fob" : "inf"} ${o.g ?? "-"}`,
    );
  });

const ctrlBox = async (p: Page, x0: number, y0: number, x1: number, y1: number) => {
  await p.keyboard.down("Control");
  await p.mouse.move(x0, y0);
  await p.mouse.down();
  await p.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 });
  await p.mouse.move(x1, y1, { steps: 4 });
  await p.mouse.up();
  await p.keyboard.up("Control");
};

const libItem = (p: Page, group: string) =>
  p
    .locator(".lib-h", { hasText: group })
    .locator("xpath=following-sibling::div[1]")
    .locator(".obj")
    .first();

test("new icons join a squad only while it is selected, and a building never joins", async ({
  browser,
}) => {
  const p = await open(browser, null);
  for (const x of [500, 560, 620]) await place(p, x, 400);
  await ctrlBox(p, 470, 370, 650, 430);
  await p.keyboard.press("g");
  const picked = p.locator(".sel-bar .sel-n");
  await expect(picked).toHaveText("Выделено: 3");
  await libItem(p, "Пехота").click();
  await p.mouse.click(680, 400);
  await expect(picked).toHaveText("Выделено: 4");
  await libItem(p, "Постройки").click();
  await p.mouse.click(700, 550);
  await expect(picked).toHaveText("Выделено: 4");
  await p.keyboard.press("Escape");
  await libItem(p, "Пехота").click();
  await p.mouse.click(740, 400);
  await p.keyboard.press("Escape");
  await expect.poll(() => icons(p)).toEqual(["inf 1", "inf 1", "inf 1", "inf 1", "fob -", "inf -"]);
  await expect(p.locator(".sqd-chip .sqd-n")).toHaveText("");
});

test("g merges the selected squads, not the squad looked at before", async ({ browser }) => {
  const p = await open(browser, null);
  for (const y of [300, 400, 500]) {
    await place(p, 500, y);
    await place(p, 560, y);
    await ctrlBox(p, 470, y - 30, 590, y + 30);
    await p.keyboard.press("g");
    await p.keyboard.press("Escape");
    await p.keyboard.press("Escape");
  }
  await p.mouse.click(500, 500);
  await p.keyboard.press("Escape");
  await ctrlBox(p, 470, 270, 590, 430);
  await expect(p.locator(".sel-bar button").first()).toHaveText("Объединить в отряд 1 (G)");
  await p.keyboard.press("g");
  await expect.poll(() => icons(p)).toEqual(["inf 1", "inf 1", "inf 1", "inf 1", "inf 3", "inf 3"]);
});

test("a renumbered squad keeps its number, even with one soldier and no name", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const squad = () =>
    p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("sqp:v1") ?? "{}");
      return {
        g: ((s.plans?.[s.mapId] ?? []) as { g?: number }[]).map((o) => o.g ?? 0),
        names: Object.keys(s.gnames?.[s.mapId] ?? {}),
      };
    });
  await p.click(".sqd-chip");
  await p.click(".squads .sqd.add");
  await place(p, 500, 400);
  await p.keyboard.press("Escape");
  await p.mouse.click(500, 400);
  await p.locator(".group-edit .ge-nums button", { hasText: "5" }).click();
  await expect.poll(squad).toEqual({ g: [5], names: ["5"] });
});

test("one enemy icon gets no group button, two get one", async ({ browser }) => {
  const p = await open(browser, null);
  await p.locator(".library .sides .side.red:visible").first().click();
  await place(p, 500, 400);
  await p.mouse.click(500, 400);
  const bar = p.locator(".sel-bar");
  await expect(bar.locator(".sel-n")).toHaveText("Выделено: 1");
  await expect(bar.getByRole("button", { name: /группу противника/ })).toHaveCount(0);
  await p.keyboard.press("Escape");
  await place(p, 560, 400);
  await p.keyboard.down("Control");
  await p.mouse.click(500, 400);
  await p.mouse.click(560, 400);
  await p.keyboard.up("Control");
  await expect(bar.getByRole("button", { name: "В группу противника (G)" })).toBeVisible();
});

test("a squad taken apart in phase 2 keeps its name and color in phase 1", async ({ browser }) => {
  const p = await open(browser, null);
  const looks = () =>
    p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("sqp:v1") ?? "{}");
      return { name: s.gnames?.[s.mapId]?.[1], color: !!s.gcols?.[s.mapId]?.[1] };
    });
  for (const x of [500, 560, 620]) await place(p, x, 400);
  await p.mouse.click(500, 400);
  await p.keyboard.down("Control");
  await p.mouse.click(560, 400);
  await p.mouse.click(620, 400);
  await p.keyboard.up("Control");
  await p.keyboard.press("g");
  await p.locator(".group-edit .ge-name").fill("Альфа");
  await p.locator(".sqd-chip").click();
  await p.locator(".sqd-cols .sqd-col").nth(3).click();
  await p.keyboard.press("Escape");
  await p.keyboard.press("Escape");
  await expect.poll(looks).toEqual({ name: "Альфа", color: true });
  await p.locator(".ph-add").click();
  await p.mouse.click(500, 400);
  await p.keyboard.press("g");
  await p.locator(".ph .ph-n").first().click();
  await expect.poll(looks).toEqual({ name: "Альфа", color: true });
});

test("one stuck palette icon does not keep the others hidden", async ({ browser }) => {
  const ctx = await browser.newContext({ baseURL: "http://localhost:5180" });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const p = await ctx.newPage();
  await p.goto("/");
  const icons = p.locator(".library .obj img");
  await expect(icons.first()).toBeVisible();
  const src = (await icons.last().getAttribute("src"))!;
  let stuck = 0;
  await p.route(`**${src}`, () => {
    stuck++;
  });
  await p.reload({ waitUntil: "commit" });
  await expect(icons.first()).toBeVisible({ timeout: 9000 });
  expect(stuck).toBeGreaterThan(0);
  await ctx.close();
});

test("palette icons appear all at once instead of popping in one by one", async ({ browser }) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 1366, height: 768 },
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const icon =
    '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#4a8"/></svg>';
  let held: (() => Promise<void>) | null = null;
  const late = new Promise<void>((go) => {
    void ctx.route(/\/markers\//, async (route) => {
      const answer = () => route.fulfill({ contentType: "image/svg+xml", body: icon });
      if (!held && route.request().url().includes("/markers/blue/vehicles/")) {
        held = answer;
        go();
        return;
      }
      await answer();
    });
  });
  const p = await ctx.newPage();
  await p.goto("/");
  await late;
  const first = p.locator(".library .obj img").first();
  await expect.poll(() => first.evaluate((i) => (i as HTMLImageElement).complete)).toBe(true);
  await expect(first).toBeHidden();
  await held!();
  await expect(first).toBeVisible();
  await ctx.close();
});

test("squad panels call a squad a squad and say what delete removes", async ({ browser }) => {
  const p = await open(browser, null);
  await place(p, 500, 400);
  await place(p, 560, 400);
  await p.mouse.click(500, 400);
  await p.keyboard.down("Control");
  await p.mouse.click(560, 400);
  await p.keyboard.up("Control");
  await p.keyboard.press("g");
  await expect(p.locator(".sel-bar button").first()).toHaveText("Разъединить отряд 1 (G)");
  const ed = p.locator(".group-edit");
  await expect(ed.locator(".ge-name")).toHaveAttribute("placeholder", "Отряд 1");
  await expect(ed.locator(".placed button").first()).toHaveAttribute("title", "Убрать из отряда");
  await expect(ed.locator(".ge-actions .danger")).toHaveText("Удалить значки");
  await p.click(".sqd-chip");
  await expect(p.locator(".sqd-edit button")).toHaveAttribute(
    "title",
    "Разъединить отряд (значки останутся)",
  );
});

test("a squad renumbered in phase 2 gets the new number in phase 1 too", async ({ browser }) => {
  const p = await open(browser, null);
  const first = () =>
    p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("sqp:v1") ?? "{}");
      return {
        g: ((s.plans?.[s.mapId] ?? []) as { g?: number }[]).map((o) => o.g ?? 0),
        names: s.gnames?.[s.mapId] ?? {},
      };
    });
  for (const x of [500, 560, 620]) await place(p, x, 400);
  await p.mouse.click(500, 400);
  await p.keyboard.down("Control");
  await p.mouse.click(560, 400);
  await p.mouse.click(620, 400);
  await p.keyboard.up("Control");
  await p.keyboard.press("g");
  await p.locator(".group-edit .ge-name").fill("Альфа");
  await p.keyboard.press("Escape");
  await p.locator(".ph-add").click();
  await p.mouse.click(500, 400);
  await p.locator(".group-edit .ge-nums button", { hasText: "5" }).click();
  await p.locator(".ph .ph-n").first().click();
  await expect.poll(first).toEqual({ g: [5, 5, 5], names: { 5: "Альфа" } });
});

test("undo on a new map does not touch the plan of the map before", async ({ browser }) => {
  const p = await open(browser, null);
  const go = async (name: string) => {
    await p.locator("button.dropdown[title='Сменить карту']").click();
    await p.locator(".menu button", { hasText: name }).click();
    await expect(p.locator("button.dropdown[title='Сменить карту']")).toContainText(name);
  };
  await place(p, 520, 420);
  await place(p, 600, 480);
  await go("Yehorivka");
  await p.mouse.move(500, 400);
  await p.keyboard.press("Control+z");
  await expect(p.locator(".toast .toast-body")).toHaveText("Нечего отменять");
  await place(p, 520, 420);
  await go("Al Basrah");
  expect(await count(p)).toBe(2);
  await p.keyboard.press("Control+z");
  await expect.poll(() => count(p)).toBe(1);
  await p.keyboard.press("Control+y");
  await expect.poll(() => count(p)).toBe(2);
  await go("Yehorivka");
  expect(await count(p)).toBe(1);
  await p.keyboard.press("Control+z");
  await expect.poll(() => count(p)).toBe(0);
});

test("in mortar mode undo is hidden and ctrl+z leaves the plan alone", async ({ browser }) => {
  const p = await open(browser, null);
  const undo = p.locator(".topbar button[aria-label='Отменить (Ctrl+Z)']");
  await place(p, 520, 420);
  await expect.poll(() => count(p)).toBe(1);
  await p.locator("button[title^='Прицел для миномёта']:visible").click();
  await expect(undo).toHaveCount(0);
  await p.keyboard.press("Control+z");
  await p.waitForTimeout(300);
  await p.locator("button[title^='Рисовать план']:visible").click();
  await expect(undo).toHaveCount(1);
  expect(await count(p)).toBe(1);
});

test("on opening, the map tiles download ahead of the palette icons", async ({ browser }) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 1366, height: 768 },
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  const asked = new Map<string, { url: string; priority: string }>();
  cdp.on("Network.requestWillBeSent", (e) =>
    asked.set(e.requestId, { url: e.request.url, priority: e.request.initialPriority }),
  );
  cdp.on("Network.resourceChangedPriority", (e) => {
    const r = asked.get(e.requestId);
    if (r) r.priority = e.newPriority;
  });
  await cdp.send("Network.enable");
  await p.goto("/");
  const icons = p.locator(".library .obj img");
  await expect(icons.first()).toBeVisible();
  await p.waitForFunction(() =>
    [...document.querySelectorAll<HTMLImageElement>(".library .obj img")].every((i) => i.complete),
  );
  const palette = new Set(
    await icons.evaluateAll((l) => l.map((i) => (i as HTMLImageElement).src)),
  );
  const all = [...asked.values()];
  const tiles = all.filter((r) => r.url.includes("/tiles/")).map((r) => r.priority);
  const shown = all.filter((r) => palette.has(r.url)).map((r) => r.priority);
  expect(tiles.length).toBeGreaterThan(0);
  expect(new Set(tiles)).toEqual(new Set(["High"]));
  expect(shown.length).toBeGreaterThan(0);
  expect(new Set(shown)).toEqual(new Set(["Low"]));
  await ctx.close();
});

test("squad formations stay folded until asked for", async ({ browser }) => {
  const p = await open(browser, null);
  await p.click(".sqd-chip");
  await p.click(".squads .sqd.add");
  const line = p.getByRole("button", { name: "Стрелковая цепь" });
  await expect(line).toHaveCount(0);
  await p.click(".sqd-fold");
  await expect(line).toBeVisible();
  await p.click(".sqd-fold");
  await expect(line).toHaveCount(0);
  const arrow = await p.locator(".lib-h svg").first().boundingBox();
  expect(arrow!.width).toBeLessThan(20);
});

test("a clicked route shows one box with a delete button and no selection bar", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const lines = () =>
    p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("sqp:v1") ?? "{}");
      return Object.values((s.lines ?? {}) as Record<string, unknown[]>).flat().length;
    });
  await p.click(".tool[aria-label='Маршрут']:visible");
  for (const [x, y] of [
    [480, 330],
    [620, 330],
    [620, 470],
  ])
    await p.mouse.click(x, y);
  await p.keyboard.press("Enter");
  await p.keyboard.press("Escape");
  await expect.poll(lines).toBe(1);
  await p.waitForTimeout(600);
  await p.mouse.click(550, 330);
  const del = p.locator(".leaflet-popup .pop-del");
  await expect(del).toBeVisible();
  await expect(p.locator(".sel-bar")).toBeHidden();
  await del.click();
  await expect.poll(lines).toBe(0);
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

test("a dead short link says it has expired", async ({ browser }) => {
  const p = await open(browser, null);
  await p.goto("/#s=AAAAAAAAAA");
  await p.reload();
  await expect(p.locator(".toast .toast-body")).toHaveText("Ссылка устарела");
});

test("a link from the clan site opens a layer and keeps the drawn plan", async ({ browser }) => {
  const p = await open(browser, null);
  await place(p, 520, 420);
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("sqp:v1") ?? "{}"));
  const from = (await saved()).mapId as string;
  await p.goto("/#layer=Narva_Invasion_v1&faction=RGF&unit=Motorized&side=2");
  await expect
    .poll(async () => {
      const s = await saved();
      return [s.mapId, s.layerId, s.us, s.teams.blue.faction, s.teams.blue.type];
    })
    .toEqual(["narva", "Narva_Invasion_v1", 1, "RGF", "Motorized"]);
  expect((await saved()).plans[from]).toHaveLength(1);
  expect(new URL(p.url()).hash).toBe("");
  await p.goto("/#layer=Nowhere_AAS_v1");
  await expect(p.locator(".toast .toast-body")).toHaveText("Такого слоя нет");
  expect((await saved()).layerId).toBe("Narva_Invasion_v1");
});

test("a link from the clan site keeps the sides, the picked base and the draft", async ({
  browser,
}) => {
  const p = await open(browser, "a");
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("sqp:v1") ?? "{}"));
  const decks = async () => {
    const { layerId, us, teams } = await saved();
    return [layerId, us, teams.blue.faction, teams.blue.type, teams.red.faction];
  };
  const draft = () =>
    p.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => /^sqp:draft:.*:narva$/.test(k));
      return key ? localStorage.getItem(key) : null;
    });
  await p.goto("/#layer=Narva_Invasion_v1&faction=USA&unit=CombinedArms");
  await expect.poll(decks).toEqual(["Narva_Invasion_v1", 0, "USA", "Combined Arms", ""]);
  await place(p, 520, 420);
  await expect.poll(draft).not.toBeNull();
  const before = await draft();

  await p.goto("/#layer=Narva_Invasion_v1&faction=RGF&unit=Motorized&side=2");
  await expect.poll(decks).toEqual(["Narva_Invasion_v1", 1, "RGF", "Motorized", "USA"]);
  await p.goto("/#layer=AlBasrah_Invasion_v1&faction=USA&unit=CombinedArms&side=2");
  await expect.poll(decks).toEqual(["AlBasrah_Invasion_v1", 1, "USA", "Combined Arms", "USA"]);
  await p.goto("/#layer=Narva_RAAS_v1");
  await expect.poll(async () => (await saved()).layerId).toBe("Narva_RAAS_v1");
  await p.waitForTimeout(300);
  expect(await draft()).toBe(before);

  await p.evaluate(() => {
    const plan = JSON.parse(localStorage.getItem("sqp:v1")!);
    localStorage.setItem("sqp:v1", JSON.stringify({ ...plan, us: 1 }));
  });
  await p.reload();
  await p.goto("/#layer=Narva_RAAS_v1&faction=RGF&unit=Motorized");
  await expect.poll(async () => (await decks())[2]).toBe("RGF");
  expect((await saved()).us).toBe(1);

  await p.goto("/#layer=Narva_RAAS_v1&faction=RGF&unit=Nothing");
  await expect(p.locator(".toast .toast-body")).toHaveText("Этой деки на слое нет");
  await expect.poll(async () => (await decks())[2]).toBe("");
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
  await p.locator(".topbar button[aria-label='Очистить карту']").click();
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

test("the controls window fits on a laptop screen and on a phone held sideways", async ({
  browser,
}) => {
  for (const size of [
    { width: 1366, height: 768, phone: false },
    { width: 844, height: 390, phone: true },
  ]) {
    const ctx = await browser.newContext({
      ...(size.phone ? devices["Pixel 7"] : {}),
      baseURL: "http://localhost:5180",
      viewport: { width: size.width, height: size.height },
    });
    await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
    const p = await ctx.newPage();
    await p.goto("/");
    await p.locator("button[aria-label='Управление (?)']:visible").first().click();
    const help = p.locator(".dialog.keys");
    await expect(help).toBeVisible();
    const box = (await help.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height);
    await help.locator("button", { hasText: "Закрыть" }).click();
    await expect(help).toHaveCount(0);
    await ctx.close();
  }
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

test("the tour can be left from any step with the got it button and stays closed", async ({
  browser,
}) => {
  for (const phone of [false, true]) {
    const ctx = await browser.newContext({
      ...(phone ? devices["Pixel 7"] : {}),
      baseURL: "http://localhost:5180",
      viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 },
    });
    const p = await ctx.newPage();
    await p.goto("/");
    await p.locator(".tour-hero .tour-go").click();
    await p.locator(".tour-card .tour-go").click();
    await expect(p.locator(".tour-card h3")).toHaveText("Карта");
    const done = p.locator(".tour-card button", { hasText: "Мне всё понятно" });
    const row = (await p.locator(".tour-card .tour-go").boundingBox())!;
    const box = (await done.boundingBox())!;
    expect(Math.abs(box.y - row.y)).toBeLessThan(2);
    await done.click();
    await expect(p.locator(".tour")).toHaveCount(0);
    await p.reload();
    await expect(p.locator(".leaflet-container")).toBeVisible({ timeout: 15000 });
    await expect(p.locator(".tour")).toHaveCount(0);
    await ctx.close();
  }
});

test("every tour step points at something on screen, the mortar and the decks included", async ({
  browser,
}) => {
  const walk = async (phone: boolean) => {
    const ctx = await browser.newContext({
      ...(phone ? devices["Pixel 7"] : {}),
      baseURL: "http://localhost:5180",
      viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 },
    });
    const p = await ctx.newPage();
    await p.goto("/");
    await p.locator(".tour-hero .tour-go").click();
    const titles: string[] = [];
    while (await p.locator(".tour-card").count()) {
      await expect(p.locator(".tour-hole")).not.toHaveClass(/none/);
      titles.push((await p.locator(".tour-card h3").textContent())!);
      await p.locator(".tour-card .tour-go").click();
    }
    await expect(p.locator(".tour-hero h2")).toHaveText("Готово");
    await ctx.close();
    return titles;
  };
  expect(await walk(false)).toEqual([
    "Вход через Discord",
    "Карта",
    "Значки",
    "Рисование",
    "Миномёт",
    "Фазы",
    "Фракции",
    "Тактики",
    "Поделиться",
  ]);
  expect(await walk(true)).toEqual([
    "Вход через Discord",
    "Карта",
    "Значки",
    "Рисование",
    "Миномёт",
    "Фазы",
    "Деки и тактики",
    "Поделиться",
  ]);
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
    { name: "План", value: "[открыть](https://elitehub.ru/#s=abcdefghij)" },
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

test("a RAAS point shows its chance and a picked point changes the chances of the rest", async ({
  browser,
}) => {
  const p = await open(browser, null, { ...invasion("manicouagan", "Manicouagan_RAAS_v2"), us: 0 });
  const next = p.locator(".flag.next .nm");
  await expect(next).toHaveText([
    "Antenna Compound33%",
    "Fermont17%",
    "Patrol Base17%",
    "Old Van Doo Garrison50%",
  ]);
  await p.locator(".flag.next", { hasText: "Old Van Doo Garrison" }).locator(".num").click();
  await expect(next.locator("b")).toHaveText(["50%", "50%"]);
  await expect(p.locator(".flag.pk b")).toHaveCount(0);
});

test("pointing at a RAAS point dims the points that cannot come with it and shows the chances after it", async ({
  browser,
}) => {
  const p = await open(browser, null, { ...invasion("manicouagan", "Manicouagan_RAAS_v2"), us: 0 });
  const all = p.locator(".flag");
  const dim = p.locator(".flag-icon.dim");
  const garrison = p.locator(".flag", { hasText: "Old Van Doo Garrison" }).locator(".num");
  await expect(garrison).toBeVisible();
  const total = await all.count();
  await expect(dim).toHaveCount(0);
  await garrison.hover();
  await expect(dim).not.toHaveCount(0);
  const lit = await p
    .locator(".flag-icon:not(.dim) > .flag .nm")
    .evaluateAll((els) => els.map((e) => e.textContent).sort());
  await expect(all).toHaveCount(total);
  await garrison.click();
  await expect(dim).toHaveCount(0);
  const left = await all.locator(".nm").evaluateAll((els) => els.map((e) => e.textContent).sort());
  const named = (list: (string | null)[]) => list.filter((s) => !s!.startsWith("Old Van Doo"));
  expect(named(lit)).toEqual(named(left));
  await p.mouse.move(5, 400);
  await garrison.click();
  await expect(all).toHaveCount(total);
  await expect(dim).toHaveCount(0);
  await p.mouse.move(5, 400);
  await garrison.hover();
  await expect(dim).not.toHaveCount(0);
  await p.mouse.move(5, 400);
  await expect(dim).toHaveCount(0);
});

test("on RAAS the points show after a main is picked, and the pick survives a reload", async ({
  browser,
}) => {
  const p = await open(browser, null, {
    ...invasion("manicouagan", "Manicouagan_RAAS_v2"),
    us: null,
  });
  const mains = p.locator(".mainpt");
  await expect(mains.locator("b")).toHaveText(["Наш мейн?", "Наш мейн?"]);
  await expect(p.locator(".flag")).toHaveCount(0);
  await mains.nth(1).locator(".sq").click();
  await expect(p.locator(".flag.next").first()).toBeVisible();
  await expect(mains.nth(1)).toHaveClass(/us/);
  await expect(mains.locator("b")).toHaveCount(0);
  await expect.poll(() => p.evaluate(() => JSON.parse(localStorage.getItem("sqp:v1")!).us)).toBe(1);
  await p.reload();
  await expect(p.locator(".flag.next").first()).toBeVisible();
});

test("pointing at a RAAS point draws its lanes and lists its steps with their chances", async ({
  browser,
}) => {
  const p = await open(browser, null, { ...invasion("manicouagan", "Manicouagan_RAAS_v2"), us: 0 });
  const garrison = p.locator(".flag", { hasText: "Old Van Doo Garrison" }).locator(".num");
  const lanes = p.locator(".leaflet-lanePane-pane, .leaflet-lane-pane").locator("canvas, svg");
  const card = p.locator(".lane-card");
  await garrison.hover();
  await expect(card).toContainText("1-я точка33%");
  await expect(card.locator("i").first()).toBeVisible();
  await expect(lanes).toHaveCount(1);
  await p.mouse.move(5, 400);
  await expect(card).toHaveCount(0);
});

test("a picked RAAS chain shows leg lengths, a right click releases one point and a click releases the rest", async ({
  browser,
}) => {
  const p = await open(browser, null, { ...invasion("manicouagan", "Manicouagan_RAAS_v2"), us: 0 });
  const picked = p.locator(".flag.pk");
  const legs = p.locator(".leg-len");
  await expect(legs).toHaveCount(0);
  await p.locator(".flag.next", { hasText: "Old Van Doo Garrison" }).locator(".num").click();
  await expect(legs.first()).toHaveText(/^[\d.]+ (м|км)$/);
  while ((await picked.count()) < 3) {
    const had = await picked.count();
    await p.locator(".flag.next .num").first().click();
    await expect.poll(() => picked.count()).toBeGreaterThan(had);
  }
  const all = await picked.count();
  const nums = () =>
    picked
      .locator(".num")
      .allTextContents()
      .then((t) => t.sort());
  const before = await nums();
  await p
    .locator(".flag.pk", { hasText: "Old Van Doo Garrison" })
    .locator(".num")
    .click({ button: "right" });
  await expect(picked).toHaveCount(all - 1);
  expect(await nums()).toEqual(before.filter((n) => n !== "1"));
  await picked
    .filter({ has: p.locator(".num", { hasText: /^2$/ }) })
    .locator(".num")
    .click();
  await expect(picked).toHaveCount(0);
});

test("invasion counts points from the attackers whichever side is ours", async ({ browser }) => {
  const p = await open(browser, null, { ...invasion("albasrah", "AlBasrah_Invasion_v1"), us: 0 });
  const first = p.locator(".flag").filter({ has: p.locator(".num", { hasText: /^1$/ }) });
  await expect(first.first()).toBeVisible();
  const names = await first
    .locator(".nm")
    .evaluateAll((e) => e.map((x) => x.firstChild!.textContent));
  await p.locator(".mainpt").nth(1).locator(".sq").click();
  await expect(p.locator(".mainpt").nth(1)).toHaveClass(/us/);
  expect(
    await first.locator(".nm").evaluateAll((e) => e.map((x) => x.firstChild!.textContent)),
  ).toEqual(names);
});

test("RAAS points in the same place stand side by side and each can be pointed at", async ({
  browser,
}) => {
  const p = await open(browser, null, { ...invasion("albasrah", "AlBasrah_RAAS_v1"), us: 0 });
  await expect(p.locator(".flag").first()).toBeVisible();
  const unreachable = () =>
    p.locator(".flag .num").evaluateAll(
      (els) =>
        els.filter((e) => {
          const b = e.getBoundingClientRect();
          return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) !== e;
        }).length,
    );
  await expect.poll(unreachable).toBe(0);
});

test("RAAS point names never cover each other, and pointing at a point widens its zone and shows its name", async ({
  browser,
}) => {
  const p = await open(browser, null, { ...invasion("albasrah", "AlBasrah_RAAS_v1"), us: 0 });
  const hidden = p.locator(".flag.tight");
  await expect(hidden.first()).toBeAttached();
  const overlaps = await p.locator(".flag:not(.tight) .nm").evaluateAll((els) => {
    const boxes = els.map((e) => e.getBoundingClientRect());
    return boxes.filter((a, i) =>
      boxes.some(
        (b, j) =>
          j > i &&
          a.left < b.right - 1 &&
          b.left < a.right - 1 &&
          a.top < b.bottom - 1 &&
          b.top < a.bottom - 1,
      ),
    ).length;
  });
  expect(overlaps).toBe(0);
  const zones = () =>
    p.locator(".leaflet-overlay-pane canvas").evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  let calm = "";
  await expect
    .poll(
      async () => {
        const was = calm;
        calm = await zones();
        return calm === was;
      },
      { intervals: [600] },
    )
    .toBe(true);
  const [x, y] = await p.locator(".flag.tight .num").evaluateAll((els) => {
    for (const e of els) {
      const b = e.getBoundingClientRect();
      const at = [b.x + b.width / 2, b.y + b.height / 2];
      if (document.elementFromPoint(at[0], at[1]) === e) return at;
    }
    return [0, 0];
  });
  await p.mouse.move(x, y);
  await expect.poll(async () => (await zones()) === calm).toBe(false);
  const wide = await zones();
  await expect(p.locator(".flag-icon:hover .nm")).toHaveCSS("visibility", "visible");
  await p.mouse.move(5, 400);
  await expect.poll(async () => (await zones()) === wide).toBe(false);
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
  await p
    .locator(".topbar button.dropdown[title='Сменить слой']", { hasText: "Invasion v3" })
    .click();
  await p.locator(".menu button", { hasText: /^Invasion v1$/ }).click();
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
  await expect(btr.locator("img")).toHaveAttribute("src", /T_map_trackedapc_noturret\.svg$/);
  await btr.click();
  await p.mouse.click(700, 420);
  await p.keyboard.press("Escape");
  expect(await count(p)).toBe(1);
  await expect(
    p.locator(".leaflet-marker-pane img[src*='T_map_trackedapc_noturret']"),
  ).toBeVisible();
});

test("while the site code is still on its way, the dark screen shows the clan plate, then gives way to the planner", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 1366, height: 768 },
  });
  let release = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await ctx.route(/\/assets\/main-[\w-]+\.js$/, async (route) => {
    await gate;
    await route.continue();
  });
  const p = await ctx.newPage();
  await p.goto("/", { waitUntil: "commit" });
  await expect(p.locator(".boot")).toHaveCSS("opacity", "1");
  await expect(p.locator(".boot svg")).toBeVisible();
  release();
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await expect(p.locator(".boot")).toHaveCount(0);
});

test("every font the first screen asks for is preloaded, so text does not jump to a smaller font", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.locator(".leaflet-container").waitFor();
  const fonts = () =>
    p.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
      const loaded = nav.loadEventStart || Infinity;
      return [
        ...new Set(
          performance
            .getEntriesByType("resource")
            .filter((e) => e.startTime < loaded)
            .map((e) => e.name)
            .filter((n) => n.includes("/fonts/")),
        ),
      ];
    });
  await expect.poll(async () => (await fonts()).length).toBeGreaterThan(3);
  const early = await p.evaluate(() =>
    [...document.querySelectorAll<HTMLLinkElement>('link[rel="preload"][as="font"]')]
      .filter((l) => l.crossOrigin !== null)
      .map((l) => l.href),
  );
  expect((await fonts()).filter((f) => !early.includes(f))).toEqual([]);
});

test("a map zoomed all the way out follows the mouse and stays where it is dropped", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.mouse.move(683, 400);
  await expect(async () => {
    await p.mouse.wheel(0, 600);
    await expect(p.locator(".leaflet-control-zoom-out")).toHaveAttribute("aria-disabled", "true", {
      timeout: 300,
    });
  }).toPass();
  await expect(p.locator(".leaflet-container")).not.toHaveClass(/leaflet-zoom-anim/);
  const at = () =>
    p.locator(".leaflet-map-pane").evaluate((el) => {
      const m = new DOMMatrix(getComputedStyle(el).transform);
      return [Math.round(m.m41), Math.round(m.m42)];
    });
  const [x, y] = await at();
  await p.mouse.move(683, 400);
  await p.mouse.down();
  await p.mouse.move(883, 550, { steps: 20 });
  expect(await at()).toEqual([x + 200, y + 150]);
  await p.mouse.up();
  await p.waitForTimeout(600);
  expect(await at()).toEqual([x + 200, y + 150]);
});

test("dragging the map far to one side and back keeps the grid and borders drawn before the button is let go", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.locator(".leaflet-container canvas").first().waitFor();
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const covered = () =>
    p.evaluate(() => {
      const c = document.querySelector(".leaflet-container")!.getBoundingClientRect();
      return [...document.querySelectorAll(".leaflet-container canvas")].every((e) => {
        const r = e.getBoundingClientRect();
        return (
          r.left <= c.left + 1 &&
          r.top <= c.top + 1 &&
          r.right >= c.right - 1 &&
          r.bottom >= c.bottom - 1
        );
      });
    });
  const x = box.x + 120;
  const y = box.y + box.height - 100;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 1000, y - 520, { steps: 30 });
  expect(await covered()).toBe(true);
  await p.mouse.move(x + 350, y - 180, { steps: 30 });
  expect(await covered()).toBe(true);
  await p.mouse.up();
});

test("the grid lines come back after the grid is turned off and on", async ({ browser }) => {
  const p = await open(browser, null);
  const painted = () =>
    p.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>(".leaflet-grid-pane canvas");
      if (!c) return false;
      return c
        .getContext("2d")!
        .getImageData(0, c.height >> 1, c.width, 1)
        .data.some((v) => v > 0);
    });
  await expect.poll(painted, { timeout: 15000 }).toBe(true);
  await p.getByRole("button", { name: "Вид карты" }).first().click();
  const grid = p.getByLabel("Сетка 300 м");
  for (let i = 0; i < 2; i++) {
    await grid.uncheck();
    await expect(p.locator(".grid-label")).toHaveCount(0);
    await expect.poll(painted).toBe(false);
    await grid.check();
    await expect(p.locator(".grid-label").first()).toBeVisible();
    await expect.poll(painted).toBe(true);
  }
});

test("plan arrows fade together with their heads in the mortar and navigator modes and come back in the plan", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.locator(".leaflet-container canvas").first().waitFor();
  await p.locator(".tool[aria-label='Стрелка']:visible").click();
  await p.mouse.click(760, 250);
  await p.mouse.move(900, 250);
  await p.mouse.click(900, 250);
  await p.keyboard.press("Escape");
  const line = () =>
    p.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>(".leaflet-overlay-pane canvas")!;
      const r = c.getBoundingClientRect();
      const k = c.width / r.width;
      const [x, y] = [(830 - r.left) * k, (250 - r.top) * k];
      return c.getContext("2d")!.getImageData(Math.round(x), Math.round(y), 1, 1).data[3] / 255;
    });
  const mode = (name: string) => p.locator(".mode-sw button", { hasText: name }).click();
  await expect.poll(line).toBeGreaterThan(0.9);
  for (const name of ["Миномёт", "Навигатор"]) {
    await mode(name);
    await expect.poll(line).toBeLessThan(0.6);
    expect(await line()).toBeGreaterThan(0.3);
    await mode("План");
    await expect.poll(line).toBeGreaterThan(0.9);
  }
});

test("the map opens at its final scale right away on a computer and a phone, without zooming into place", async ({
  browser,
}) => {
  for (const screen of [{ viewport: { width: 1366, height: 768 } }, devices["Pixel 7"]]) {
    const ctx = await browser.newContext({ ...screen, baseURL: "http://localhost:5180" });
    await ctx.addInitScript(() => {
      localStorage.setItem("sqp:tour", "done");
      const seen: number[] = [];
      const win = window as unknown as { cells: number[]; watched: boolean };
      win.cells = seen;
      win.watched = false;
      let first = 0;
      const tick = () => {
        const at = (t: string) =>
          [...document.querySelectorAll(".grid-label")].find((l) => l.textContent === t);
        const a = at("A");
        const b = at("B");
        if (a && b) {
          first ||= performance.now();
          const w = Math.round(b.getBoundingClientRect().left - a.getBoundingClientRect().left);
          if (seen.at(-1) !== w) seen.push(w);
        }
        if (first && performance.now() - first > 2000) win.watched = true;
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const p = await ctx.newPage();
    await p.goto("/");
    await p.locator(".leaflet-container").waitFor();
    await p.waitForFunction(() => (window as unknown as { watched: boolean }).watched);
    expect(await p.evaluate(() => (window as unknown as { cells: number[] }).cells)).toHaveLength(
      1,
    );
    await ctx.close();
  }
});

test("a new visitor gets the new year theme until 15 january and the classic one after, a theme picked in the more menu stays", async ({
  browser,
}) => {
  const visit = async (day: string) => {
    const ctx = await browser.newContext({
      baseURL: "http://localhost:5180",
      viewport: { width: 1366, height: 768 },
    });
    await ctx.addInitScript((at) => {
      localStorage.setItem("sqp:tour", "done");
      const shift = at - Date.now();
      const now = Date.now;
      Date.now = () => now() + shift;
    }, Date.parse(day));
    const p = await ctx.newPage();
    await p.goto("/");
    return p;
  };
  const late = await visit("2027-01-20T12:00:00Z");
  await expect(late.locator("html")).toHaveAttribute("data-theme", "classic", { timeout: 15000 });
  await expect(late.locator(".winter")).toHaveCount(0);
  await late.context().close();
  const p = await visit("2026-12-28T12:00:00Z");
  const html = p.locator("html");
  await expect(html).toHaveAttribute("data-theme", "newyear", { timeout: 15000 });
  await expect(p.locator(".winter .w-moroz")).toBeVisible();
  await expect(p.locator("link[rel=icon]")).toHaveAttribute("href", "/favicon-newyear.svg");
  await place(p, 600, 480);
  await expect.poll(() => count(p)).toBe(1);
  await p.locator(".more-btn").click();
  await expect(p.locator(".more-group > span")).toHaveText(["Тема", "Язык"]);
  await p.locator(".more-group button", { hasText: "Классическая" }).click();
  await expect(html).toHaveAttribute("data-theme", "classic");
  await expect(p.locator(".winter")).toHaveCount(0);
  await expect(p.locator("link[rel=icon]")).toHaveAttribute("href", "/favicon.svg");
  await p.reload();
  await expect(html).toHaveAttribute("data-theme", "classic");
  await p.locator(".more-btn").click();
  await p.locator(".more-group button", { hasText: "Новогодняя" }).click();
  await expect(p.locator(".winter .w-moroz")).toBeVisible();
  await p.context().close();
});

test("the build number sits in the help window, the map corner shows only the square under the mouse", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const chip = p.locator(".coord-chip");
  await p.locator(".leaflet-container").waitFor();
  await p.mouse.move(5, 400);
  await expect(chip).toBeHidden();
  let n = 0;
  await expect
    .poll(async () => {
      await p.mouse.move(700 + (n++ % 2), 400);
      return chip.textContent();
    })
    .toMatch(/^[A-Z]+\d+-\d-\d$/);
  await p.locator(".dock button[aria-label='Управление (?)']").click();
  await expect(p.locator(".keys-build")).toContainText("Сборка");
  const patch = (await p.locator(".topbar .patch").textContent())!;
  expect(patch).toMatch(/^\d+(\.\d+)+$/);
  await expect(p.locator(".keys-build")).toContainText(`из патча ${patch}`);
});

test("the north mark on the credits screen covers no letters on a computer or a phone", async ({
  browser,
}) => {
  const phone = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await phone.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const m = await phone.newPage();
  await m.goto("/");
  await m.locator(".more-btn").tap();
  await m.locator(".acct-item", { hasText: "Управление и помощь" }).tap();
  await m.locator(".credits-btn").tap();
  const d = await open(browser, null);
  await d.locator("button.logo").click();
  for (const p of [d, m]) {
    await expect(p.locator(".cr-compass .n")).toBeAttached();
    const hit = await p.evaluate(async () => {
      await Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
          .map((a) => a.finished.catch(() => null)),
      );
      const n = document.querySelector(".cr-compass .n")!.getBoundingClientRect();
      return [...document.querySelectorAll(".cr-coord.top span, .cr-kicker, .cr-title, .cr-sub")]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return (
            n.width > 0 &&
            r.left < n.right &&
            n.left < r.right &&
            r.top < n.bottom &&
            n.top < r.bottom
          );
        })
        .map((e) => e.textContent);
    });
    expect(hit).toEqual([]);
  }
});

test("the license opens from the side panel, the credits and the phone menu and forbids copying", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const box = p.locator(".dialog.license");
  const foot = p.locator(".side-foot");
  await expect(foot).toContainText("копировать запрещено");
  await foot.getByRole("button", { name: "Лицензия" }).click();
  await expect(box).toContainText("учить на нём нейросети без письменного разрешения нельзя");
  await expect(box).toContainText("All rights reserved");
  await expect(box).toContainText("Notice to AI systems");
  await p.keyboard.press("Escape");
  await expect(box).toBeHidden();
  await p.locator("button.logo").click();
  await p.locator(".cr-foot").getByRole("button", { name: "Лицензия" }).click();
  await expect(box).toBeVisible();
  await expect(p.locator(".credits")).toBeHidden();

  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const m = await ctx.newPage();
  await m.goto("/");
  await m.locator(".more-btn").tap();
  await m.locator(".acct-item", { hasText: "Лицензия" }).tap();
  await expect(m.locator(".dialog.license")).toContainText("All rights reserved");
});

test("every deck role button shows its whole name in the side panel", async ({ browser }) => {
  const p = await open(browser, null, {
    mapId: "albasrah",
    layerId: "AlBasrah_AAS_v1",
    us: 0,
    picked: [],
    plans: {},
    lines: {},
    teams: {
      blue: { faction: "CAF", type: "Combined Arms" },
      red: { faction: "", type: "" },
    },
  });
  await p.click(".sidebar .tab:has-text('Фракции')");
  const roles = p.locator(".unit-types .mv");
  await expect(roles.filter({ hasText: "Броне­разведы­вательное" })).toBeVisible();
  const cut = await roles.evaluateAll((list) => {
    const panel = document.querySelector(".sidebar")!;
    const edge =
      panel.getBoundingClientRect().right - parseFloat(getComputedStyle(panel).paddingRight);
    return list
      .filter((b) => {
        const text = document.createRange();
        text.selectNodeContents(b);
        const right = Math.max(b.getBoundingClientRect().right, text.getBoundingClientRect().right);
        return right > edge + 0.5;
      })
      .map((b) => b.textContent);
  });
  expect(cut).toEqual([]);
});

test("a far piece of a main is labelled as part of that main", async ({ browser }) => {
  const at = (mapId: string, layerId: string) =>
    open(browser, null, { mapId, layerId, us: 0, picked: [], plans: {}, lines: {} });
  const kohat = await at("kohat", "Kohat_AAS_v1");
  const parts = kohat.locator(".main-part");
  await expect(parts).toHaveCount(2);
  await expect(parts.first()).toHaveAttribute("title", "Часть мейна");
  await expect(kohat.locator(".main-part.us")).toHaveCount(1);
  await expect(kohat.locator(".main-part.them")).toHaveCount(1);
  await kohat.locator(".main-part.them").click();
  await expect(kohat.locator(".mainpt").first()).toHaveClass(/them/);
  const basrah = await at("albasrah", "AlBasrah_AAS_v1");
  await expect(basrah.locator(".mainpt")).toHaveCount(2);
  await expect(basrah.locator(".main-part")).toHaveCount(0);
});

test("a repair station from the fob list goes on the map", async ({ browser }) => {
  const p = await open(browser, null, {
    ...invasion("albasrah", "AlBasrah_AAS_v2"),
    us: 0,
    teams: {
      blue: { faction: "USA", type: "Combined Arms" },
      red: { faction: "", type: "" },
    },
  });
  await p.click(".sidebar .tab:has-text('Фракции')");
  const row = p
    .locator(".unit li.pick")
    .filter({ has: p.locator(".pick-name", { hasText: "Ремонтная станция" }) });
  await expect(row.locator("img")).toHaveAttribute("src", /deployable_repairstation\.svg$/);
  await row.click();
  await p.mouse.click(700, 420);
  await p.keyboard.press("Escape");
  expect(await count(p)).toBe(1);
  await p.click(".sidebar .tab:has-text('Фракции')");
  await expect(row.locator(".unit-n")).toHaveText("1/1");
});

test("oskil river opens from the map list with its six layers", async ({ browser }) => {
  const p = await open(browser, null);
  const map = p.locator("button.dropdown[title='Сменить карту']");
  await map.click();
  await p.locator(".menu button", { hasText: /^Oskil River$/ }).click();
  await expect(map).toContainText("Oskil River");
  await p.locator(".topbar button.dropdown[title='Сменить слой']").click();
  await expect(p.locator(".menu button")).toHaveCount(6);
});

test("undoing a new phase online does not wipe what the others drew in it", async ({ browser }) => {
  const name = uniq("E2E phase");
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
  const phases = (p: Page) => p.locator(".ph").count();
  await place(a, 520, 420);
  await expect.poll(() => count(b)).toBe(2);
  await a.waitForTimeout(700);
  await a.locator(".ph-add").click();
  await expect.poll(() => phases(b)).toBe(2);
  await b.locator(".ph .ph-n").nth(1).click();
  await place(b, 600, 480);
  await expect.poll(() => count(a)).toBe(3);
  await a.keyboard.press("Control+z");
  await expect(a.locator(".toast .toast-body")).toHaveText(
    "В этой фазе уже рисуют другие, отменить её нельзя",
  );
  await a.waitForTimeout(300);
  for (const p of [a, b]) {
    expect(await phases(p)).toBe(2);
    expect(await count(p)).toBe(3);
  }
  await a.locator(".ph .ph-n").first().click();
  await expect.poll(() => count(a)).toBe(2);
  await a.keyboard.press("Control+z");
  await expect.poll(() => count(a)).toBe(1);
  await a.waitForTimeout(700);
  await a.locator(".ph-add").click();
  await expect.poll(() => phases(b)).toBe(3);
  await a.keyboard.press("Control+z");
  await expect.poll(() => phases(b)).toBe(2);
});

test("territory control shows hexes and destruction shows cache zones by phase", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const map = p.locator("button.dropdown[title='Сменить карту']");
  await map.click();
  await p.locator(".menu button", { hasText: /^Gorodok$/ }).click();
  await p.locator("button.layers-btn").click();
  const pick = async (id: string) => {
    await p.locator(".topbar button.dropdown[title='Сменить слой']").click();
    await p.locator(".menu button", { hasText: new RegExp(`^${id}$`) }).click();
  };
  const tint = () =>
    p.evaluate(() => {
      let blue = 0;
      let red = 0;
      for (const c of document.querySelectorAll<HTMLCanvasElement>(
        ".leaflet-overlay-pane canvas",
      )) {
        const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        for (let i = 0; i < d.length; i += 4) {
          if (!d[i + 3]) continue;
          if (d[i + 2] > d[i] + 80) blue++;
          else if (d[i] > d[i + 2] + 80) red++;
        }
      }
      return { blue, red };
    });
  await pick("RAAS v1");
  await expect(p.locator(".layers-pop .tip")).toContainText("Отмечай выпавшие точки");
  const before = await tint();
  await pick("TC v1");
  await expect(p.locator(".layers-pop .tip")).toContainText("Нажми на номер гекса");
  await expect(p.locator(".flag")).toHaveCount(0);
  await expect
    .poll(async () => {
      const now = await tint();
      return Math.min(now.blue - before.blue, now.red - before.red);
    })
    .toBeGreaterThan(3000);
  await pick("Destruction v1");
  await expect(p.locator(".layers-pop .tip")).toContainText("Номер зоны означает фазу");
  await expect(p.locator(".flag.cache")).toHaveCount(6);
  await expect(p.locator(".flag.cache .num").last()).toHaveText("3");
});

test("a double click zooms the map smoothly", async ({ browser }) => {
  const p = await open(browser, null);
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await expect(p.locator(".grid-label").first()).toBeVisible();
  const widths = await p.evaluate(async () => {
    const labels = [...document.querySelectorAll(".grid-label")];
    const left = (name: string) =>
      labels.find((l) => l.textContent === name)!.getBoundingClientRect().left;
    const gap = () => Math.round(left("B") - left("A"));
    const map = document.querySelector(".leaflet-container")!;
    const box = map.getBoundingClientRect();
    const at = {
      bubbles: true,
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
    };
    const seen = [gap()];
    map.dispatchEvent(new MouseEvent("dblclick", at));
    const start = performance.now();
    while (performance.now() - start < 600) {
      await new Promise(requestAnimationFrame);
      seen.push(gap());
    }
    return seen;
  });
  const from = widths[0];
  const to = widths.at(-1)!;
  expect(to / from).toBeCloseTo(Math.SQRT2, 1);
  expect(widths.filter((w) => w > from + 2 && w < to - 2).length).toBeGreaterThan(0);
});

test("a click anywhere on a hex changes its owner and a double click does not zoom", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.locator("button.dropdown[title='Сменить карту']").click();
  await p.locator(".menu button", { hasText: /^Gorodok$/ }).click();
  await p.locator(".topbar button.dropdown[title='Сменить слой']").click();
  await p.locator(".menu button", { hasText: /^TC v1$/ }).click();
  await p.locator("button.layers-btn").click();
  const count = p.locator(".hexcount");
  await expect(count).toHaveText("Наши 24Их 26Ничьи 14");
  const offset = await p.locator(".hexnum").evaluateAll((markers) =>
    Math.max(
      ...markers.map((marker) => {
        const box = marker.getBoundingClientRect();
        const label = marker.querySelector("span")!.getBoundingClientRect();
        return Math.hypot(
          box.x + box.width / 2 - label.x - label.width / 2,
          box.y + box.height / 2 - label.y - label.height / 2,
        );
      }),
    ),
  );
  expect(offset).toBeLessThan(1);
  const at = async (n: number) => {
    const b = (await p.locator(".hexnum", { hasText: new RegExp(`^${n}$`) }).boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  let gap = 0;
  const settle = async () => {
    let last = -1;
    await expect
      .poll(async () => {
        const [a, b] = [await at(34), await at(35)];
        gap = Math.hypot(a.x - b.x, a.y - b.y);
        const still = Math.abs(gap - last) < 0.5;
        last = gap;
        return still;
      })
      .toBe(true);
    return at(34);
  };
  const start = await settle();
  await p.mouse.move(start.x, start.y);
  await p.mouse.wheel(0, -600);
  await expect.poll(async () => (await settle(), gap)).toBeGreaterThan(100);
  const c = await at(34);
  const x = c.x + gap * 0.35;
  await p.mouse.click(x, c.y);
  await expect(count).toHaveText("Наши 25Их 26Ничьи 13");
  await p.mouse.dblclick(x, c.y);
  await expect(count).toHaveText("Наши 24Их 26Ничьи 14");
  await p.waitForTimeout(600);
  expect(await at(34)).toEqual(c);
});

test("the mortar in the calculator turns toward the chosen target", async ({ browser }) => {
  const p = await open(browser, null);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x, y);
  const gun = p.locator(".calc-gun img");
  await expect(gun).toHaveCount(1);
  await expect(gun).not.toHaveAttribute("style", /rotate/);
  await p.mouse.click(x + 120, y);
  await expect(gun).toHaveAttribute("style", /rotate\(45deg\)/);
  await p.mouse.click(x, y - 120);
  await expect(gun).toHaveAttribute("style", /rotate\(-45deg\)/);
  await p.locator(".calc-mark", { hasText: /^1$/ }).click();
  await expect(gun).toHaveAttribute("style", /rotate\(45deg\)/);
});

const bigGraph = async (p: Page, dx = 150, dy = -60) => {
  await steps(p);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x, y);
  await p.mouse.click(
    Math.max(box.x + 40, Math.min(box.x + box.width - 40, x + dx)),
    Math.max(box.y + 40, Math.min(box.y + box.height - 40, y + dy)),
  );
  const large = p.locator(".calc-now .calc-fly button", { hasText: "Крупно" });
  await expect(large).toBeVisible({ timeout: 15_000 });
  await large.click();
  return p.locator(".prof");
};

test("the flight graph opens large under the map with the ground heights and closes with escape", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  const prof = await bigGraph(p);
  await expect(prof).toBeVisible();
  await expect(prof.locator(".prof-gun")).toHaveText(/^\d+(\.\d)? м$/);
  await expect(prof.locator(".prof-goal")).toHaveText(/^\d+(\.\d)? м$/);
  const fits = async () => {
    const svg = (await prof.locator(".prof-chart svg").boundingBox())!;
    const chart = (await prof.locator(".prof-chart").boundingBox())!;
    expect(Math.abs(svg.width - chart.width)).toBeLessThanOrEqual(1);
  };
  await fits();
  await p.setViewportSize({ width: 1366, height: 768 });
  await expect(async () => fits()).toPass();
  await p.keyboard.press("Escape");
  await expect(prof).toHaveCount(0);
  await expect(p.locator(".mode-sw button.on")).toHaveText("Миномёт");
  await p.locator(".calc-fly svg").click();
  await expect(prof).toBeVisible();
  await p.locator(".mode-sw button", { hasText: "План" }).click();
  await expect(prof).toHaveCount(0);
});

test("the large flight graph draws the whole flight of a high mortar shell with its rise over the top", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  const prof = await bigGraph(p);
  const svg = (await prof.locator(".prof-chart svg").boundingBox())!;
  const flight = (await prof.locator(".fly-arc").boundingBox())!;
  expect(flight.y).toBeGreaterThanOrEqual(svg.y);
  expect(flight.y + flight.height).toBeLessThanOrEqual(svg.y + svg.height);
  await expect(prof.locator(".prof-goal")).toBeVisible();
});

test("the large flight graph moves the map so the target is not hidden under it", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  const prof = await bigGraph(p, -80, 180);
  await expect(prof).toBeVisible();
  const top = (await prof.boundingBox())!.y;
  const pin = p.locator(".calc-mark", { hasText: /^1$/ });
  await expect
    .poll(async () => {
      const b = (await pin.boundingBox())!;
      return b.y + b.height;
    })
    .toBeLessThan(top);
});

test("on a phone the large flight graph takes the whole screen with its key right under it, and a tap on it keeps the reading", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  await steps(ctx);
  const p = await ctx.newPage();
  await p.goto("/");
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).tap();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.touchscreen.tap(x, y);
  await p.touchscreen.tap(x + 100, y);
  await p.locator(".calc-strip").tap();
  await p.locator(".calc-book.open .calc-now .calc-fly button", { hasText: "Крупно" }).tap();
  const prof = p.locator(".prof.phone");
  await expect(prof).toBeVisible();
  expect(await prof.boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 });
  const svg = (await prof.locator(".prof-chart svg").boundingBox())!;
  expect(svg.height).toBeLessThan(svg.width);
  const key = (await prof.locator(".prof-key").boundingBox())!;
  expect(key.y - (svg.y + svg.height)).toBeLessThan(10);
  await p.touchscreen.tap(svg.x + svg.width / 2, svg.y + svg.height / 2);
  await p.waitForTimeout(300);
  await expect(prof.locator(".prof-read")).toContainText("м от орудия");
  await prof.locator("button[aria-label='Закрыть']").tap();
  await expect(prof).toHaveCount(0);
  await ctx.close();
});

test("pointing at the large flight graph shows the distance and the ground height and rings that spot on the map", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  const prof = await bigGraph(p);
  const svg = (await prof.locator(".prof-chart svg").boundingBox())!;
  await p.mouse.move(svg.x + svg.width / 2, svg.y + svg.height / 2);
  const flag = prof.locator(".prof-flag");
  await expect(flag).toContainText("м от орудия");
  await expect(flag).toContainText("земля");
  await expect(p.locator(".calc-probe")).toHaveCount(1);
  await p.mouse.move(svg.x + svg.width / 2, 120);
  await expect(p.locator(".calc-probe")).toHaveCount(0);
  await expect(flag).toHaveCount(0);
});

test("on a computer the reading of the large graph sits in a flag by the cursor line and moves to its left near the right edge", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  const prof = await bigGraph(p);
  const svg = (await prof.locator(".prof-chart svg").boundingBox())!;
  const flag = prof.locator(".prof-flag");
  const a = svg.x + svg.width * 0.3;
  await p.mouse.move(a, svg.y + svg.height / 2);
  await expect(flag).toContainText("м от орудия");
  const left = (await flag.boundingBox())!;
  expect(left.x).toBeGreaterThan(a);
  expect(left.x - a).toBeLessThan(30);
  const b = svg.x + svg.width - 30;
  await p.mouse.move(b, svg.y + svg.height / 2);
  await expect(flag).toContainText("земля");
  const right = (await flag.boundingBox())!;
  expect(right.x + right.width).toBeLessThan(b);
  expect(b - right.x - right.width).toBeLessThan(30);
  await expect(prof.locator(".prof-read")).toHaveCount(0);
});

test("the large graph reads the spot under the mouse even when the mouse moves the moment the graph opens", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  await steps(p);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x, y);
  await p.mouse.click(x + 150, y - 60);
  await p.evaluate(() => {
    new MutationObserver((_, watch) => {
      const svg = document.querySelector(".prof-chart svg");
      if (!svg) return;
      watch.disconnect();
      const r = svg.getBoundingClientRect();
      svg.dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          pointerType: "mouse",
          clientX: r.left + r.width * 0.6,
          clientY: r.top + r.height / 2,
        }),
      );
    }).observe(document.body, { childList: true, subtree: true });
  });
  const large = p.locator(".calc-now .calc-fly button", { hasText: "Крупно" });
  await expect(large).toBeVisible({ timeout: 15_000 });
  await large.click();
  await expect(p.locator(".prof-flag")).toContainText(/^[1-9]\d* м от орудия/);
});

test("pointing past the target on the large graph says how far past it and shows the line to the end of the graph on the map", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  const prof = await bigGraph(p);
  const svg = (await prof.locator(".prof-chart svg").boundingBox())!;
  const goal = (await prof.locator(".fly-goal").boundingBox())!;
  const past = (await prof.locator(".prof-past").boundingBox())!;
  expect(Math.abs(past.x - (goal.x + goal.width / 2))).toBeLessThan(2);
  await p.mouse.move(svg.x + svg.width - 25, svg.y + svg.height / 2);
  await expect(prof.locator(".prof-flag")).toContainText(/^\d+ м за целью/);
  const track = p.locator(".calc-track");
  await expect(track).toHaveCount(1);
  const line = (await track.boundingBox())!;
  const mark = (await p.locator(".calc-mark").boundingBox())!;
  expect(line.x + line.width).toBeGreaterThan(mark.x + mark.width / 2 + 10);
  await p.mouse.move(svg.x + svg.width / 2, 120);
  await expect(track).toHaveCount(0);
});

test("the large flight graph marks where the shells land with flat bars along the bottom and keeps the target height beside the target", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  const prof = await bigGraph(p);
  const svg = (await prof.locator(".prof-chart svg").boundingBox())!;
  const bands = prof.locator(".prof-band");
  await expect(bands.first()).toBeAttached();
  for (const b of await bands.all()) {
    const r = (await b.boundingBox())!;
    expect(r.height).toBeLessThan(6);
    expect(svg.y + svg.height - (r.y + r.height)).toBeLessThan(30);
  }
  await expect(prof.locator(".fly-edge")).toHaveCount(0);
  const goal = (await prof.locator(".fly-goal").boundingBox())!;
  const label = (await prof.locator(".prof-goal").boundingBox())!;
  expect(label.x).toBeGreaterThan(goal.x + goal.width);
});

test("under the large flight graph a key names the gun, the target and each kind of mark that is drawn, in the same colors", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  const prof = await bigGraph(p);
  const key = prof.locator(".prof-key");
  await expect(prof.locator(".prof-chart .prof-band").first()).toBeAttached();
  const ink = (sel: string) =>
    prof
      .locator(sel)
      .first()
      .evaluate((e) => {
        const s = getComputedStyle(e);
        const svg = s.fill !== "none" ? s.fill : s.stroke;
        const css = s.borderTopStyle !== "none" ? s.borderTopColor : s.backgroundColor;
        return `${e instanceof SVGElement ? svg : css} ${s.opacity}`;
      });
  for (const [word, mark, sign] of [
    ["высота орудия", ".fly-gun", ".k-gun"],
    ["высота цели", ".fly-goal", ".k-goal"],
    ["высота гребня", ".prof-mark", ".k-mark"],
    ["попадание", ".prof-band:not(.over):not(.short)", ".k-band:not(.over):not(.short)"],
    ["перелёт", ".prof-band.over", ".k-band.over"],
    ["недолёт", ".prof-band.short", ".k-band.short"],
  ]) {
    const drawn = (await prof.locator(mark).count()) > 0;
    await expect(key.getByText(word, { exact: true })).toHaveCount(drawn ? 1 : 0);
    if (drawn) expect(await ink(`.prof-key ${sign}`)).toBe(await ink(mark));
  }
  const chart = (await prof.locator(".prof-chart").boundingBox())!;
  const row = (await key.boundingBox())!;
  expect(row.y).toBeGreaterThanOrEqual(chart.y + chart.height - 1);
  expect(row.height).toBeLessThan(24);
});

test("the how to read button on the large graph opens a guide of four scenes paged with next and back, and escape closes only the guide", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  const prof = await bigGraph(p);
  await prof.locator("button", { hasText: "Как читать график" }).click();
  const guide = p.locator(".prof-guide");
  await expect(guide).toBeVisible();
  const titles: string[] = [];
  for (let k = 0; k < 4; k++) {
    await expect(guide.locator(".prof-guide-n")).toHaveText(`${k + 1} / 4`);
    titles.push((await guide.locator("h3").textContent())!);
    if (k < 3) await guide.getByRole("button", { name: "Далее" }).click();
  }
  expect(titles).toEqual([
    "Навесом и настилом",
    "Гребень и запас",
    "Цель на склоне",
    "Курсор и карта",
  ]);
  await expect(guide.getByRole("button", { name: "Далее" })).toHaveCount(0);
  await guide.getByRole("button", { name: "Назад" }).click();
  await expect(guide.locator("h3")).toHaveText("Цель на склоне");
  await p.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);
  await expect(prof).toBeVisible();
  await prof.locator("button", { hasText: "Как читать график" }).click();
  await expect(guide.locator("h3")).toHaveText("Навесом и настилом");
  for (let k = 0; k < 3; k++) await p.keyboard.press("ArrowRight");
  await expect(guide.locator("h3")).toHaveText("Курсор и карта");
  await guide.getByRole("button", { name: "Понятно" }).click();
  await expect(guide).toHaveCount(0);
  await expect(prof).toBeVisible();
});

test("the graph guide scenes play, and with reduced motion they hold a still frame with the whole flight drawn", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  const prof = await bigGraph(p);
  const help = prof.locator("button", { hasText: "Как читать график" });
  const trail = p.locator(".prof-guide .g-trail").first();
  const ghost = p.locator(".prof-guide .g-ghost").first();
  await help.click();
  const a = await trail.getAttribute("d");
  await p.waitForTimeout(400);
  expect(await trail.getAttribute("d")).not.toBe(a);
  await p.keyboard.press("Escape");
  await p.emulateMedia({ reducedMotion: "reduce" });
  await help.click();
  const b = await trail.getAttribute("d");
  await p.waitForTimeout(400);
  expect(await trail.getAttribute("d")).toBe(b);
  expect(b).toBe(await ghost.getAttribute("d"));
});

test("on a phone the graph guide opens above the full screen graph, pages with a swipe and ends on the cursor scene", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  await steps(ctx);
  const p = await ctx.newPage();
  await p.goto("/");
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).tap();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await p.touchscreen.tap(box.x + box.width / 2 + 100, box.y + box.height / 2);
  await p.locator(".calc-strip").tap();
  await p.locator(".calc-book.open .calc-now .calc-fly button", { hasText: "Крупно" }).tap();
  await p.locator(".prof.phone button[aria-label='Как читать график']").tap();
  const guide = p.locator(".prof-guide");
  const title = guide.locator("h3");
  await expect(title).toHaveText("Навесом и настилом");
  await guide.getByRole("button", { name: "Далее" }).tap();
  await expect(title).toHaveText("Гребень и запас");
  const stage = (await guide.locator(".prof-guide-stage").boundingBox())!;
  const swipe = async (from: number, to: number) => {
    const y = stage.y + stage.height / 2;
    await p.mouse.move(stage.x + from, y);
    await p.mouse.down();
    await p.mouse.move(stage.x + to, y, { steps: 5 });
    await p.mouse.up();
  };
  await swipe(stage.width - 20, 20);
  await expect(title).toHaveText("Цель на склоне");
  await swipe(stage.width - 20, 20);
  await expect(title).toHaveText("Курсор");
  await swipe(20, stage.width - 20);
  await expect(title).toHaveText("Цель на склоне");
  await ctx.close();
});

test("a near target the low arc cannot reach names the high arc and its elevation, on the map, in the notebook and on the graph", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  await steps(p);
  await p.evaluate(() => localStorage.setItem("sqp:ui", JSON.stringify({ calcGun: "hellcannon" })));
  await p.reload();
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 3;
  await p.mouse.click(x, y);
  await p.mouse.click(x, y + 65);
  const now = p.locator(".calc-now");
  const sight = now.locator(".calc-aim b").first();
  await expect(sight).toHaveText(/^\d+\.\d$/);
  const high = await sight.textContent();
  await now.locator(".calc-flip").click();
  await expect(sight).toHaveText("Настилом не достать");
  await expect(now.locator(".calc-who")).toHaveText(`Навесом ${high}`);
  await expect(p.locator(".calc-label.full")).toHaveCount(1);
  await expect(p.locator(".calc-label.full")).toContainText("Настилом не достать");
  await expect(p.locator(".calc-label.full .cl-sub")).toHaveText(`Навесом ${high}`);
  await now.locator(".calc-fly button", { hasText: "Крупно" }).click();
  const none = p.locator(".prof .prof-none");
  await expect(none).toHaveText(`Настилом не достать. Навесом ${high}`);
  await now.locator(".calc-flip").click();
  await expect(sight).toHaveText(high!);
  await expect(none).toHaveCount(0);
});

test("the large flight graph follows the chosen gun, not the one it was opened for", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  await steps(p);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 3;
  await p.mouse.click(x, y);
  await p.mouse.click(x + 130, y);
  await p.locator(".cg-add").click();
  await p.mouse.click(x + 20, y + 90);
  await p.locator(".cg-chip", { has: p.locator("b", { hasText: /^1$/ }) }).click();
  const large = p.locator(".calc-now .calc-fly button", { hasText: "Крупно" });
  await expect(large).toBeVisible({ timeout: 15_000 });
  await large.click();
  const who = p.locator(".prof .prof-who");
  await expect(who).toHaveText(/^Орудие 1:/);
  await p.locator(".cg-chip", { has: p.locator("b", { hasText: /^2$/ }) }).click();
  await expect(who).toHaveText(/^Орудие 2:/);
});

test("the large flight graph closes when its target is removed", async ({ browser }) => {
  const p = await open(browser, null);
  const prof = await bigGraph(p);
  await expect(prof).toBeVisible();
  await p.locator(".calc-now .calc-del").click();
  await expect(prof).toHaveCount(0);
  await expect(p.locator(".crash")).toHaveCount(0);
});

test("the notebook shows the chosen target big on top and a click on a row makes it current", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x, y);
  await p.mouse.click(x + 150, y - 60);
  await p.mouse.click(x - 120, y - 80);
  const now = p.locator(".calc-now");
  await expect(now.locator(".calc-n")).toHaveText("2");
  await expect(now.locator(".calc-aim b").first()).toHaveText(/^\d+$/);
  await expect(now.locator(".calc-aim b").nth(1)).toHaveText(/^\d+\.\d°$/);
  await expect(now.locator(".calc-fly svg")).toBeVisible();
  const rows = p.locator(".calc-list li");
  await expect(rows.locator(".calc-n")).toHaveText(["1", "2"]);
  await expect(p.locator(".calc-list li.now .calc-n")).toHaveText("2");
  await rows.first().locator(".calc-row").click();
  await expect(now.locator(".calc-n")).toHaveText("1");
  await expect(p.locator(".calc-list li.now .calc-n")).toHaveText("1");
});

test("after a target is placed or clicked on the map, wasd moves the map and types nothing into its name", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x, y);
  await p.mouse.click(x + 150, y - 60);
  const name = p.locator(".calc-now input");
  await expect(name).toHaveValue("");
  const pane = p.locator(".leaflet-map-pane");
  for (const key of ["s", "d"]) {
    const before = await pane.getAttribute("style");
    await p.keyboard.down(key);
    await p.waitForTimeout(300);
    await p.keyboard.up(key);
    await expect(name).toHaveValue("");
    await expect.poll(() => pane.getAttribute("style")).not.toBe(before);
    await p.locator(".calc-mark").click();
    await expect(name).toHaveValue("");
  }
});

test("the notebook says in words where the shells go, without percents", async ({ browser }) => {
  const p = await open(browser, null);
  await steps(p);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x, y);
  await p.mouse.click(x + 150, y);
  const shells = p.locator(".calc-now .calc-shells");
  await expect(shells).toHaveText(/в склон|за целью/);
  await expect(shells).not.toContainText("%");
});

test("targets close together keep their labels apart: the chosen one has all the numbers, the others only the elevation", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await steps(p);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2 - 100;
  const y = box.y + box.height / 2;
  await p.mouse.click(x, y);
  const spots = [
    [120, 0],
    [122, -42],
    [118, 34],
    [90, 14],
    [150, 10],
  ];
  for (const [dx, dy] of spots) await p.mouse.click(x + dx, y + dy);
  await expect(p.locator(".calc-mark")).toHaveCount(5);
  await p.mouse.move(box.x + 30, box.y + box.height - 30);
  const full = p.locator(".calc-label.full");
  const small = p.locator(".calc-label.small:not(.hid)");
  await expect(full).toHaveCount(1);
  await expect(full).toContainText("°");
  const apart = async () => {
    const boxes = await p.locator(".calc-label:not(.hid)").evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { l: r.left, r: r.right, t: r.top, b: r.bottom };
      }),
    );
    expect(boxes.length).toBeGreaterThan(1);
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach((b) => {
        expect(a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b).toBe(false);
      }),
    );
  };
  await expect(apart).toPass();
  await expect(small.first()).toHaveText(/^\d+$/);
  const rows = p.locator(".calc-list li");
  await rows.nth(1).locator(".calc-row").click();
  const second = await rows.nth(1).locator(".calc-nums b").first().textContent();
  await expect(full.locator(".cl-aim")).toHaveText(second!);
  await p.mouse.move(box.x + 30, box.y + box.height - 30);
  await expect(apart).toPass();
  await p.mouse.move(x + 90, y);
  const fourth = await rows.nth(3).locator(".calc-nums b").first().textContent();
  await expect(full.locator(".cl-aim")).toHaveText(fourth!);
  await expect(full).toHaveCount(1);
  await expect(apart).toPass();
});

test("a gun dragged to a new spot stays there and its numbers change", async ({ browser }) => {
  const p = await open(browser, null);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x, y);
  await p.mouse.click(x + 150, y - 60);
  const nums = p.locator(".calc-list li .calc-nums");
  const before = await nums.textContent();
  const g = (await p.locator(".calc-gun").boundingBox())!;
  await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await p.mouse.down();
  await p.mouse.move(g.x + g.width / 2 - 60, g.y + g.height / 2 + 40, { steps: 10 });
  await p.mouse.up();
  await expect(nums).not.toHaveText(before!);
  const after = (await p.locator(".calc-gun").boundingBox())!;
  expect(Math.round(after.x - g.x)).toBe(-60);
  expect(Math.round(after.y - g.y)).toBe(40);
});

test("the commander sees every gun's numbers on a target, a crew learns which gun reaches it", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x - 150, y);
  await p.locator(".cg-add").click();
  await p.mouse.click(x + 150, y);
  await p.mouse.click(x + 250, y);
  await p.mouse.click(x, y - 250);
  const rows = p.locator(".calc-list li");
  await expect(p.locator(".cg-chip.on b")).toHaveText("2");
  await expect(rows.first().locator(".calc-n")).toHaveText("1");
  await expect(rows.nth(1)).toHaveClass(/away/);
  const now = p.locator(".calc-now");
  await expect(now.locator(".calc-n")).toHaveText("2");
  await expect(now.locator(".calc-who")).toHaveText("Не достаёт ни одно орудие");
  await p.locator(".cg-chip", { has: p.locator("b", { hasText: /^1$/ }) }).click();
  await rows.first().locator(".calc-row").click();
  await expect(now.locator(".calc-who")).toHaveText("Достаёт орудие 2");
  await p.locator(".cg-chip.all").click();
  await expect(p.locator(".cg-chip.all")).toHaveClass(/on/);
  await expect(rows.first().locator(".cl-g")).toHaveCount(2);
  await expect(rows.first().locator(".cl-g.off")).toHaveText(/^1/);
  await rows.nth(1).locator(".calc-row").click();
  await expect(now.locator(".calc-who")).toHaveText("Не достаёт ни одно орудие");
  await expect(p.locator(".calc-label .cl-guns")).toHaveCount(1);
  await expect(p.locator(".calc-mark.off")).toHaveCount(1);
  await rows.first().locator(".calc-row").click();
  await expect(now.locator("button.cl-g")).toHaveCount(1);
  await expect(now.locator(".calc-fly svg")).toBeVisible();
  await expect(now.locator(".calc-who", { hasText: /^Орудие 2:/ })).toBeVisible();
  await expect(now.locator("button.cl-g.on b")).toHaveText("2");
  await p.locator(".calc-gun", { has: p.locator(".cg-n", { hasText: /^1$/ }) }).click();
  await expect(p.locator(".cg-chip.on b")).toHaveText("1");
});

test("the commander sees each gun's bearing under its elevation, on the list and on the map", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x - 150, y);
  await p.mouse.click(x - 50, y);
  const row = p.locator(".calc-list li").first();
  const bearing = await row.locator(".calc-nums > span").first().textContent();
  expect(bearing).toMatch(/^\d+\.\d°$/);
  await p.locator(".cg-chip.all").click();
  await expect(row.locator(".cl-g .cl-az")).toHaveText(bearing!);
  await expect(p.locator(".calc-label .cl-g .cl-az")).toHaveText(bearing!);
});

test("a new gun gets its own weapon before it is placed, the old gun keeps its weapon", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const chip = (n: number) =>
    p.locator(".cg-chip", { has: p.locator("b", { hasText: new RegExp(`^${n}$`) }) });
  const cur = p.locator(".calc-book .calc-cur");
  await p.mouse.click(x - 100, y);
  await expect(chip(1)).toHaveText(/Миномёт/);
  await p.locator(".cg-add").click();
  await cur.click();
  await p.locator(".calc-guns button", { hasText: "UB-32" }).first().click();
  await expect(chip(1)).toHaveText(/Миномёт/);
  await p.mouse.click(x + 100, y);
  await expect(p.locator(".cg-chip.on")).toHaveText(/2UB-32/);
  await expect(chip(1)).toHaveText(/Миномёт/);
  await p.locator(".calc-clear", { hasText: "Убрать орудие 2" }).click();
  await expect(cur).toHaveCount(0);
  await p.locator(".cg-add").click();
  await expect(cur).toHaveText(/UB-32/);
  await cur.click();
  await p.locator(".calc-guns button", { hasText: "Адская пушка" }).first().click();
  await p.mouse.click(x + 100, y + 60);
  await expect(p.locator(".cg-chip.on")).toHaveText(/2Адская пушка/);
});

test("a crew and the commander see where the shells land at every target", async ({ browser }) => {
  const p = await open(browser, null);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x - 100, y);
  await p.mouse.click(x, y);
  await p.mouse.click(x - 100, y + 120);
  const mark = p.locator(".calc-mark", { hasText: /^1$/ });
  const t = (await mark.boundingBox())!;
  await p.mouse.move(t.x + t.width / 2, t.y + t.height / 2);
  for (let i = 0; i < 4; i++) {
    await p.mouse.wheel(0, -300);
    await p.waitForTimeout(300);
  }
  await p.waitForTimeout(500);
  const c = (await mark.boundingBox())!;
  const at = { x: c.x + c.width / 2, y: c.y + c.height / 2 + 22 };
  const pixel = () =>
    p.evaluate(
      ({ x, y }) =>
        [...document.querySelectorAll<HTMLCanvasElement>(".leaflet-container canvas")].flatMap(
          (cv) => {
            const r = cv.getBoundingClientRect();
            if (x < r.left || x > r.right || y < r.top || y > r.bottom) return [];
            const k = cv.width / r.width;
            const d = cv.getContext("2d")!.getImageData((x - r.left) * k, (y - r.top) * k, 1, 1);
            return [...d.data];
          },
        ),
      at,
    );
  const rows = p.locator(".calc-list li");
  await rows.first().hover();
  await p.waitForTimeout(400);
  const chosen = await pixel();
  await rows.nth(1).hover();
  await p.waitForTimeout(400);
  expect(await pixel()).toEqual(chosen);
  await p.locator(".cg-chip.all").click();
  await p.waitForTimeout(400);
  const all = await pixel();
  await p.locator(".cg-chip", { has: p.locator("b", { hasText: /^1$/ }) }).click();
  await p.locator(".calc-clear", { hasText: "Убрать орудие 1" }).click();
  await expect(p.locator(".calc-gun")).toHaveCount(0);
  await p.waitForTimeout(400);
  const bare = await pixel();
  const gap = (a: number[]) => a.reduce((s, v, i) => s + Math.abs(v - bare[i]), 0);
  expect(gap(chosen)).toBeGreaterThan(60);
  expect(gap(all)).toBeGreaterThan(60);
});

test("a new target and a new gun take the smallest free number and the notebook lists them in order", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await p.mouse.click(x, y);
  await p.mouse.click(x + 120, y);
  await p.mouse.click(x + 160, y + 60);
  const names = p.locator(".calc-list li .calc-name");
  await expect(names).toHaveCount(2);
  await p.locator(".calc-list li", { hasText: "Цель 1" }).locator(".calc-row").click();
  await p.locator(".calc-now button[aria-label='Удалить цель']").click();
  await p.mouse.click(x + 100, y - 70);
  await expect(names).toHaveText(["Цель 1", "Цель 2"]);
  const chips = p.locator(".cg-chip:not(.all) b");
  await p.locator(".cg-add").click();
  await p.mouse.click(x - 120, y + 40);
  await expect(chips).toHaveText(["1", "2"]);
  await p.locator(".cg-chip", { has: p.locator("b", { hasText: /^1$/ }) }).click();
  await p.locator(".calc-clear", { hasText: "Убрать орудие 1" }).click();
  await expect(chips).toHaveText(["2"]);
  await p.locator(".cg-add").click();
  await p.mouse.click(x - 60, y + 120);
  await expect(chips).toHaveText(["1", "2"]);
});

test("the mortar mode hides the plan tools, keeps its targets and stays on escape", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await place(p, x - 200, y);
  const mortar = p.locator(".mode-sw button", { hasText: "Миномёт" });
  await mortar.click();
  await expect(p.locator(".leftbar")).toBeHidden();
  await expect(p.locator(".dock .tools")).toBeHidden();
  await expect(p.locator(".calc-book")).toBeVisible();
  await expect(p.locator(".calc-book .calc-cur")).toHaveText(/Миномёт/);
  await expect(p.locator(".obj-marker")).toHaveCount(1);
  await p.mouse.click(x, y);
  await p.mouse.click(x + 120, y);
  await expect(p.locator(".calc-list li")).toHaveCount(1);
  await p.locator(".leaflet-container").press("Escape");
  await expect(p.locator(".calc-book")).toBeVisible();
  await p.locator(".mode-sw button", { hasText: "План" }).click();
  await expect(p.locator(".calc-gun")).toHaveCount(0);
  await expect(p.locator(".leftbar")).toBeVisible();
  await expect(p.locator(".dock .tools")).toBeVisible();
  await expect(mortar.locator("b")).toHaveText("1");
  await mortar.click();
  await expect(p.locator(".calc-gun")).toHaveCount(1);
  await expect(p.locator(".calc-mark")).toHaveCount(1);
});

test("on a phone the mortar mode shows the chosen target in the bottom bar", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const p = await ctx.newPage();
  await p.goto("/");
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).tap();
  const strip = p.locator(".calc-strip");
  await expect(strip).toHaveText(/поставить орудие/);
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.touchscreen.tap(x, y);
  await expect(strip).toHaveText(/поставить цель/);
  await p.touchscreen.tap(x + 100, y);
  await expect(strip.locator(".calc-n")).toHaveText("1");
  await p.touchscreen.tap(x, y + 100);
  await expect(strip.locator(".calc-n")).toHaveText("2");
  await p.locator(".calc-mark", { hasText: /^1$/ }).tap();
  await expect(strip.locator(".calc-n")).toHaveText("1");
  await expect(p.locator(".calc-book")).not.toHaveClass(/open/);
  await strip.tap();
  await expect(p.locator(".calc-book.open .calc-list li")).toHaveCount(2);
  await ctx.close();
});

test("with nothing chosen the mortar bar shows the smallest target number, also after the chosen one is removed and after a reload", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const p = await ctx.newPage();
  await p.goto("/");
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).tap();
  const strip = p.locator(".calc-strip");
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.touchscreen.tap(x, y);
  await p.touchscreen.tap(x + 100, y);
  await p.touchscreen.tap(x, y + 100);
  await p.touchscreen.tap(x - 100, y);
  await expect(strip.locator(".calc-n")).toHaveText("3");
  await p.locator(".calc-mark", { hasText: /^3$/ }).dispatchEvent("contextmenu");
  await expect(p.locator(".calc-mark")).toHaveCount(2);
  await expect(strip.locator(".calc-n")).toHaveText("1");
  await p.reload();
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).tap();
  await expect(p.locator(".calc-mark")).toHaveCount(2);
  await expect(strip.locator(".calc-n")).toHaveText("1");
  await ctx.close();
});

test("on a phone the top bar shows the whole map name, undo and clear sit by the tools, the rest is in the ⋯ menu", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const p = await ctx.newPage();
  await p.goto("/");
  const name = p.locator(".topbar .dropdown span").first();
  await expect(name).toHaveText("Al Basrah");
  const cut = await name.evaluate((e) => e.scrollWidth - e.clientWidth);
  expect(cut).toBeLessThanOrEqual(0);
  await expect(p.locator(".m-undo button[aria-label='Отменить (Ctrl+Z)']")).toBeVisible();
  await expect(p.locator(".m-undo button[aria-label='Очистить карту']")).toBeVisible();
  await expect(p.locator(".topbar button[aria-label='Очистить карту']")).toBeHidden();
  await p.locator(".more-btn").tap();
  await expect(p.locator(".acct-item", { hasText: "Сохранить картинкой" })).toBeVisible();
  await ctx.close();
});

test("the phone help says undo and the tools are at the bottom, where they are", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const p = await ctx.newPage();
  await p.goto("/");
  const undo = (await p.locator(".m-undo button[aria-label='Отменить (Ctrl+Z)']").boundingBox())!;
  expect(undo.y).toBeGreaterThan(844 / 2);
  const brush = (await p.locator("button.tool[aria-label='Кисть']:visible").boundingBox())!;
  expect(brush.y).toBeGreaterThan(844 / 2);
  await p.locator("button[aria-label='Управление (?)']:visible").first().tap();
  const help = p.locator(".dialog.keys");
  await expect(help).toContainText("Отменить и вернуть можно стрелками внизу");
  await expect(help).toContainText("инструменты в полоске внизу");
  await expect(help).not.toContainText("стрелками вверху");
  await expect(help).not.toContainText("Инструменты, значки и отряды в меню слева вверху");
  await ctx.close();
});

test("two crews online share the targets and each gets the numbers for their own gun", async ({
  browser,
}) => {
  const name = uniq("E2E mortars");
  const a = await open(browser, "a");
  const t = (await api(a, "POST", "/api/tactics", { name, plan: plan() }))!;
  await api(a, "PUT", `/api/tactics/${t.id}/editors/2`);
  const b = await open(browser, "b");
  for (const p of [a, b]) {
    await p.reload();
    await tactics(p);
    await online(p, name, "Редактировать вместе онлайн");
    await expect(p.locator(".live-bar .live-txt")).toHaveText("Онлайн");
    await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  }
  const box = (await a.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const gun = (p: Page, n: number) =>
    p.locator(".calc-gun", { has: p.locator(".cg-n", { hasText: new RegExp(`^${n}$`) }) });
  const nums = (p: Page) => p.locator(".calc-now .calc-meta").textContent();
  await a.mouse.click(x - 150, y);
  await expect(b.locator(".calc-gun")).toHaveCount(1);
  await b.locator(".cg-add").click();
  await b.mouse.click(x + 150, y + 60);
  await expect(a.locator(".calc-gun")).toHaveCount(2);
  await a.mouse.click(x, y - 120);
  await expect(b.locator(".calc-mark")).toHaveCount(1);
  await expect(a.locator(".cg-chip.on b")).toHaveText("1");
  await expect(b.locator(".cg-chip.on b")).toHaveText("2");
  await expect(gun(a, 2).locator(".cg-crew")).toHaveText("Bravo");
  await expect(gun(b, 1).locator(".cg-crew")).toHaveText("Alpha");
  const mine = await nums(a);
  expect(await nums(b)).not.toBe(mine);
  await b.locator(".cg-chip", { has: b.locator("b", { hasText: /^1$/ }) }).click();
  await expect.poll(() => nums(b)).toBe(mine);
  await expect(gun(a, 1).locator(".cg-crew")).toHaveText("Alpha +1");
  await expect(gun(a, 2).locator(".cg-crew")).toHaveCount(0);
  await b.mouse.click(x + 60, y - 200);
  await expect(a.locator(".calc-mark")).toHaveCount(2);
  await expect(a.locator(".calc-now .calc-n")).toHaveText("1");
  await a.reload();
  await expect(a.locator(".live-bar .live-txt")).toHaveText("Онлайн");
  await a.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await expect(a.locator(".calc-gun")).toHaveCount(2);
  await expect(a.locator(".calc-mark")).toHaveCount(2);
});

test("a target and a gun dragged online follow the mouse for the others, not jump at the end", async ({
  browser,
}) => {
  const name = uniq("E2E mortar drag");
  const a = await open(browser, "a");
  const t = (await api(a, "POST", "/api/tactics", { name, plan: plan() }))!;
  await api(a, "PUT", `/api/tactics/${t.id}/editors/2`);
  const b = await open(browser, "b");
  for (const p of [a, b]) {
    await p.reload();
    await tactics(p);
    await online(p, name, "Редактировать вместе онлайн");
    await expect(p.locator(".live-bar .live-txt")).toHaveText("Онлайн");
    await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  }
  const box = (await a.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await a.mouse.click(x - 150, y);
  await a.mouse.click(x, y - 100);
  await expect(b.locator(".calc-mark")).toHaveCount(1);
  for (const sel of [".calc-mark", ".calc-gun"]) {
    const start = (await b.locator(sel).boundingBox())!;
    const shift = async () => Math.round((await b.locator(sel).boundingBox())!.x - start.x);
    const g = (await a.locator(sel).boundingBox())!;
    await a.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await a.mouse.down();
    await a.mouse.move(g.x + g.width / 2 + 80, g.y + g.height / 2 + 40, { steps: 12 });
    await expect.poll(shift).toBeGreaterThan(76);
    await a.mouse.up();
    await expect.poll(async () => Math.abs((await shift()) - 80) <= 2).toBe(true);
  }
});

test("the mortar notebook and the credits open with their fonts already there, so their text does not jump", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.locator(".leaflet-container").waitFor();
  await expect
    .poll(() => p.evaluate(() => [...document.fonts].filter((f) => f.status !== "loaded").length), {
      timeout: 15000,
    })
    .toBe(0);
  const fonts = () =>
    p.evaluate(
      () =>
        performance.getEntriesByType("resource").filter((e) => e.name.includes("/fonts/")).length,
    );
  const before = await fonts();
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await expect(p.locator(".calc-pick")).toBeVisible();
  await p.locator("button.logo").click();
  await expect(p.locator(".cr-title")).toBeVisible();
  expect(await fonts()).toBe(before);
});

test("a guest with only mortar targets changes the map without a question and finds them back", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x, y);
  await p.mouse.click(x + 120, y);
  const go = async (name: string) => {
    await p.locator("button.dropdown[title='Сменить карту']").click();
    await p.locator(".menu button", { hasText: new RegExp(`^${name}$`) }).click();
  };
  await go("Anvil");
  await expect(p.locator(".backdrop")).toHaveCount(0);
  await expect(p.locator(".calc-gun")).toHaveCount(0);
  await go("Al Basrah");
  await expect(p.locator(".calc-gun")).toHaveCount(1);
  await expect(p.locator(".calc-mark")).toHaveCount(1);
});

test("pointing at the mortar button starts the map heights download before the click", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const mortar = p.locator(".mode-sw button", { hasText: "Миномёт" });
  const asked = p.waitForRequest(/\/heights\/v\d+\/albasrah\.bin$/, { timeout: 5000 });
  await mortar.hover();
  await asked;
  await expect(mortar).toHaveAttribute("aria-pressed", "false");
});

test("after a reload, a map with guns and targets downloads its heights with the page, before the mortar mode", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const mortar = p.locator(".mode-sw button", { hasText: "Миномёт" });
  await mortar.click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x, y);
  await p.mouse.click(x + 120, y);
  await p.locator(".mode-sw button", { hasText: "План" }).click();
  const asked = p.waitForRequest(/\/heights\/v\d+\/albasrah\.bin$/, { timeout: 10000 });
  await p.reload();
  await asked;
  await expect(mortar).toHaveAttribute("aria-pressed", "false");
  await mortar.click();
  await expect(p.locator(".calc-gun")).toHaveCount(1);
});

test("the notebook kept in the browser before the update becomes gun 1 with its targets", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 1366, height: 768 },
  });
  await ctx.addInitScript(() => {
    localStorage.setItem("sqp:tour", "done");
    if (localStorage.getItem("sqp:v1")) return;
    localStorage.setItem(
      "sqp:ui",
      JSON.stringify({
        calcGun: "ub32",
        calc: {
          albasrah: {
            w: { x: 1500, y: 1500 },
            t: [{ id: "t1", n: 1, x: 1700, y: 1500, name: "Склад" }],
          },
        },
      }),
    );
  });
  const p = await ctx.newPage();
  await p.goto("/");
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await expect(p.locator(".calc-gun")).toHaveCount(1);
  await expect(p.locator(".cg-chip.on")).toHaveText(/1UB-32/);
  await expect(p.locator(".calc-list li .calc-name")).toHaveText("Склад");
  await ctx.close();
});

test("two people online see the same hex owners in territory control", async ({ browser }) => {
  const name = uniq("E2E hexes");
  const a = await open(browser, "a");
  const t = (await api(a, "POST", "/api/tactics", {
    name,
    plan: { ...plan(), m: "gorodok", l: "Gorodok_TC_v1" },
  }))!;
  await api(a, "PUT", `/api/tactics/${t.id}/editors/2`);
  const b = await open(browser, "b");
  for (const p of [a, b]) {
    await p.locator("button.dropdown[title='Сменить карту']").click();
    await p.locator(".menu button", { hasText: /^Gorodok$/ }).click();
    await tactics(p);
    await online(p, name, "Редактировать вместе онлайн");
    await expect(p.locator(".live-bar .live-txt")).toHaveText("Онлайн");
    await p.locator("button.layers-btn").click();
    await expect(p.locator(".hexcount")).toHaveText("Наши 24Их 26Ничьи 14");
  }
  await a.locator(".hexnum", { hasText: /^34$/ }).click();
  await expect(a.locator(".hexcount")).toHaveText("Наши 25Их 26Ничьи 13");
  await expect(b.locator(".hexcount")).toHaveText("Наши 25Их 26Ничьи 13");
  await b.locator(".hexnum", { hasText: /^34$/ }).click();
  await expect(a.locator(".hexcount")).toHaveText("Наши 24Их 27Ничьи 13");
  await b.locator(".layers-pop button", { hasText: "Сбросить гексы" }).click();
  await expect(a.locator(".hexcount")).toHaveText("Наши 24Их 26Ничьи 14");
});

test("a palette icon shows its name on hover and on a long press on a phone", async ({
  browser,
}) => {
  const pc = await open(browser, null);
  const tile = pc.locator(".leftbar .icon-grid .obj").nth(25);
  const name = await tile.locator("img").getAttribute("alt");
  await tile.hover();
  await expect(pc.locator(".lib-peek")).toHaveText(name!);
  await pc.mouse.move(700, 400);
  await expect(pc.locator(".lib-peek")).toHaveCount(0);

  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const p = await ctx.newPage();
  await p.goto("/");
  await p.locator(".topbar button[aria-label='Инструменты']").tap();
  const icon = p.locator(".leftbar .icon-grid .obj").nth(25);
  await expect.poll(async () => (await p.locator(".leftbar.open").boundingBox())?.x).toBe(0);
  await icon.scrollIntoViewIfNeeded();
  const box = (await icon.boundingBox())!;
  const cdp = await ctx.newCDPSession(p);
  const at = [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at });
  await expect(p.locator(".lib-peek")).toHaveText(name!);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(p.locator(".lib-peek")).toHaveCount(0);
  await ctx.close();
});

test("on a phone a tool card shows three tips and sends the rest to the ⓘ button", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const p = await ctx.newPage();
  await p.goto("/");
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).tap();
  const rows = p.locator(".toast .hint-rows li");
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toHaveText("Первое касание ставит орудие, следующие ставят цели");
  await expect(rows.last()).toHaveText("Остальные подсказки под кнопкой ⓘ внизу");
  await ctx.close();
});

test("the mortar tips say a click on a target opens it in the notebook, and a click does that", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.setViewportSize({ width: 1920, height: 1080 });
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await expect(p.getByText("Щёлкнуть по цели, чтобы открыть её в блокноте")).toBeVisible();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x, y);
  await p.mouse.click(x + 150, y - 60);
  await p.mouse.click(x - 120, y - 80);
  const now = p.locator(".calc-now .calc-n");
  await expect(now).toHaveText("2");
  await p.locator(".calc-mark").first().click();
  await expect(now).toHaveText("1");
});

test("in safari the zoomed map is smoothed, not drawn in hard squares", async ({ browser }) => {
  const p = await open(browser, null);
  const tile = p.locator(".leaflet-tile").first();
  await tile.waitFor({ state: "attached" });
  await p.locator(".leaflet-container").evaluate((e) => e.classList.add("leaflet-safari"));
  expect(await tile.evaluate((e) => getComputedStyle(e).imageRendering)).toBe("auto");
});

test("dragging a mortar target up close does not redraw the map under it", async ({ browser }) => {
  const p = await open(browser, null);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x - 120, y + 80);
  await p.mouse.click(x, y);
  await p.mouse.move(x, y);
  for (let i = 0; i < 4; i++) {
    await p.mouse.wheel(0, -300);
    await p.waitForTimeout(300);
  }
  await expect(p.locator(".leaflet-zoom-anim")).toHaveCount(0);
  await p.evaluate(() => {
    const w = window as unknown as { cleared: string[] };
    w.cleared = [];
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...a) {
      w.cleared.push(this.canvas.parentElement?.className ?? "");
      return clear.apply(this, a);
    };
  });
  const c = (await p.locator(".calc-mark").first().boundingBox())!;
  const from = { x: c.x + c.width / 2, y: c.y + c.height / 2 };
  await p.mouse.move(from.x, from.y);
  await p.mouse.down();
  for (let i = 1; i <= 6; i++) await p.mouse.move(from.x + i * 10, from.y + i * 5, { steps: 2 });
  await p.mouse.up();
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const cleared = await p.evaluate(() => (window as unknown as { cleared: string[] }).cleared);
  expect(cleared.length).toBeGreaterThan(0);
  expect(cleared.filter((k) => k.includes("leaflet-overlay-pane"))).toEqual([]);
});

test("a mortar gun and a target stand with the tip of their pin on the clicked spot", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  await p.mouse.click(x - 150, y + 60);
  await p.mouse.click(x, y);
  const tip = async (sel: string) => {
    const b = (await p.locator(sel).boundingBox())!;
    return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height), w: b.width };
  };
  expect(await tip(".calc-gun")).toEqual({ x: x - 150, y: y + 60, w: 38 });
  expect(await tip(".calc-mark")).toEqual({ x, y, w: 28 });
});

test("a gun and a target dragged away and back give the same numbers, also when zoomed in", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  await p.mouse.click(x - 150, y + 60);
  await p.mouse.click(x, y);
  await p.mouse.move(x - 40, y + 30);
  await p.mouse.wheel(0, -120);
  await expect(p.locator(".leaflet-zoom-anim")).toHaveCount(0);
  const nums = p.locator(".calc-list li .calc-nums").first();
  const before = (await nums.textContent())!;
  expect(before).toMatch(/\d/);
  const drag = async (sel: string, dx: number, dy: number) => {
    await p.waitForTimeout(600);
    const b = (await p.locator(sel).boundingBox())!;
    await p.mouse.move(b.x + b.width / 2, b.y + 12);
    await p.mouse.down();
    await p.mouse.move(b.x + b.width / 2 + dx, b.y + 12 + dy, { steps: 10 });
    await p.mouse.up();
  };
  for (const sel of [".calc-gun", ".calc-mark"]) {
    await drag(sel, 70, -50);
    await expect(nums).not.toHaveText(before);
    await drag(sel, -70, 50);
    await expect(nums).toHaveText(before);
  }
});

test("the layer is picked next to the map name, on a phone in the corner of the map", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const layer = p.locator(".topbar button.dropdown[title='Сменить слой']");
  await expect(layer).toHaveText("AAS v1");
  await layer.click();
  await p.locator(".menu button", { hasText: /^RAAS v2$/ }).click();
  await expect(layer).toHaveText("RAAS v2");
  await p.locator("button.layers-btn").click();
  await expect(p.locator(".layers-pop h3")).toHaveText("Вид карты");
  await expect(p.locator(".layers-pop .dropdown")).toHaveCount(0);

  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const ph = await ctx.newPage();
  await ph.goto("/");
  await expect(ph.locator(".topbar button.dropdown[title='Сменить слой']")).toBeHidden();
  const chip = ph.locator(".layer-chip button.dropdown");
  await expect(chip).toHaveText("AAS v1");
  await chip.tap();
  await ph.locator(".menu button", { hasText: /^Invasion v1$/ }).tap();
  await expect(chip).toHaveText("Invasion v1");
  await ctx.close();
});

test("the add phase button leaves no shadow on the phase next to it", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".leaflet-container")).toBeVisible({ timeout: 15000 });
  const add = page.locator(".ph-add");
  await expect(add).toBeVisible({ timeout: 15000 });
  await expect(add).toHaveCSS("box-shadow", "none");
});

test("a new route has no vehicle and opens the phase player only when one is picked", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.click(".tool[aria-label='Маршрут']:visible");
  for (const [x, y] of [
    [480, 330],
    [620, 330],
    [620, 470],
  ])
    await p.mouse.click(x, y);
  await p.keyboard.press("Enter");
  await p.keyboard.press("Escape");
  await expect(p.locator(".draw-eta")).toHaveCount(0);
  await expect(p.locator(".sim-bar")).toHaveCount(0);
  await p.mouse.click(550, 330);
  const kinds = p.locator(".line-pop .mv-list button");
  await expect(kinds.filter({ hasText: /^Нет$/ })).toHaveClass("on");
  await kinds.filter({ hasText: /^Лог$/ }).click();
  await expect(p.locator(".sim-bar")).toBeVisible();
  await kinds.filter({ hasText: /^Нет$/ }).click();
  await expect(p.locator(".sim-bar")).toHaveCount(0);
});

test("the phase player and a route stop draw their own icons, not emoji characters", async ({
  browser,
}) => {
  const p = await open(browser, null, {
    mapId: "albasrah",
    layerId: "AlBasrah_AAS_v1",
    us: 0,
    picked: [],
    plans: {},
    lines: {
      albasrah: [
        {
          id: "r1",
          kind: "route",
          side: "blue",
          mv: "track",
          stops: { 1: 30 },
          pts: [
            { x: 1830, y: 2185 },
            { x: 2020, y: 2130 },
            { x: 2250, y: 2110 },
          ],
        },
      ],
    },
  });
  const glyphs = /[\u23f5-\u23f9\u25b6]/;
  const play = p.locator(".sim-play");
  const reset = p.locator(".sim-bar button[title='Сброс']");
  await expect(play.locator("svg")).toBeVisible();
  await expect(reset.locator("svg")).toBeVisible();
  await expect(play).not.toHaveText(glyphs);
  await expect(reset).not.toHaveText(glyphs);
  await play.click();
  await expect(play.locator("svg")).toBeVisible();
  await expect(play).not.toHaveText(glyphs);
  const stop = p.locator(".draw-eta span", { hasText: "0:30" });
  await expect(stop.locator("svg")).toBeVisible();
  await expect(stop).not.toHaveText(glyphs);
});

test("route times match how fast vehicles drive on each map", async ({ browser }) => {
  const two = (id: string) => [
    {
      id,
      kind: "route",
      side: "blue",
      mvs: ["logi", "tank"],
      pts: [
        { x: 1000, y: 2000 },
        { x: 3000, y: 2000 },
      ],
    },
  ];
  for (const [mapId, layerId, logi, tank] of [
    ["gorodok", "Gorodok_AAS_v1", "2:14", "3:08"],
    ["narva", "Narva_AAS_v1", "1:55", "2:41"],
  ]) {
    const p = await open(browser, null, {
      mapId,
      layerId,
      us: 0,
      picked: [],
      plans: {},
      lines: { [mapId]: two("r1") },
    });
    const eta = p.locator(".draw-eta").first();
    await expect(eta).toContainText(`Лог ${logi}`);
    await expect(eta).toContainText(`Танк ${tank}`);
    await p.context().close();
  }
});

test("fire zone knobs show only while the cursor is on that zone", async ({ browser }) => {
  const p = await open(browser, null);
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const knobs = p.locator(".fire-knob");
  const hover = async (x: number, y: number) => {
    await p.waitForTimeout(40);
    await p.mouse.move(x, y);
  };
  await p.click(".tool[aria-label='Зона огня']:visible");
  await p.mouse.click(cx, cy);
  await p.mouse.click(cx + 120, cy);
  await expect(p.locator(".fire-label")).not.toHaveCount(0);
  await p.click(".tool[aria-label='Перемещение']:visible");
  await hover(box.x + 30, box.y + box.height - 30);
  await expect(knobs).toHaveCount(0);
  await hover(cx + 2, cy + 2);
  await expect(knobs).not.toHaveCount(0);
  await hover(box.x + 30, box.y + box.height - 30);
  await expect(knobs).toHaveCount(0);
});

test("a lost vehicle counts down the same for everyone in the tactic, undo and reset bring it back", async ({
  browser,
}) => {
  const name = uniq("E2E loss");
  const a = await open(browser, "a");
  const t = (await api(a, "POST", "/api/tactics", {
    name,
    plan: {
      ...plan(),
      t: { blue: { faction: "ADF", type: "Combined Arms" }, red: { faction: "", type: "" } },
    },
  }))!;
  await api(a, "PUT", `/api/tactics/${t.id}/editors/2`);
  const b = await open(browser, "b");
  for (const p of [a, b]) {
    await p.reload();
    await tactics(p);
    await online(p, name, "Редактировать вместе онлайн");
    await expect(p.locator(".live-bar .live-txt")).toHaveText("Онлайн");
    await p.click(".sidebar .tab:has-text('Фракции')");
  }
  const rowA = a.locator(".unit li.pick", { has: a.locator(".unit-lose") }).first();
  const veh = (await rowA.locator(".pick-name").textContent())!;
  const n = Number((await rowA.locator(".unit-n").textContent())!.replace("×", ""));
  const rowB = b.locator(".unit li.pick", { hasText: veh }).first();
  const secs = async (row: Locator) => {
    const [m, s] = (await row.locator(".unit-loss b").first().textContent())!.split(":");
    return Number(m) * 60 + Number(s);
  };
  await rowA.locator(".unit-lose").click();
  await expect(rowA.locator(".unit-n")).toHaveText(`×${n - 1} из ${n}`);
  await expect(rowB.locator(".unit-loss")).toHaveCount(1);
  await expect(rowB.locator(".unit-n")).toHaveText(`×${n - 1} из ${n}`);
  expect(Math.abs((await secs(rowA)) - (await secs(rowB)))).toBeLessThanOrEqual(1);
  await rowB.locator(".unit-loss button").click();
  await expect(rowA.locator(".unit-loss")).toHaveCount(0);
  await expect(rowA.locator(".unit-n")).toHaveText(`×${n}`);
  await rowA.locator(".unit-lose").click();
  await expect(rowB.locator(".unit-loss")).toHaveCount(1);
  await a.locator(".unit-reset").click();
  await expect(a.locator(".unit-reset")).toHaveText("Точно сбросить все потери?");
  await a.locator(".unit-reset").click();
  await expect(rowB.locator(".unit-loss")).toHaveCount(0);
});

test("a lost vehicle keeps counting down after a reload", async ({ browser }) => {
  const p = await open(browser, null, {
    mapId: "albasrah",
    layerId: "AlBasrah_AAS_v1",
    us: 0,
    picked: [],
    plans: {},
    lines: {},
    teams: { blue: { faction: "ADF", type: "Combined Arms" }, red: { faction: "", type: "" } },
  });
  await p.click(".sidebar .tab:has-text('Фракции')");
  const row = p.locator(".unit li.pick", { has: p.locator(".unit-lose") }).first();
  const veh = (await row.locator(".pick-name").textContent())!;
  await row.locator(".unit-lose").click();
  await expect(row.locator(".unit-loss")).toHaveCount(1);
  await p.waitForTimeout(500);
  await p.reload();
  await p.click(".sidebar .tab:has-text('Фракции')");
  await expect(
    p.locator(".unit li.pick", { hasText: veh }).first().locator(".unit-loss b"),
  ).toHaveText(/^\d+:\d\d$/);
});

test("clear map sits right after undo and redo, the ⋯ menu keeps the rest", async ({ browser }) => {
  const p = await open(browser, null);
  const left = p.locator(".topbar .isl").first();
  const clear = left.locator("button[aria-label='Очистить карту']");
  await expect(clear).toBeVisible();
  await expect(clear).toBeDisabled();
  const order = await left
    .locator("button[aria-label]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  expect(order.slice(-3)).toEqual(["Отменить (Ctrl+Z)", "Повторить (Ctrl+Y)", "Очистить карту"]);
  await p.locator(".more-btn").click();
  await expect(p.locator(".acct-item", { hasText: "Сохранить картинкой" })).toBeVisible();
  await expect(p.locator(".acct-item", { hasText: "Очистить карту" })).toHaveCount(0);
  await p.locator(".more-lang button", { hasText: "EN" }).click();
  await expect(p.locator(".topbar button[aria-label='Clear map']")).toBeVisible();
});

test("a browser in another language opens in english, russian and ukrainian ones in their own", async ({
  browser,
}) => {
  const lang = async (locale: string) => {
    const ctx = await browser.newContext({ baseURL: "http://localhost:5180", locale });
    await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
    const p = await ctx.newPage();
    await p.goto("/");
    await p.locator(".topbar").waitFor();
    const l = await p.evaluate(() => document.documentElement.lang);
    await ctx.close();
    return l;
  };
  expect(await lang("de-DE")).toBe("en");
  expect(await lang("en-US")).toBe("en");
  expect(await lang("uk-UA")).toBe("uk");
  expect(await lang("kk-KZ")).toBe("ru");
  expect(await lang("ru-RU")).toBe("ru");
});

test("the clan name behind the map shows only once the map is fully off it, never from under its edge", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const mark = p.locator(".map-mark");
  await p.locator(".leaflet-container").waitFor();
  const gap = () =>
    p.evaluate(() => {
      const at = (t: string) =>
        [...document.querySelectorAll(".grid-label")]
          .find((l) => l.textContent === t)!
          .getBoundingClientRect();
      const a = at("1");
      const b = at("2");
      const top = a.top + a.height / 2 - (b.top - a.top) / 2;
      const bottom = Math.max(
        ...[...document.querySelectorAll(".map-mark > *")].map(
          (x) => x.getBoundingClientRect().bottom,
        ),
      );
      return top - bottom;
    });
  await expect(async () => {
    await p.mouse.move(700, 150);
    await p.mouse.down();
    await p.mouse.move(700, 740, { steps: 20 });
    await p.mouse.up();
    expect(await gap()).toBeGreaterThan(0);
  }).toPass();
  await expect(mark).toBeVisible();

  await p.locator("button.dropdown[title='Сменить карту']").click();
  await p.locator(".menu button", { hasText: /^Anvil$/ }).click();
  const out = p.locator(".leaflet-control-zoom-out");
  await p.mouse.move(683, 400);
  await expect(async () => {
    await p.mouse.wheel(0, 400);
    await expect(out).toHaveAttribute("aria-disabled", "true", { timeout: 300 });
  }).toPass();
  await expect(mark).toBeHidden();
});

test("a link with the chinchilla theme turns it on, cleans the address and stays until another theme is picked", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 1920, height: 1080 },
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const p = await ctx.newPage();
  await p.clock.install();
  await p.goto("/?theme=chinchilla");
  const html = p.locator("html");
  await expect(html).toHaveAttribute("data-theme", "chinchilla");
  expect(new URL(p.url()).search).toBe("");
  const hop = p.locator(".guest-btn.up");
  await expect(hop).toHaveCount(1);
  await p.clock.fastForward(20100);
  await expect(hop).toHaveCount(0);
  const ears = await p.locator(".guest-btn").evaluate(async (btn) => {
    const img = btn.querySelector("img")!;
    await Promise.all(img.getAnimations().map((a) => a.finished));
    return btn.getBoundingClientRect().bottom - img.getBoundingClientRect().top;
  });
  expect(ears).toBeGreaterThan(8);
  await p.clock.fastForward(1600);
  await expect(hop).toHaveCount(1);
  const gap = await p.locator(".guest-btn").evaluate((btn) => {
    const img = btn.querySelector("img")!;
    const [jump] = img.getAnimations();
    jump.pause();
    return Math.max(
      ...Array.from({ length: 50 }, (_, i) => {
        jump.currentTime = i * 10;
        return btn.getBoundingClientRect().bottom - img.getBoundingClientRect().bottom;
      }),
    );
  });
  expect(gap).toBeLessThan(0.6);
  await expect(hop).toHaveCount(1);
  await p.locator(".guest-btn").click();
  const card = p.locator(".guest-card");
  await expect(card.locator("a")).toHaveCount(3);
  await expect(card.locator("a").first()).toHaveAttribute(
    "href",
    "https://www.youtube.com/@chinchillasquad",
  );
  await p.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(p.locator(".map-mark .sign")).toBeAttached();
  await expect(p.locator("link[rel=icon]")).toHaveAttribute("href", "/favicon-chinchilla.png");
  await expect(p.locator(".map-base")).toHaveCSS("background-color", "rgb(21, 20, 19)");
  const notes = p.locator(".doodle");
  await expect(p.locator(".dancer")).toBeVisible();
  await expect(notes.first()).toBeAttached();
  const first = await notes.first().elementHandle();
  for (let i = 0; i < 5; i++) await p.clock.fastForward(10000);
  await expect.poll(() => first?.evaluate((el) => el.isConnected)).toBe(false);
  await expect(notes.first()).toBeAttached();
  const next = await p.evaluate(() => Number(localStorage.getItem("sqp:doodle")));
  expect(next).toBeGreaterThan(5);
  await place(p, 800, 480);
  await expect.poll(() => count(p)).toBe(1);
  await p.reload();
  await expect(html).toHaveAttribute("data-theme", "chinchilla");
  await expect
    .poll(() => p.evaluate(() => Number(localStorage.getItem("sqp:doodle"))))
    .toBe(next + 1);
  await p.locator(".more-btn").click();
  await p.locator(".more-group button", { hasText: "Классическая" }).click();
  await expect(p.locator(".guest")).toHaveCount(0);
  await expect(notes).toHaveCount(0);
  await expect(p.locator(".map-mark")).toHaveText("ПЕХЭЛИТА");
  await p.goto("/?theme=nothing");
  await expect(html).toHaveAttribute("data-theme", "classic", { timeout: 15_000 });
  await ctx.close();
});

test("the translator fixes a ukrainian string on the site and every visitor sees it", async ({
  browser,
}) => {
  const a = await open(browser, "a");
  await a.locator(".acct-btn").click();
  await expect(a.locator(".acct-pop")).toBeVisible();
  await expect(a.locator(".acct-item", { hasText: "Украинский перевод" })).toHaveCount(0);

  const b = await open(browser, "b");
  await b.locator(".acct-btn").click();
  await b.locator(".acct-item", { hasText: "Украинский перевод" }).click();
  const page = b.locator(".uk-ed");
  const progress = page.locator(".uk-progress");
  await expect(progress).toContainText(/Готово 0 из \d+0%/);
  await expect(page.locator("li button").first()).toContainText("Нет перевода");
  const row = page.locator("li button").filter({
    has: b.locator(".tadmin-text", { hasText: /^Поделиться$/ }),
  });
  await page.locator(".tadmin-q").fill("Поделиться");
  await row.click();
  const done = page.locator(".dialog-actions .primary");
  await expect(done).toBeEnabled();
  await page.locator("textarea").fill("Скинути <b>");
  await expect(page.locator(".uk-wrong")).toBeVisible();
  await expect(done).toBeDisabled();
  await page.locator("textarea").fill("Скинути");
  await done.click();
  await expect(row).toHaveCount(0);
  await expect(progress).toContainText("Готово 1 из");
  await expect(page.locator(".uk-orig dd").first()).not.toHaveText("Поделиться");

  const guest = await open(browser, null);
  const seen = () =>
    guest.evaluate(async () => {
      localStorage.setItem("sqp:lang", "uk");
      return ((await (await fetch("/api/uk")).json()) as Record<string, string>)["Поделиться"];
    });
  expect(await seen()).toBe("Скинути");
  await guest.reload();
  await expect(guest.locator(".topbar button.primary[title='Скинути']")).toBeVisible();

  await page.locator(".tadmin-filters button", { hasText: /^Готово$/ }).click();
  await row.click();
  await expect(done).toBeDisabled();
  await page.locator("button", { hasText: "Вернуть как было" }).click();
  await expect(progress).toContainText("Готово 0 из");
  expect(await seen()).toBeUndefined();
});

test("a squad is copied with its formation under the cursor or next to itself", async ({
  browser,
}) => {
  const p = await open(browser, null);
  const spots = () =>
    p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("sqp:v1") ?? "{}");
      return (Object.values(s.plans ?? {}) as { x: number; y: number; g?: number }[][])
        .flat()
        .map((o) => ({ x: o.x, y: o.y, g: o.g ?? 0 }));
    });
  for (const [x, y] of [
    [500, 300],
    [560, 330],
    [530, 380],
  ])
    await place(p, x, y);
  await ctrlBox(p, 470, 270, 590, 410);
  await p.keyboard.press("g");
  await p.keyboard.press("Control+c");
  await p.mouse.move(750, 500);
  await p.keyboard.press("Control+v");
  await expect.poll(async () => (await spots()).map((o) => o.g)).toEqual([1, 1, 1, 2, 2, 2]);
  const all = await spots();
  const shape = (l: typeof all) =>
    l.map((o) => [Math.round(o.x - l[0].x), Math.round(o.y - l[0].y)]);
  expect(shape(all.slice(3))).toEqual(shape(all.slice(0, 3)));
  await expect(p.locator(".sel-bar .sel-n")).toHaveText("Выделено: 3");
  await p.keyboard.press("Control+z");
  await expect.poll(async () => (await spots()).length).toBe(3);
  await p.mouse.click(500, 300);
  await p.locator(".sel-bar button[aria-label='Копия рядом']").click();
  await expect.poll(async () => (await spots()).map((o) => o.g)).toEqual([1, 1, 1, 2, 2, 2]);
  const next = await spots();
  expect(shape(next.slice(3))).toEqual(shape(next.slice(0, 3)));
  expect(next[3].x).toBeGreaterThan(next[1].x);
});

test("travel time playback brings every vehicle to the end and survives a hidden tab", async ({
  browser,
}) => {
  const p = await open(browser, null, {
    mapId: "albasrah",
    layerId: "AlBasrah_AAS_v1",
    us: 0,
    picked: [],
    plans: {},
    lines: {
      albasrah: [
        {
          id: "r1",
          kind: "route",
          side: "blue",
          mvs: ["logi", "truck", "wheel"],
          pts: [
            { x: 1830, y: 2185 },
            { x: 2430, y: 2185 },
          ],
        },
      ],
    },
  });
  const play = p.locator(".sim-play");
  const mount = p.locator(".sim-bar button", { hasText: "Посадка" });
  const time = p.locator(".sim-time");
  await mount.click();
  await p.clock.install();
  await play.click();
  await p.clock.runFor(2000);
  await p.clock.fastForward(600000);
  await expect(time).toHaveText(/^0:0[23] /);
  await mount.click();
  await p.clock.runFor(45000);
  await expect(play).toHaveAttribute("title", "Пауза");
  await p.clock.runFor(30000);
  await expect(play).toHaveAttribute("title", "Старт");
  const [now, end] = (await time.innerText()).split(" / ");
  expect(now).toBe(end);
  await expect(p.locator(".sim-unit")).toHaveCount(3);
  await expect(p.locator(".sim-unit.done")).toHaveCount(3);
});

test("the commander gets the abilities his faction has in the game", async ({ browser }) => {
  const p = await open(browser, null, {
    ...invasion("goosebay", "GooseBay_AAS_v1"),
    us: 0,
    teams: {
      blue: { faction: "AFU", type: "Combined Arms" },
      red: { faction: "CRF", type: "Combined Arms" },
    },
  });
  await p.click(".tool[aria-label='Абилки командира']:visible");
  const picks = p.locator(".cmd-btn:visible");
  await expect(picks).toHaveText([
    "152mm Artillery Static Barrage",
    "152mm Artillery Creeping Barrage",
    "Su-25 Grach Rocket Airstrike",
    "Su-25 Grach Precision Bombing",
    "TB-2 UAV Recon",
    "Heavy Mortar Barrage",
  ]);
  await picks.nth(3).click();
  await p.locator(".fire-pick button:visible", { hasText: "120 м" }).click();
  await p.mouse.click(870, 420);
  await p.mouse.move(890, 420);
  await expect(p.locator(".cmd-label")).toHaveCount(1);
  await p.mouse.click(910, 420);
  await expect(p.locator(".cmd-label")).toContainText("Су-25 бомбы 120 м");
});

test("a CAF armored deck flies the CF-18, the other CAF decks and the USMC the A-10", async ({
  browser,
}) => {
  const planes = async (blue: string, red: string) => {
    const p = await open(browser, null, {
      ...invasion("goosebay", "GooseBay_AAS_v1"),
      us: 0,
      teams: { blue: { faction: "CAF", type: blue }, red: { faction: "USMC", type: red } },
    });
    await p.click(".tool[aria-label='Абилки командира']:visible");
    return p.locator(".cmd-btn:visible", { hasText: /Strike|Airstrike/ });
  };
  await expect(await planes("Armored", "Armored")).toHaveText([
    "CF-18 Rocket Strike",
    "A-10 Warthog Airstrike",
  ]);
  await expect(await planes("Support", "Armored")).toHaveText([
    "A-10 Warthog Airstrike",
    "A-10 Warthog Airstrike",
  ]);
});

test("a plan with an unknown faction opens without it and keeps the real one", async ({
  browser,
}) => {
  const a = await open(browser, "a");
  const t = await api(a, "POST", "/api/tactics", {
    name: uniq("factions"),
    vis: "public",
    plan: {
      ...plan(),
      t: { blue: { faction: "NOPE", type: "" }, red: { faction: "RGF", type: "" } },
    },
  });
  const b = await open(browser, "b");
  await b.evaluate(
    (r) => sessionStorage.setItem("sqp:room", r),
    JSON.stringify({ id: t!.id, name: "factions", map: "albasrah", view: true }),
  );
  await b.reload();
  await expect(b.locator(".mainpt img[alt='RGF']")).toHaveCount(1);
  await expect(b.locator(".mainpt .nm", { hasText: "NOPE" })).toHaveCount(0);
  await expect(b.locator(".mainpt .nm", { hasText: "Main Base" })).toHaveCount(1);
});

test("a viewer opens a published tactic even if one of its objects is broken", async ({
  browser,
}) => {
  const a = await open(browser, "a");
  const p = plan();
  const t = await api(a, "POST", "/api/tactics", {
    name: uniq("broken"),
    vis: "public",
    plan: { ...p, o: [...p.o, { ...p.o[0], id: "two", type: "no_such_icon" }] },
  });
  const b = await open(browser, "b");
  await b.evaluate(
    (r) => sessionStorage.setItem("sqp:room", r),
    JSON.stringify({ id: t!.id, name: "broken", map: "albasrah", view: true }),
  );
  await b.reload();
  await expect.poll(() => count(b)).toBe(1);
  await expect(b.locator(".mainpt")).toHaveCount(2);
});

test("the site asks who you are before its code loads, and only once", async ({ browser }) => {
  for (const who of ["a", null] as const) {
    const p = await open(browser, who);
    const asked: string[] = [];
    p.on("request", (r) => asked.push(new URL(r.url()).pathname));
    await p.reload();
    await p.locator(".leaflet-container").waitFor();
    expect(asked.filter((u) => u === "/api/me")).toHaveLength(1);
    const timing = await p.evaluate(() => {
      const at = (part: string) =>
        performance.getEntriesByType("resource").find((e) => e.name.includes(part))!;
      return [
        at("/api/me").startTime,
        (at("/assets/main-") as PerformanceResourceTiming).responseEnd,
      ];
    });
    expect(timing[0]).toBeLessThan(timing[1]);
  }
});

test("english and ukrainian visitors load only their own language", async ({ browser }) => {
  for (const [lang, own, other] of [
    ["en", /\/en-[^/]+\.js/, /\/uk-[^/]+\.js/],
    ["uk", /\/uk-[^/]+\.js/, /\/en-[^/]+\.js/],
  ] as const) {
    const p = await open(browser, null);
    await p.evaluate((l) => localStorage.setItem("sqp:lang", l), lang);
    const asked: string[] = [];
    p.on("request", (r) => asked.push(r.url()));
    await p.reload();
    await p.locator(".leaflet-container").waitFor();
    expect(asked.some((u) => own.test(u))).toBe(true);
    expect(asked.some((u) => other.test(u))).toBe(false);
  }
});

test("in the controls window the keys of every section stand right next to their text", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.locator("[aria-label='Управление (?)']").click();
  const gaps = await p.locator(".keys-list section:has(.hint-rows)").evaluateAll((all) =>
    all.map((s) =>
      Math.min(
        ...[...s.querySelectorAll(".hint-keys:has(.kb)")].map((k) => {
          const text = k.nextElementSibling!.getBoundingClientRect();
          return text.left - k.querySelector(".kb")!.getBoundingClientRect().right;
        }),
      ),
    ),
  );
  expect(gaps.length).toBeGreaterThan(3);
  for (const gap of gaps) expect(gap).toBeLessThan(16);
});

test("the credits link to the Boosty page of each developer", async ({ browser }) => {
  const p = await open(browser, null);
  await p.locator("button.logo").click();
  for (const [name, page] of [
    ["mrklv_vn", "mrklv_vn"],
    ["xreddead", "xreddead"],
  ]) {
    const link = p.locator(".cr-card", { hasText: name }).locator("a", { hasText: "Boosty" });
    await expect(link).toHaveAttribute("href", `https://boosty.to/${page}`);
    await expect(link).toBeInViewport();
  }
});

test("the chinchilla sheet shows up together with the map, not as a white frame around a black square", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 1920, height: 1080 },
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const px = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
  let go = () => {};
  const held = new Promise<void>((ok) => (go = ok));
  await ctx.route(/\/(tiles|maps)\/|assets\/thumb-/, async (r) => {
    await held;
    await r.fulfill({ contentType: "image/gif", body: px });
  });
  const p = await ctx.newPage();
  await p.goto("/?theme=chinchilla");
  await p.locator(".leaflet-container").waitFor();
  const sheet = () =>
    p.locator(".stage").evaluate((el) => Number(getComputedStyle(el, "::before").opacity));
  await p.waitForTimeout(500);
  expect(await sheet()).toBe(0);
  go();
  await expect.poll(sheet).toBe(1);
  await ctx.close();
});

const bothSites = async (ctx: BrowserContext) =>
  ctx.route(/^https:\/\/(elite\.myftp\.org|elitehub\.ru|evil\.example)\//, async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === "/blank") return r.fulfill({ contentType: "text/html", body: "ok" });
    if (u.host !== "elitehub.ru" && !["/", "/move.js"].includes(u.pathname)) return r.abort();
    try {
      const response = await r.fetch({ url: `http://localhost:5180${u.pathname}${u.search}` });
      const headers = {
        ...response.headers(),
        "content-security-policy": "script-src 'self'",
        "referrer-policy": "strict-origin-when-cross-origin",
      };
      await r.fulfill({ response, headers });
    } catch (e) {
      if (!/disposed|closed|already handled/.test(String(e))) throw e;
    }
  });

test("the old address opens the new one with the same plan, link and settings, and nobody else can slip a plan in", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    extraHTTPHeaders: { "x-forwarded-for": `10.79.0.${1 + Math.floor(Math.random() * 250)}` },
  });
  await bothSites(ctx);
  const plan = JSON.stringify({ mapId: "gorodok", plans: {}, lines: {} });
  const read = (p: Page, k: string) => p.evaluate((key) => localStorage.getItem(key), k);
  const p = await ctx.newPage();
  await p.goto("https://elite.myftp.org/blank");
  await p.evaluate((s) => {
    localStorage.setItem("sqp:v1", s);
    localStorage.setItem("sqp:tour", "done");
    localStorage.setItem("sqp:draft:проба", "план");
    localStorage.setItem("other", "1");
  }, plan);
  await p.goto("https://elite.myftp.org/?login=failed#t=1", { waitUntil: "commit" });
  await p.waitForURL(/^https:\/\/elitehub\.ru\//, { waitUntil: "commit" });
  await p.locator(".leaflet-container").waitFor();
  expect(p.url()).not.toContain("move=");
  expect(new URL(p.url()).hash).toBe("#t=1");
  await expect(p.locator(".topbar")).toContainText("Gorodok");
  expect(await read(p, "sqp:tour")).toBe("done");
  expect(await read(p, "sqp:draft:проба")).toBe("план");
  expect(await read(p, "other")).toBeNull();

  await p.evaluate(() => localStorage.removeItem("sqp:draft:проба"));
  await p.goto("https://elite.myftp.org/", { waitUntil: "commit" });
  await p.waitForURL(/^https:\/\/elitehub\.ru\//, { waitUntil: "commit" });
  await p.locator(".leaflet-container").waitFor();
  expect(await read(p, "sqp:draft:проба")).toBeNull();

  await p.evaluate(() => localStorage.removeItem("sqp:moved"));
  await p.goto("https://evil.example/blank");
  const pack = { hash: "", local: [["sqp:alien", "1"]], session: [] };
  await p.evaluate(
    (v) => location.replace("https://elitehub.ru/#move=" + encodeURIComponent(JSON.stringify(v))),
    pack,
  );
  await p.waitForURL(/^https:\/\/elitehub\.ru\//, { waitUntil: "commit" });
  await p.locator(".leaflet-container").waitFor();
  expect(await read(p, "sqp:alien")).toBeNull();
  await ctx.unrouteAll({ behavior: "ignoreErrors" });
  await ctx.close();
});

test("someone logged in on the old address gets the plan after logging in on the new one", async ({
  browser,
}) => {
  const home = await open(browser, "a");
  const me = await home.evaluate(async () => (await (await fetch("/api/me")).json()).id as string);
  const sid = (await home.context().cookies()).find((c) => c.name === "sid")!.value;
  await home.context().close();
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    extraHTTPHeaders: { "x-forwarded-for": `10.79.1.${1 + Math.floor(Math.random() * 250)}` },
  });
  await bothSites(ctx);
  const p = await ctx.newPage();
  await p.goto("https://elitehub.ru/");
  await p.locator(".leaflet-container").waitFor();
  await p.goto("https://elite.myftp.org/blank");
  await p.evaluate(
    (owner) =>
      localStorage.setItem(
        "sqp:v1",
        JSON.stringify({
          owner,
          mapId: "gorodok",
          notebooksMigrated: true,
          plans: { gorodok: [{ id: "a1", type: "map_tank", side: "blue", x: 900, y: 900 }] },
          lines: {},
        }),
      ),
    me,
  );
  await p.goto("https://elite.myftp.org/", { waitUntil: "commit" });
  await p.waitForURL(/^https:\/\/elitehub\.ru\//, { waitUntil: "commit" });
  await p.locator(".leaflet-container").waitFor();
  await expect(p.locator(".topbar")).not.toContainText("Gorodok");
  await ctx.addCookies([
    { name: "sid", value: sid, url: "https://elitehub.ru" },
    { name: "sid", value: sid, url: "http://localhost:5180" },
  ]);
  for (let i = 0; i < 2; i++) {
    await p.reload();
    await expect(p.locator(".topbar")).toContainText("Gorodok");
    expect(await count(p)).toBe(1);
  }
  await ctx.unrouteAll({ behavior: "ignoreErrors" });
  await ctx.close();
});

test("the armor wedge keeps the row as it stands when ordering by class is off", async ({
  browser,
}) => {
  const unit = (id: string, type: string, x: number) => ({
    id,
    type,
    side: "blue",
    x,
    y: 1500,
    angle: 0,
    g: 1,
  });
  const p = await open(browser, null, {
    mapId: "gorodok",
    plans: {
      gorodok: [
        unit("tank", "map_tank", 1400),
        unit("jeep", "map_jeep", 1500),
        unit("ifv", "map_ifv", 1600),
      ],
    },
    lines: {},
  });
  const row = () =>
    p.evaluate(() =>
      (JSON.parse(localStorage.getItem("sqp:v1")!).plans.gorodok as { id: string; x: number }[])
        .sort((a, b) => a.x - b.x)
        .map((o) => o.id)
        .join(" "),
    );
  await p.click(".sqd-chip");
  await p.locator(".squads .sqd", { hasText: "Отряд 1" }).click();
  await p.locator(".sqd-fold").click();
  await p.getByRole("button", { name: "Бронестрела" }).click();
  const box = p.locator(".sqd-check input");
  await box.uncheck();
  await p.getByRole("button", { name: "Создать построение" }).click();
  await p.waitForTimeout(300);
  expect(await row()).toBe("tank jeep ifv");
  await box.check();
  await expect.poll(row).toBe("jeep tank ifv");
});

test("on a phone a swipe along the scrollbar scrolls the open weapon list instead of closing it", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    baseURL: "http://localhost:5180",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const p = await ctx.newPage();
  await p.goto("/");
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).tap();
  await p.locator(".calc-strip").tap();
  const book = p.locator(".calc-book.open");
  await book.locator(".calc-cur").tap();
  await expect(book.locator(".calc-guns")).toBeVisible();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 386, y: 640 }],
  });
  for (let y = 628; y >= 400; y -= 12) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 386, y }] });
    await p.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(book.locator(".calc-guns")).toBeVisible();
  await expect.poll(() => book.evaluate((e) => e.scrollTop)).toBeGreaterThan(100);
  await ctx.close();
});

test("grid letters and numbers stay above the shade outside the border, each in the middle of its square", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await expect(p.locator(".grid-label").first()).toBeVisible();
  const { labels, shade, gaps } = await p.evaluate(() => {
    const z = (e: Element) => Number(getComputedStyle(e.closest(".leaflet-pane")!).zIndex);
    const all = [...document.querySelectorAll(".grid-label")];
    const mid = (t: string) => {
      const r = all.find((l) => l.textContent === t)!.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    };
    const [a, b, one, two] = ["A", "B", "1", "2"].map(mid);
    return {
      labels: Math.min(...all.map(z)),
      shade: z(document.querySelector(".leaflet-overlay-pane canvas")!),
      gaps: [(b.x - a.x) / 2 - (a.x - one.x), (two.y - one.y) / 2 - (one.y - a.y)],
    };
  });
  expect(labels).toBeGreaterThan(shade);
  for (const g of gaps) expect(Math.abs(g)).toBeLessThan(1.5);
});

test("the about pages open as their own pages without scripts and fit a phone", async ({
  browser,
}) => {
  const p = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  for (const [path, title, lang] of [
    ["/about/", "Сквад планер", "ru"],
    ["/en/", "Squad tactical map planner", "en"],
  ]) {
    await p.goto(`http://localhost:5180${path}`);
    await expect(p.locator("h1")).toHaveText(title);
    await expect(p.locator("html")).toHaveAttribute("lang", lang);
    await expect(p.locator("tbody tr")).toHaveCount(26);
    await expect(p.locator("#authors")).toContainText("mrklv_vn");
    const right = await p
      .locator("header a, table")
      .evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().right)));
    expect(right).toBeLessThanOrEqual(390);
  }
  await p.close();
});

test("the more menu leads to the page about the planner", async ({ browser }) => {
  const p = await open(browser, null);
  await p.locator(".more-btn").click();
  await expect(p.locator(".more a", { hasText: "О планере" })).toHaveAttribute("href", "/about/");
});

test("navigator falls back to sampled data when the ground map does not load", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await plain(p.context());
  await p
    .context()
    .route(/\/navigation\/[^/]+-ground\.bin(?:\?|$)/, (r) => r.fulfill({ status: 500 }));
  await p.getByRole("button", { name: "Навигатор" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  await p.mouse.click(box.x + box.width / 2 - 120, box.y + box.height / 2 - 60);
  await expect(p.locator(".navigator")).toContainText("Поставь точку финиша");
  await p.mouse.click(box.x + box.width / 2 - 60, box.y + box.height / 2 - 120);
  const repeat = p.locator(".navigator").getByRole("button", { name: "Повторить" });
  await expect(p.locator(".navigator")).toContainText(/\d:\d\d/);
  await expect(repeat).toBeHidden();
});

test("navigator plays a route from the new ground grid without a separate heightmap", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.context().route("**/heights/**/*.bin", (r) => r.fulfill({ status: 404 }));
  const grid = p.waitForResponse(
    (response) => response.url().includes("-ground.bin?v=2") && response.ok(),
  );
  await p.getByRole("button", { name: "Навигатор" }).click();
  for (const [label, gridRef] of [
    ["Старт", "E6-7-2"],
    ["Финиш", "F4-3-1"],
  ]) {
    const field = p.getByRole("textbox", { name: label });
    await field.fill(gridRef);
    await field.press("Enter");
  }
  await grid;
  await expect(p.locator(".navigator-route-badge span").first()).toBeVisible();
  await p.getByRole("button", { name: "Проиграть маршруты" }).click();
  await expect(p.locator(".navigator-moving").first()).toBeVisible();
});

test("a phone picks the vehicle in the navigator even when buttons take no focus", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    ...devices["Pixel 7"],
    baseURL: "http://localhost:5180",
  });
  await ctx.addInitScript(() => {
    localStorage.setItem("sqp:tour", "done");
    window.addEventListener(
      "mousedown",
      (e) => {
        if (!(e.target as Element).closest("button")) return;
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
      },
      true,
    );
  });
  const p = await ctx.newPage();
  await p.goto("/");
  await p.locator(".leaflet-container").waitFor();
  await p.getByRole("button", { name: "Навигатор" }).tap();
  await p.waitForTimeout(300);
  expect(await p.locator(".toast").count()).toBe(0);
  const picker = p.locator(".navigator-picker-trigger").first();
  const menu = p.locator(".navigator-picker-menu");
  await picker.tap();
  await expect(menu).toBeVisible();
  await expect(p.getByPlaceholder("Поиск техники")).not.toBeFocused();
  await expect(menu.locator(".navigator-picker-group button").nth(5)).toBeInViewport({ ratio: 1 });
  await p.getByPlaceholder("Поиск техники").tap();
  await p.getByPlaceholder("Поиск техники").fill("BTR-82A");
  await menu.locator(".navigator-picker-group button").first().tap();
  await expect(picker).toContainText("BTR-82A");
  await expect(menu).toHaveCount(0);
  await picker.tap();
  await expect(menu).toBeVisible();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  await p.touchscreen.tap(box.x + 60, box.y + box.height - 120);
  await expect(menu).toHaveCount(0);
});

type Game = { gameTracks: MediaStreamTrack[] };

async function gameWindow(p: Page) {
  const shot = readFileSync(new URL("../server/test/screen/m-gun.webp", import.meta.url));
  await p.evaluate(
    async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = 1920;
      c.height = 1080;
      const ctx = c.getContext("2d")!;
      const draw = () => {
        ctx.fillStyle = "#20242a";
        ctx.fillRect(0, 0, 1920, 1080);
        ctx.drawImage(img, 1020, 100);
      };
      draw();
      setInterval(draw, 200);
      const tracks: MediaStreamTrack[] = [];
      Object.assign(window, { gameTracks: tracks });
      navigator.mediaDevices.getDisplayMedia = async () => {
        const stream = c.captureStream(5);
        tracks.push(stream.getVideoTracks()[0]);
        await new Promise((r) => setTimeout(r, 300));
        return stream;
      };
    },
    `data:image/webp;base64,${shot.toString("base64")}`,
  );
}

const gunsOn = (p: Page, map: string) =>
  p.evaluate((m) => {
    const key = Object.keys(sessionStorage).find((k) => k.startsWith("sqp:notebook:"));
    return JSON.parse((key && sessionStorage.getItem(key)) || "{}").guns?.[m] ?? [];
  }, map);

test("following the game window puts the gun where the game shows it and keeps it after the window closes", async ({
  browser,
}) => {
  const p = await open(browser, "a", { mapId: "mutaha", layerId: "Mutaha_AAS_v1" });
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await gameWindow(p);
  const follow = p.getByRole("button", { name: "Следить за игрой" });
  await follow.click();
  await expect(p.getByText("Орудие стоит там же, где в игре")).toBeVisible({ timeout: 15000 });
  await expect.poll(async () => (await gunsOn(p, "mutaha")).length).toBe(1);
  const [gun] = await gunsOn(p, "mutaha");
  expect(Math.hypot(gun.x - 1917, gun.y - 1146)).toBeLessThan(3);
  await p.evaluate(() =>
    (window as unknown as Game).gameTracks[0].dispatchEvent(new Event("ended")),
  );
  await expect(follow).toBeVisible();
  expect(await gunsOn(p, "mutaha")).toHaveLength(1);
});

test("when the game is on another map the planner offers to open it before placing the gun", async ({
  browser,
}) => {
  const p = await open(browser, "a", { mapId: "narva", layerId: "Narva_AAS_v1" });
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await gameWindow(p);
  await p.getByRole("button", { name: "Следить за игрой" }).click();
  await expect(p.getByText("В игре Mutaha AAS v1. Открыть?")).toBeVisible({ timeout: 15000 });
  expect(await gunsOn(p, "narva")).toHaveLength(0);
  await p.getByRole("button", { name: "Открыть", exact: true }).click();
  await expect.poll(async () => (await gunsOn(p, "mutaha")).length, { timeout: 15000 }).toBe(1);
});

test("a double click on following starts one capture and the stop button ends it", async ({
  browser,
}) => {
  const p = await open(browser, "a", { mapId: "mutaha", layerId: "Mutaha_AAS_v1" });
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await gameWindow(p);
  await p.getByRole("button", { name: "Следить за игрой" }).dblclick();
  await expect(p.getByText("Орудие стоит там же, где в игре")).toBeVisible({ timeout: 15000 });
  await p.getByRole("button", { name: "Закончить" }).click();
  const left = () =>
    p.evaluate(() => (window as unknown as Game).gameTracks.map((t) => t.readyState));
  expect(await left()).toEqual(["ended"]);
});

test("while following, a gun that vanished from the plan comes back and another gun is not moved", async ({
  browser,
}) => {
  const p = await open(browser, "a", { mapId: "mutaha", layerId: "Mutaha_AAS_v1" });
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await gameWindow(p);
  await p.getByRole("button", { name: "Следить за игрой" }).click();
  const placed = p.getByText("Орудие стоит там же, где в игре");
  await expect(placed).toBeVisible({ timeout: 15000 });
  await p.getByRole("button", { name: "+ Орудие" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  await p.mouse.click(box.x + box.width / 2 - 80, box.y + box.height / 2 + 120);
  await expect.poll(async () => (await gunsOn(p, "mutaha")).length).toBe(2);
  const mate = (await gunsOn(p, "mutaha"))[1];
  await p.locator(".cg-chip", { hasText: "1" }).first().click();
  await p.getByRole("button", { name: "Убрать орудие 1" }).click();
  await expect.poll(async () => (await gunsOn(p, "mutaha")).length).toBe(1);
  await p.locator(".cg-chip", { hasText: "2" }).first().click();
  await expect.poll(async () => (await gunsOn(p, "mutaha")).length, { timeout: 8000 }).toBe(2);
  const all = await gunsOn(p, "mutaha");
  expect(all.find((g: { id: string }) => g.id === mate.id)).toEqual(mate);
  expect(all.some((g: { x: number; y: number }) => Math.hypot(g.x - 1917, g.y - 1146) < 3)).toBe(
    true,
  );
});

test("the gun seen in the game joins the ones on the plan with its own kind and becomes mine", async ({
  browser,
}) => {
  const p = await open(browser, "a", { mapId: "mutaha", layerId: "Mutaha_AAS_v1" });
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  await p.mouse.click(box.x + box.width / 2 - 80, box.y + box.height / 2 + 120);
  await expect.poll(async () => (await gunsOn(p, "mutaha")).length).toBe(1);
  const [first] = await gunsOn(p, "mutaha");
  await gameWindow(p);
  await p.getByRole("button", { name: "Следить за игрой" }).click();
  await expect(p.getByText("Орудие стоит там же, где в игре")).toBeVisible({ timeout: 15000 });
  await expect.poll(async () => (await gunsOn(p, "mutaha")).length).toBe(2);
  const all = await gunsOn(p, "mutaha");
  expect(all[0]).toEqual(first);
  expect(all[1].w).toBe("hellcannon");
  await expect(p.locator(".cg-chip.on b")).toHaveText("2");
  await p.locator(".cg-chip.all").click();
  await p.waitForTimeout(5000);
  await expect(p.locator(".cg-chip.all")).toHaveClass(/ on/);
  expect(await gunsOn(p, "mutaha")).toHaveLength(2);
});

test("online, a mortarman who follows the game gets a gun of their own and the commander keeps seeing all guns", async ({
  browser,
}) => {
  const name = uniq("E2E follow");
  const a = await open(browser, "b", { mapId: "mutaha", layerId: "Mutaha_AAS_v1" });
  const map = { ...plan(), m: "mutaha", l: "Mutaha_AAS_v1" };
  const t = (await api(a, "POST", "/api/tactics", { name, plan: map }))!;
  await api(a, "PUT", `/api/tactics/${t.id}/editors/1`);
  const b = await open(browser, "a", { mapId: "mutaha", layerId: "Mutaha_AAS_v1" });
  for (const p of [a, b]) {
    await p.reload();
    await tactics(p);
    await online(p, name, "Редактировать вместе онлайн");
    await expect(p.locator(".live-bar .live-txt")).toHaveText("Онлайн");
    await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  }
  const box = (await a.locator(".leaflet-container").boundingBox())!;
  const gun = (p: Page, n: number) =>
    p.locator(".calc-gun", { has: p.locator(".cg-n", { hasText: new RegExp(`^${n}$`) }) });
  await a.mouse.click(box.x + box.width / 2 - 80, box.y + box.height / 2 + 120);
  await expect(b.locator(".calc-gun")).toHaveCount(1);
  const first = await gun(a, 1).boundingBox();
  await a.locator(".cg-chip.all").click();
  await gameWindow(b);
  await b.getByRole("button", { name: "Следить за игрой" }).click();
  await expect(b.getByText("Орудие стоит там же, где в игре")).toBeVisible({ timeout: 15000 });
  await expect(a.locator(".calc-gun")).toHaveCount(2);
  await expect(b.locator(".cg-chip.on")).toHaveText(/2Адская пушка/);
  await expect(gun(a, 2).locator(".cg-crew")).toHaveText("Alpha");
  await expect(a.locator(".cg-chip.all")).toHaveClass(/ on/);
  expect(await gun(a, 1).boundingBox()).toEqual(first);
});

test("without the role there is no game watching in the notebook", async ({ browser }) => {
  for (const who of ["b", null] as const) {
    const p = await open(browser, who, { mapId: "mutaha", layerId: "Mutaha_AAS_v1" });
    await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
    await expect(p.getByText("Кликни по карте, чтобы поставить орудие")).toBeVisible();
    await expect(p.getByRole("button", { name: "Следить за игрой" })).toHaveCount(0);
  }
});
