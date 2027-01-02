import { expect, test, type Page } from "@playwright/test";
import { finger, open, PHONE, tactics, uniq } from "./util.ts";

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
