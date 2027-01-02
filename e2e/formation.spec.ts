import { expect, test } from "@playwright/test";
import { open } from "./util.ts";

test("building a formation keeps the whole mixed squad selected", async ({ browser }) => {
  const unit = (id: string, type: string, x: number) => ({
    id,
    type,
    side: "blue",
    angle: 0,
    g: 1,
    x,
    y: 1500,
  });
  const p = await open(browser, null, {
    mapId: "gorodok",
    layerId: "Gorodok_AAS_v1",
    us: 0,
    picked: [],
    plans: {
      gorodok: [
        unit("a", "map_genericinfantry", 2000),
        unit("b", "map_genericinfantry", 2300),
        unit("c", "map_genericinfantry", 2600),
        unit("t", "map_tank", 3000),
      ],
    },
    lines: {},
  });
  await p.locator(".obj-marker").first().click();
  await expect(p.locator(".sel-n")).toHaveText("Выделено: 4");
  await p.click(".sqd-chip");
  await p.click(".sqd-fold");
  await p.getByRole("button", { name: "Стрелковая цепь" }).click();
  await p.getByRole("button", { name: "Создать построение" }).click();
  await expect(p.locator(".sel-n")).toHaveText("Выделено: 4");
  await expect(p.getByRole("button", { name: "Создать построение" })).toBeVisible();
});
