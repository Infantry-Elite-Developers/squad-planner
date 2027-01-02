import { expect, test } from "@playwright/test";
import { open } from "./util.ts";

test("a window that failed to load does not take the planner down", async ({ browser }) => {
  const p = await open(browser, null);
  await p.route(/assets\/(LicenseDialog|Winter|Doodles)-/, (r) => r.fulfill({ status: 404 }));
  await p.evaluate(() => localStorage.setItem("sqp:theme", "newyear"));
  await p.goto("/?theme=newyear");
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await p.getByRole("button", { name: "Ещё" }).click();
  await p.locator(".acct-item", { hasText: "Лицензия" }).click();
  const box = p.locator(".dialog");
  await expect(box).toContainText("Не удалось открыть");
  await box.getByRole("button", { name: "Закрыть" }).click();
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await expect(p.locator(".crash")).toHaveCount(0);
});

test("a tab left open learns about a new version when it is looked at again", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await p.route("**/version.json", (r) => r.fulfill({ json: { sha: "fffffff" } }));
  await p.evaluate(() => {
    const now = Date.now();
    Date.now = () => now + 11 * 60 * 1000;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(p.locator(".update-bar")).toContainText("Сайт обновился");
});
