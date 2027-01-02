import { expect, test, type Page } from "@playwright/test";
import { api, finger, open, PHONE, plan, tactics, uniq } from "./util.ts";

test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((c) => c.close()));
});

const empty = {
  mapId: "albasrah",
  layerId: "AlBasrah_AAS_v1",
  us: 0,
  picked: [],
  plans: {},
  lines: {},
};

const saved = (p: Page) =>
  p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("sqp:v1") ?? "{}");
    return {
      objects: s.plans?.albasrah?.length ?? 0,
      lines: s.lines?.albasrah?.length ?? 0,
      zones: s.zones?.albasrah?.length ?? 0,
    };
  });

const notebook = (p: Page) =>
  p.evaluate(() => {
    const key = Object.keys(sessionStorage).find((k) => k.startsWith("sqp:notebook:"));
    const s = JSON.parse((key && sessionStorage.getItem(key)) || "{}");
    return [s.guns?.albasrah?.length ?? 0, s.marks?.albasrah?.length ?? 0];
  });

const icon = (id: string, x: number, y: number) => ({
  id,
  type: "map_genericinfantry",
  side: "blue",
  angle: 0,
  x,
  y,
});

const centres = (p: Page) =>
  p.locator(".obj-marker").evaluateAll((l) =>
    l
      .map((i) => i.getBoundingClientRect())
      .map((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 }))
      .sort((a, b) => a.x - b.x),
  );

test("a finger swipe with the eraser wipes what it passes and leaves the map in place", async ({
  browser,
}) => {
  const p = await open(
    browser,
    null,
    {
      ...empty,
      plans: {
        albasrah: [1600, 1900, 2200].map((x, i) => icon(`o${i}`, x, 1600)),
      },
    },
    PHONE,
  );
  const icons = p.locator(".obj-marker");
  await expect(icons).toHaveCount(3);
  await p.locator("button.tool[aria-label='Ластик']:visible").tap();
  await p.waitForTimeout(400);
  const at = await centres(p);
  const pane = () => p.locator(".leaflet-map-pane").evaluate((e) => getComputedStyle(e).transform);
  const before = await pane();
  const hand = await finger(p);
  await hand.swipe(at[0].x - 50, at[0].y, at[2].x - at[0].x + 70, 0);
  await expect(icons).toHaveCount(0);
  expect(await pane()).toBe(before);
  await p.waitForTimeout(600);
  await p.locator("button.tool[aria-label='Перемещение']:visible").tap();
  await expect(p.locator(".stage")).toHaveAttribute("data-tool", "pan");
  await hand.swipe(200, 400, 60, 40);
  await expect.poll(pane).not.toBe(before);
});

test("a long press in the mortar and navigator modes keeps the plan, in the plan it still deletes", async ({
  browser,
}) => {
  const p = await open(
    browser,
    null,
    {
      ...empty,
      plans: { albasrah: [icon("a", 1000, 1000), icon("b", 2000, 1000)] },
      lines: {
        albasrah: [
          {
            id: "l",
            kind: "arrow",
            side: "blue",
            pts: [
              { x: 1000, y: 1500 },
              { x: 2000, y: 1500 },
            ],
          },
        ],
      },
      zones: {
        albasrah: [{ id: "z", kind: "fire", a: { x: 1500, y: 2000 }, b: { x: 1700, y: 2000 } }],
      },
    },
    PHONE,
  );
  await expect(p.locator(".obj-marker")).toHaveCount(2);
  await p.waitForTimeout(600);
  const [a, b] = await centres(p);
  const k = (b.x - a.x) / 1000;
  const line = [a.x + 500 * k, a.y + 500 * k] as const;
  const zone = [a.x + 500 * k, a.y + 1000 * k] as const;
  const hand = await finger(p);
  const all = { objects: 2, lines: 1, zones: 1 };
  for (const mode of ["Миномёт", "Навигатор"]) {
    await p.locator(".mode-sw button", { hasText: mode }).tap();
    await p.waitForTimeout(400);
    for (const spot of [line, zone, [a.x, a.y] as const]) await hand.hold(...spot);
    await p.waitForTimeout(600);
    expect(await saved(p), mode).toEqual(all);
  }
  await p.locator(".mode-sw button", { hasText: "План" }).tap();
  await p.waitForTimeout(400);
  await hand.hold(...line);
  await expect.poll(() => saved(p)).toEqual({ ...all, lines: 0 });
  await hand.hold(...zone);
  await expect.poll(() => saved(p)).toEqual({ ...all, lines: 0, zones: 0 });
});

