import { expect, test, type Page } from "@playwright/test";
import { finger, open, PHONE } from "./util.ts";

const route = {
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
        mvs: ["logi"],
        pts: [
          { x: 1830, y: 2185 },
          { x: 2430, y: 2185 },
        ],
      },
    ],
  },
};
const size = (width: number, height: number) => ({ ...PHONE, viewport: { width, height } });
const box = async (p: Page, css: string) => (await p.locator(css).first().boundingBox())!;

for (const [w, h] of [
  [667, 340],
  [740, 340],
  [844, 340],
  [390, 760],
  [360, 640],
])
  test(`with a route on the map the tools and the time line stay usable at ${w}x${h}`, async ({
    browser,
  }) => {
    const p = await open(browser, null, route, size(w, h));
    await expect(p.locator(".sim-play")).toBeVisible();
    const tools = await box(p, ".dock .tools");
    const time = await box(p, ".dock .sim-bar input[type='range']");
    const dock = await box(p, ".dock-bar");
    expect(tools.width).toBeGreaterThan(125);
    expect(tools.x).toBeGreaterThanOrEqual(-8);
    expect(time.width).toBeGreaterThanOrEqual(90);
    expect(dock.x + dock.width).toBeLessThanOrEqual(w + 1);
    expect(dock.height).toBeLessThan(h * 0.36);
    const parts = await p
      .locator(".dock-bar button, .dock-bar input, .dock .sim-time")
      .evaluateAll((l) =>
        l
          .filter((e) => !e.closest(".tools, .phases") && (e as HTMLElement).offsetParent)
          .map((e) => e.getBoundingClientRect())
          .map((r) => [r.left, r.top, r.right, r.bottom]),
      );
    for (const [i, a] of parts.entries())
      for (const b of parts.slice(i + 1))
        expect(a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1).toBe(
          false,
        );
  });

test("menus that do not fit by height scroll instead of squeezing their rows", async ({
  browser,
}) => {
  const p = await open(browser, "b", undefined, size(844, 340));
  for (const b of [".more-btn", ".acct-btn"]) {
    await p.locator(b).tap();
    const rows = await p
      .locator(".acct-pop > button, .acct-pop > a")
      .evaluateAll((l) => l.map((e) => (e as HTMLElement).offsetHeight));
    expect(rows.length).toBeGreaterThan(3);
    expect(Math.min(...rows), `${b}: ${rows}`).toBeGreaterThanOrEqual(32);
    await p.keyboard.press("Escape");
    if (await p.locator(".acct-pop").count()) await p.locator(b).tap();
  }
});

test("an open list closes when the panel under it is scrolled with a finger", async ({
  browser,
}) => {
  const p = await open(browser, null, undefined, size(360, 640));
  await p.getByRole("button", { name: "Слой и настройки" }).tap();
  await p.locator(".sidebar .tab", { hasText: "Фракции" }).tap();
  await p.waitForTimeout(400);
  const pick = p.locator(".sidebar .dropdown").first();
  await pick.tap();
  await p.locator(".menu button:not(.active)").nth(2).tap();
  await expect(p.locator(".menu")).toHaveCount(0);
  await pick.tap();
  await expect(p.locator(".menu")).toBeVisible();
  const b = (await p.locator(".sidebar").boundingBox())!;
  const hand = await finger(p);
  await hand.swipe(b.x + 8, b.y + b.height - 30, 0, -200);
  await expect(p.locator(".menu")).toHaveCount(0);
});

test("a long ticket does not stretch the list past the screen", async ({ browser }) => {
  const p = await open(browser, "b", undefined, size(360, 640));
  await p.route("**/api/me", async (r) => {
    const res = await r.fetch();
    await r.fulfill({ response: res, json: { ...(await res.json()), staff: true } });
  });
  await p.route("**/api/reports?**", (r) =>
    r.fulfill({
      json: [
        {
          id: 1,
          level: "mid",
          status: "open",
          at: Date.now(),
          author: "a",
          body: "Точка пропала после обновления сайта ".repeat(5),
        },
      ],
    }),
  );
  await p.reload();
  await p.locator(".acct-btn").tap();
  await p.locator(".acct-pop button", { hasText: "Тикеты" }).tap();
  const row = (await p.locator(".tadmin-list li").boundingBox())!;
  expect(row.x + row.width).toBeLessThanOrEqual(360);
});

test("the about pages are no wider than a narrow phone", async ({ browser }) => {
  const p = await open(browser, null, undefined, size(360, 640));
  for (const url of ["/about/", "/en/"]) {
    await p.goto(url);
    expect(await p.evaluate(() => document.documentElement.scrollWidth), url).toBe(360);
  }
});
