import { expect, test, type Page } from "@playwright/test";
import { open } from "./util.ts";

const field = (faction: string, type = "Combined Arms") => ({
  mapId: "gorodok",
  layerId: "Gorodok_AAS_v1",
  us: 0,
  picked: [],
  plans: {},
  lines: {},
  teams: { blue: { faction, type }, red: { faction: "", type: "" } },
});
const row = (p: Page, name: string) => p.locator(".unit li.pick", { hasText: name });

test("a lost vehicle follows its deck to the other side and stays off other maps", async ({
  browser,
}) => {
  const p = await open(browser, null, field("USA"));
  await p.click(".sidebar .tab:has-text('Фракции')");
  await row(p, "M1A2").locator(".unit-lose").click();
  await expect(row(p, "M1A2").locator(".unit-loss")).toHaveCount(1);
  await p.locator(".mainpt.them .sq").click();
  await p.locator(".sidebar .side.red").click();
  await expect(row(p, "M1A2").locator(".unit-loss")).toHaveCount(1);
  await p.locator("button.dropdown[title='Сменить карту']").click();
  await p.locator(".menu button", { hasText: "Al Basrah" }).click();
  await expect(p.locator("button.dropdown[title='Сменить карту']")).toContainText("Al Basrah");
  await expect(p.locator(".unit-loss")).toHaveCount(0);
  await expect(p.locator(".unit-reset")).toHaveCount(0);
});

test("the same vehicle written twice in a deck is one row with one counter", async ({
  browser,
}) => {
  const p = await open(browser, null, field("TLF", "Air Assault"));
  await p.click(".sidebar .tab:has-text('Фракции')");
  await expect(row(p, "M60T")).toHaveCount(1);
  await expect(row(p, "M60T").locator(".unit-n")).toHaveText("×2");
  await row(p, "M60T").locator(".unit-lose").click();
  await expect(row(p, "M60T").locator(".unit-n")).toHaveText("×1 из 2");
  await expect(row(p, "M60T").locator(".unit-lose")).toBeEnabled();
});
