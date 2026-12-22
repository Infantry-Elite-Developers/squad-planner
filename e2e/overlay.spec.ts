import { open } from "./util.ts";
import { expect, test } from "@playwright/test";

test("guest mortar survives reload without creating a draft", async ({ page, context }) => {
  await context.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  await context.route("http://127.0.0.1:17321/**", (route) => route.abort());
  await page.goto("/");
  const mortar = (p: typeof page) => p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await mortar(page);
  const box = (await page.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.click(x, y);
  await page.mouse.click(x + 100, y);
  await expect(page.locator(".calc-mark")).toHaveCount(1);
  await page.reload();
  await mortar(page);
  await expect(page.locator(".calc-mark")).toHaveCount(1);
  const next = await context.newPage();
  await page.close();
  await next.goto("/");
  await mortar(next);
  await expect(next.locator(".calc-gun")).toHaveCount(0);
  await next.locator(".more-btn").click();
  await expect(next.locator(".acct-pop")).toBeVisible();
  await expect(next.locator(".acct-item", { hasText: "Черновики" })).toHaveCount(0);
  expect(
    await next.evaluate(() =>
      Object.keys(localStorage).filter((key) => key.startsWith("sqp:draft:")),
    ),
  ).toEqual([]);
});

test("Sanxian mortar from a previous session is available only as a draft", async ({ browser }) => {
  const page = await open(browser, "a");
  await page.addInitScript(() => {
    localStorage.setItem("sqp:tour", "done");
    sessionStorage.clear();
    localStorage.setItem(
      "sqp:v1",
      JSON.stringify({
        mapId: "sanxian",
        us: 0,
        picked: [],
        plans: {},
        lines: {},
        guns: { sanxian: [{ id: "old", n: 1, x: 2150, y: 2200, w: "mortar", c: "#ff4fd8" }] },
        marks: { sanxian: [{ id: "mark", n: 1, x: 2450, y: 2200, name: "Склад" }] },
      }),
    );
  });
  await page.goto("/");
  await page.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await expect(page.locator(".calc-gun")).toHaveCount(0);
  await page.locator(".more-btn").click();
  await page.locator(".acct-item", { hasText: "Черновики" }).click();
  await expect(page.locator(".draft-row")).toContainText("Sanxian Islands");
  await expect(page.locator(".draft-row")).toContainText("Орудий 1 · целей 1");
  await page.locator(".draft-row button").first().click();
  await page.locator(".drafts .primary").click();
  await expect(page.locator(".calc-gun")).toHaveCount(1);
});

test("signed-in players can restore their own autosaved draft", async ({ browser }) => {
  const page = await open(browser, "a");
  const context = page.context();
  await context.route("http://127.0.0.1:17321/**", (route) => route.abort());
  await page.goto("/");
  await page.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await page.locator(".leaflet-container").boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator(".calc-gun")).toHaveCount(1);
  const next = await context.newPage();
  await page.close();
  await next.goto("/");
  await next.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await expect(next.locator(".calc-gun")).toHaveCount(0);
  await next.locator(".more-btn").click();
  await next.locator(".acct-item", { hasText: "Черновики" }).click();
  await next.locator(".draft-row button").first().click();
  await next.locator(".drafts .primary").click();
  await expect(next.locator(".calc-gun")).toHaveCount(1);
});
