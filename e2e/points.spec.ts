import { expect, test, type Page } from "@playwright/test";
import { open } from "./util.ts";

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

const plan1 = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem("sqp:v1")!));

test("resetting the points keeps our side and the factions", async ({ browser }) => {
  const p = await open(browser, null, { ...invasion("albasrah", "AlBasrah_Invasion_v1"), us: 1 });
  await p.locator(".flag.next .num").first().click();
  await expect.poll(async () => (await plan1(p)).picked.length).toBeGreaterThan(0);
  const was = await plan1(p);
  await p.locator(".layers-btn").click();
  await p.locator(".layers-pop button", { hasText: "Сбросить точки" }).click();
  await expect.poll(async () => (await plan1(p)).picked).not.toEqual(was.picked);
  const now = await plan1(p);
  expect([now.us, now.teams]).toEqual([was.us, was.teams]);
});

test("a click on our own main or on the same layer keeps the picked RAAS points", async ({
  browser,
}) => {
  const p = await open(browser, null, { ...invasion("manicouagan", "Manicouagan_RAAS_v2"), us: 0 });
  await p.locator(".flag.next", { hasText: "Old Van Doo Garrison" }).locator(".num").click();
  const picked = p.locator(".flag.pk");
  await expect(picked).not.toHaveCount(0);
  const n = await picked.count();
  await p.locator(".mainpt.us .sq").click();
  await expect(picked).toHaveCount(n);
  await p.locator(".layer-dd").click();
  await p.locator(".menu button.active").click();
  await expect(picked).toHaveCount(n);
  await expect(p.locator(".mainpt.us")).toHaveCount(1);
});

test("a drawing tool draws over a point and a main instead of switching them", async ({
  browser,
}) => {
  const p = await open(browser, null, { ...invasion("manicouagan", "Manicouagan_RAAS_v2"), us: 0 });
  const point = (await p.locator(".flag.next .num").first().boundingBox())!;
  const main = (await p.locator(".mainpt.them .sq").boundingBox())!;
  await p.locator('.tool[aria-label="Удар"]').last().click();
  const mid = (b: typeof main) => [b.x + b.width / 2, b.y + b.height / 2] as const;
  await p.mouse.click(...mid(point));
  await p.mouse.click(...mid(main));
  await p.mouse.click(mid(main)[0] - 60, mid(main)[1], { button: "right" });
  await expect
    .poll(
      async () => Object.values((await plan1(p)).lines as Record<string, object[]>).flat().length,
    )
    .toBe(1);
  const now = await plan1(p);
  expect([now.us, now.picked]).toEqual([0, []]);
});

test("zones of a map that loaded late do not replace the zones of the open one", async ({
  browser,
}) => {
  const p = await open(browser, null, { ...invasion("narva", "Narva_AAS_v1"), us: 0 });
  const drawn = () =>
    p
      .locator(".leaflet-overlay-pane canvas")
      .evaluateAll((l) => l.map((c) => (c as HTMLCanvasElement).toDataURL()).join());
  await expect(p.locator(".flag").first()).toBeVisible();
  let free = () => {};
  const held = new Promise<void>((r) => (free = r));
  await p.route(/assets\/anvil-[^/]+\.js/i, async (r) => {
    await held;
    await r.continue();
  });
  for (const name of ["Anvil", "Narva"]) {
    await p.locator('.dropdown[title="Сменить карту"]').click();
    await p.locator(".menu button", { hasText: name }).click();
  }
  await expect(p.locator(".flag").first()).toBeVisible();
  await p.waitForTimeout(1500);
  const was = await drawn();
  free();
  await p.waitForTimeout(800);
  expect((await drawn()) === was).toBe(true);
});

test("a route click in the navigator does not repaint a territory control hex", async ({
  browser,
}) => {
  const p = await open(browser, null, { ...invasion("gorodok", "Gorodok_TC_v1"), us: 0 });
  const hex = p.locator(".hexnum").nth(12);
  const at = (await hex.boundingBox())!;
  await p.locator(".mode-sw button", { hasText: "Навигатор" }).click();
  await p.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  await p.waitForTimeout(600);
  expect((await plan1(p)).own ?? {}).toEqual({});
});

test("a saved layer that is no longer in the game opens the first layer of the map", async ({
  browser,
}) => {
  const p = await open(browser, null, { ...invasion("narva", "Narva_RAAS_v9"), picked: [1, 2] });
  await expect(p.locator(".mainpt")).toHaveCount(2);
  await expect(p.locator(".layer-dd")).toContainText("AAS v1");
});
