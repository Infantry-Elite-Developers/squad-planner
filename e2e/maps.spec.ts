import { expect, test, type Page } from "@playwright/test";
import { open, place } from "./util.ts";

const goTo = async (p: Page, name: string) => {
  await p.locator("button.dropdown[title='Сменить карту']").click();
  await p.locator(".menu button", { hasText: new RegExp(`^${name}$`) }).click();
};

const saved = (p: Page) =>
  p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("sqp:v1")!);
    return { map: s.mapId, layer: s.layerId, us: s.us, picked: s.picked, own: s.own };
  });

const start = {
  mapId: "gorodok",
  layerId: "Gorodok_TC_v1",
  us: 1,
  picked: [],
  own: { "5": 1, "6": 2 },
  plans: {},
  lines: {},
};

for (const user of [null, "a"] as const)
  test(`another map and back keeps the layer, the side and the hexes, ${user ? "logged in" : "as a guest"}`, async ({
    browser,
  }) => {
    const p = await open(browser, user, user ? { ...start, owner: "1" } : start);
    const before = { map: "gorodok", layer: "Gorodok_TC_v1", us: 1, picked: [], own: start.own };
    await expect.poll(() => saved(p)).toEqual(before);
    await goTo(p, "Narva");
    await expect.poll(async () => (await saved(p)).map).toBe("narva");
    expect(await saved(p)).toMatchObject({ us: null, own: {} });
    await p.reload();
    await goTo(p, "Gorodok");
    await expect.poll(() => saved(p)).toEqual(before);
  });

test("a plan left without saving does not come back with its layer", async ({ browser }) => {
  const p = await open(browser, "a", { ...start, owner: "1" });
  await place(p, 560, 420);
  await goTo(p, "Narva");
  await p.locator(".dialog button", { hasText: "Не сохранять" }).click();
  await expect.poll(async () => (await saved(p)).map).toBe("narva");
  await goTo(p, "Gorodok");
  await expect.poll(async () => (await saved(p)).map).toBe("gorodok");
  expect(await saved(p)).toMatchObject({ us: null, own: {} });
});

test("a saved layer that is gone from the map opens the usual one", async ({ browser }) => {
  const p = await open(browser, null, {
    ...start,
    mapId: "narva",
    layerId: "Narva_AAS_v1",
    own: {},
    lays: {
      gorodok: { layerId: "Gorodok_Old_v9", us: 1, picked: [3], own: {} },
      harju: null,
    },
  });
  await goTo(p, "Gorodok");
  await expect.poll(async () => (await saved(p)).map).toBe("gorodok");
  expect(await saved(p)).toMatchObject({ layer: "Gorodok_AAS_v1", us: null });
});