test("the gun and the target are still there after leaving the page and coming back", async ({
  browser,
}) => {
  const p = await open(browser, null, empty, PHONE);
  await p.route("**/leave", (r) =>
    r.fulfill({
      contentType: "text/html",
      headers: { "cache-control": "no-store" },
      body: "<p>away</p>",
    }),
  );
  await p.addInitScript(() => window.addEventListener("unload", () => undefined));
  await p.reload();
  await p.getByRole("button", { name: "Миномёт" }).tap();
  await p.waitForTimeout(400);
  await p.touchscreen.tap(150, 350);
  await p.touchscreen.tap(260, 350);
  await expect.poll(() => notebook(p)).toEqual([1, 1]);
  await p.goto("/leave");
  await p.goBack();
  await p.locator(".leaflet-container").waitFor();
  expect(
    await p.evaluate(
      () => (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).type,
    ),
  ).toBe("back_forward");
  await p.waitForTimeout(600);
  expect(await notebook(p)).toEqual([1, 1]);
});

test("a tactic keeps its new name when the field is left without enter, escape drops it", async ({
  browser,
}) => {
  const name = uniq("E2E rename");
  const p = await open(browser, "a");
  await tactics(p);
  await p.fill(".tac-save input", name);
  await p.click(".tac-save button[type=submit]");
  const row = p.locator(".tac-list > li", { hasText: name });
  const edit = async () => {
    await row.locator(".tac-more > button").click();
    await p.locator(".tac-menu button", { hasText: "Переименовать" }).click();
  };
  let sent = 0;
  p.on("request", (r) => {
    if (r.method() === "PATCH" || r.method() === "PUT") sent++;
  });
  await edit();
  const field = p.locator(".tac-list input");
  await field.fill(name + " no");
  await field.press("Escape");
  await expect(p.locator(".tac-open b", { hasText: name })).toHaveText(name);
  await edit();
  await field.fill(name + " new");
  await field.blur();
  await expect(p.locator(".tac-open b", { hasText: name })).toHaveText(name + " new");
  await edit();
  await field.fill(name + " enter");
  await field.press("Enter");
  await expect(p.locator(".tac-open b", { hasText: name })).toHaveText(name + " enter");
  await p.waitForTimeout(300);
  expect(sent).toBe(2);
});

test("typing a question mark and deleting text in a report touches neither the help nor the map", async ({
  browser,
}) => {
  const p = await open(browser, "a", {
    ...empty,
    plans: { albasrah: [icon("a", 1000, 1000)] },
  });
  await p.locator(".leaflet-container").waitFor();
  await p.keyboard.press("Control+a");
  await p.locator(".acct-btn").click();
  await p.locator(".acct-item", { hasText: "Сообщить о проблеме" }).click();
  const text = p.locator(".dialog textarea").first();
  await text.click();
  await p.keyboard.type("почему?");
  await p.keyboard.press("Delete");
  await p.waitForTimeout(300);
  await expect(text).toHaveValue("почему?");
  await expect(p.getByRole("dialog")).toHaveCount(1);
  await expect(p.locator(".obj-marker")).toHaveCount(1);
  await p.keyboard.press("Control+z");
  await expect(text).not.toHaveValue("почему?");
});

test("a finger draws the selection box instead of moving the map", async ({ browser }) => {
  const p = await open(
    browser,
    null,
    { ...empty, plans: { albasrah: [icon("a", 1600, 1600), icon("b", 1900, 1600)] } },
    PHONE,
  );
  await expect(p.locator(".obj-marker")).toHaveCount(2);
  await p.locator("button.tool[aria-label='Выделение']:visible").tap();
  await expect(p.locator(".stage")).toHaveAttribute("data-tool", "select");
  await p.waitForTimeout(400);
  const pane = () => p.locator(".leaflet-map-pane").evaluate((e) => getComputedStyle(e).transform);
  const before = await pane();
  const [a, b] = await centres(p);
  const hand = await finger(p);
  await hand.swipe(a.x - 40, a.y - 40, b.x - a.x + 80, 80);
  await expect(p.locator(".sel-bar").first()).toContainText("2");
  expect(await pane()).toBe(before);
});

const SIDEWAYS = { ...PHONE, viewport: { width: 740, height: 340 } };
const SIZES = {
  "upright and wide": PHONE,
  upright: { ...PHONE, viewport: { width: 360, height: 640 } },
  sideways: SIDEWAYS,
};

