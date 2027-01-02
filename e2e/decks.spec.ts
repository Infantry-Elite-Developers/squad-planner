import { expect, test } from "@playwright/test";
import { open } from "./util.ts";

test("a layer without our deck keeps the faction and takes a deck it has", async ({ browser }) => {
  const p = await open(browser, null, {
    mapId: "harju",
    layerId: "Harju_AAS_v1",
    us: 0,
    picked: [],
    plans: {},
    lines: {},
    teams: {
      blue: { faction: "USA", type: "Armored" },
      red: { faction: "RGF", type: "Mechanized" },
    },
  });
  await p.locator(".topbar button.dropdown[title='Сменить слой']").click();
  await p.locator(".menu button", { hasText: /^AAS v3$/ }).click();
  await expect(p.locator(".toast .toast-body")).toHaveText(
    "Деки сменились под слой: USA: Общевойсковое, RGF: Общевойсковое",
  );
  const teams = () =>
    p.evaluate(() => {
      const t = JSON.parse(localStorage.getItem("sqp:v1")!).teams;
      return [t.blue.faction, t.blue.type, t.red.faction, t.red.type];
    });
  await expect.poll(teams).toEqual(["USA", "Combined Arms", "RGF", "Combined Arms"]);
  await p.click(".sidebar .tab:has-text('Фракции')");
  await expect(p.locator(".unit-types .active")).toHaveText("Общевойсковое");
});