const outside = (p: Page, selector: string) =>
  p.locator(selector).evaluateAll((list) =>
    list
      .filter((e) => (e as HTMLElement).offsetParent !== null)
      .filter((e) => {
        e.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        const r = e.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return (
          r.x < -0.5 ||
          r.y < -0.5 ||
          r.right > innerWidth + 0.5 ||
          r.bottom > innerHeight + 0.5 ||
          r.width < 24 ||
          !top ||
          !e.contains(top)
        );
      })
      .map((e) => e.getAttribute("aria-label") || e.textContent?.trim()),
  );

for (const [way, size] of Object.entries(SIZES)) {
  test(`on a phone held ${way} every button of the bottom bar can be reached`, async ({
    browser,
  }) => {
    const p = await open(browser, null, empty, size);
    await p.locator(".leaflet-container").waitFor();
    expect(await outside(p, ".dock-bar button")).toEqual([]);
    if (size === PHONE) {
      const mid = (b: { y: number; height: number } | null) => b!.y + b!.height / 2;
      const plus = mid(await p.locator(".ph-add").boundingBox());
      expect(plus).toBeCloseTo(mid(await p.locator(".mode-sw").boundingBox()), -1);
    }
    await p.locator(".ph-add").tap();
    await p.locator(".ph-add").tap();
    await expect(p.locator(".ph")).toHaveCount(3);
    expect(await outside(p, ".dock-bar button")).toEqual([]);
  });

  test(`on a phone held ${way} every faction of the list can be picked`, async ({ browser }) => {
    const p = await open(browser, null, empty, size);
    await p.getByRole("button", { name: "Слой и настройки" }).tap();
    await p.locator(".sidebar .tab", { hasText: "Фракции" }).tap();
    await p.waitForTimeout(400);
    await p.locator(".sidebar .dropdown").first().tap();
    await expect(p.locator(".menu button").nth(5)).toBeAttached();
    expect(await outside(p, ".menu button")).toEqual([]);
  });

  test(`on a phone held ${way} the account menu and the report fit the screen`, async ({
    browser,
  }) => {
    const p = await open(browser, "a", empty, size);
    await p.locator(".acct-btn").tap();
    expect(await outside(p, ".acct-pop button")).toEqual([]);
    await p.locator(".acct-item", { hasText: "Сообщить о проблеме" }).tap();
    await p.locator(".dialog textarea").fill("проверка");
    expect(await outside(p, ".dialog button")).toEqual([]);
  });
}

test("on a phone the side sheets open above the navigator and the mortar notebook", async ({
  browser,
}) => {
  const p = await open(browser, null, empty, PHONE);
  const gear = p.getByRole("button", { name: "Слой и настройки" });
  await p.locator(".mode-sw button", { hasText: "Навигатор" }).tap();
  await expect(p.locator(".navigator-controls")).toBeVisible();
  await gear.tap();
  await p.waitForTimeout(400);
  expect(await outside(p, ".sidebar .tab")).toEqual([]);
  await p.locator(".shade").tap({ position: { x: 10, y: 40 } });
  await expect(p.locator(".navigator-controls")).toBeVisible();
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).tap();
  await p.locator(".calc-strip").tap();
  await expect(p.locator(".calc-book.open")).toBeVisible();
  await gear.tap();
  await p.waitForTimeout(400);
  const covered = await p.locator(".sidebar").evaluate((e) => {
    const r = e.getBoundingClientRect();
    return !e.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 90));
  });
  expect(covered).toBe(false);
});

test("on a phone text fields are large enough for an iphone not to zoom the page", async ({
  browser,
}) => {
  const p = await open(browser, "a", empty, PHONE);
  const small = () =>
    p.evaluate(() =>
      [
        ...document.querySelectorAll<HTMLElement>(
          "input:not([type=range], [type=checkbox], [type=color]), textarea, select",
        ),
      ]
        .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16)
        .map((e) => e.className || e.getAttribute("placeholder") || e.tagName),
    );
  await p.getByRole("button", { name: "Слой и настройки" }).tap();
  await tactics(p);
  await expect(p.locator(".tac-save input")).toBeVisible();
  expect(await small()).toEqual([]);
  await p.locator(".shade").tap({ position: { x: 10, y: 40 } });
  await p.locator(".mode-sw button", { hasText: "Навигатор" }).tap();
  await p.locator(".navigator-picker-trigger").first().tap();
  await expect(p.getByPlaceholder("Поиск техники")).toBeVisible();
  expect(await small()).toEqual([]);
});

test("on a phone the live badge leaves the layer button free", async ({ browser }) => {
  const p = await open(browser, null, empty, PHONE);
  await p.route("**/api/stream", (r) =>
    r.fulfill({
      json: {
        live: true,
        channel: "pe",
        title: "PE live",
        watchUrl: "http://localhost:5180/",
        embedUrl: "http://localhost:5180/favicon.svg",
        started: "2026-11-29T10:00:00Z",
      },
    }),
  );
  await p.reload();
  await expect(p.locator(".stream-pill, .stream-back").first()).toBeVisible();
  expect(await outside(p, ".layer-chip button")).toEqual([]);
});

test("a guest who opens an invite is told about it and can log in, closing it clears the address", async ({
  browser,
}) => {
  const p = await open(browser, null, empty, PHONE);
  const card = p.locator(".invite");
  for (const [hash, text] of [
    ["#invite=" + "a".repeat(24), "редактировать тактику"],
    ["#organization=" + "0".repeat(8) + "-0000-4000-8000-" + "0".repeat(12), "в организацию"],
  ]) {
    await p.evaluate((h) => (location.hash = h), hash);
    await p.reload();
    await expect(card).toContainText(text);
    await expect(card.getByRole("button", { name: "Войти" })).toBeVisible();
    expect(await outside(p, ".invite button")).toEqual([]);
    await card.getByRole("button", { name: "Закрыть" }).tap();
    await expect(card).toHaveCount(0);
    expect(await p.evaluate(() => location.hash)).toBe("");
  }
});

test("an invite that could not be accepted stays and says so, the second try opens the tactic", async ({
  browser,
}) => {
  const name = uniq("E2E invite");
  const a = await open(browser, "a");
  const made = (await api(a, "POST", "/api/tactics", { name, plan: plan() }))!;
  const link = (await api(a, "POST", `/api/tactics/${made.id}/link`)) as unknown as {
    token: string;
  };
  const b = await open(browser, "b", empty, PHONE);
  let broken = true;
  await b.route("**/api/links/*/accept", (r) =>
    broken ? r.fulfill({ status: 500, json: {} }) : r.continue(),
  );
  await b.evaluate((t) => (location.hash = "#invite=" + t), link.token);
  const card = b.locator(".invite");
  await expect(card).toContainText(name);
  await card.getByRole("button", { name: "Принять" }).tap();
  await expect(b.locator(".toast")).toContainText("Не получилось");
  await expect(card).toContainText(name);
  broken = false;
  await card.getByRole("button", { name: "Принять" }).tap();
  await expect(card).toHaveCount(0);
  await expect(b.locator(".live-bar")).toBeVisible();
});

test("an editor link is copied within the tap as safari wants, or shown when copying is refused", async ({
  browser,
}) => {
  const name = uniq("E2E copy");
  const p = await open(browser, "a");
  await api(p, "POST", "/api/tactics", { name, plan: plan() });
  await p.addInitScript(() => {
    const w = window as unknown as { copied?: string; refuse?: boolean };
    navigator.clipboard.writeText = () => Promise.reject(new DOMException("", "NotAllowedError"));
    navigator.clipboard.write = async ([item]) => {
      if (w.refuse) throw new DOMException("", "NotAllowedError");
      w.copied = await (await item.getType("text/plain")).text();
    };
  });
  await p.reload();
  await tactics(p);
  const row = p.locator(".tac-list > li", { hasText: name });
  const copy = async () => {
    const button = p.getByRole("button", { name: "Скопировать ссылку" });
    if (!(await button.isVisible())) {
      await row.locator(".tac-more > button").click();
      await p.locator(".tac-menu button", { hasText: "Доступ" }).click();
    }
    await button.click();
  };
  await copy();
  await expect
    .poll(() => p.evaluate(() => (window as unknown as { copied?: string }).copied))
    .toMatch(/#invite=[\w-]{24}$/);
  await p.evaluate(() => ((window as unknown as { refuse: boolean }).refuse = true));
  const shown = p.waitForEvent("dialog");
  await copy();
  const dialog = await shown;
  expect(dialog.defaultValue()).toMatch(/#invite=[\w-]{24}$/);
  await dialog.dismiss();
});
