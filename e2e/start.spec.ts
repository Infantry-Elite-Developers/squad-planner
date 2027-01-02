import { expect, test } from "@playwright/test";
import { count, open } from "./util.ts";

test("starting over clears a broken plan that was kept for this player", async ({ browser }) => {
  const p = await open(browser, null);
  await p.waitForFunction(() => localStorage.getItem("sqp:v1"));
  await p.evaluate(() => {
    const plan = JSON.parse(localStorage.getItem("sqp:v1")!);
    plan.teams = { blue: { faction: "USA" }, red: { faction: "RGF" } };
    plan.picked = {};
    plan.phases = { albasrah: {} };
    sessionStorage.setItem("sqp:room", '{"id":"x","name":"x","map":"albasrah"}');
    window.addEventListener("pagehide", () => {
      localStorage.setItem("sqp:moved:guest", JSON.stringify(plan));
      localStorage.setItem("sqp:moved:77", "{}");
    });
  });
  await p.reload();
  const crash = p.getByText("Что-то сломалось");
  await expect(crash).toBeVisible();
  p.on("dialog", (d) => void d.accept());
  await p.getByRole("button", { name: "Начать с чистой карты" }).click();
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await expect(crash).toHaveCount(0);
  expect(await count(p)).toBe(0);
  expect(
    await p.evaluate(() => [
      sessionStorage.getItem("sqp:room"),
      localStorage.getItem("sqp:moved:guest"),
      localStorage.getItem("sqp:moved:77"),
    ]),
  ).toEqual([null, null, "{}"]);
});

for (const fails of [1, 99])
  test(`an english visitor gets in when the translation fails ${fails} times`, async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      baseURL: "http://localhost:5180",
      locale: "en-US",
      extraHTTPHeaders: { "x-forwarded-for": "10.78.0.1" },
    });
    await ctx.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
    const p = await ctx.newPage();
    let n = 0;
    await p.route(/\/assets\/en-[\w-]+\.js/, (r) => (n++ < fails ? r.abort() : r.continue()));
    await p.goto("/");
    await expect(p.locator(".leaflet-container")).toBeVisible({ timeout: 10000 });
    const note = p.locator(".toast", { hasText: "The translation did not load" });
    await expect(note).toHaveCount(fails > 1 ? 1 : 0);
    await expect(p.getByRole("button", { name: fails > 1 ? "Поделиться" : "Share" })).toBeVisible();
  });

test("a silent server leaves the logo on screen and then opens the planner anyway", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.route("**/api/me", () => undefined);
  await p.reload({ waitUntil: "commit" });
  await expect(p.locator(".boot svg")).toBeVisible();
  await p.waitForTimeout(2500);
  await expect(p.locator(".boot svg")).toBeVisible();
  await expect(p.locator(".leaflet-container")).toBeVisible({ timeout: 10000 });
});

test("a wrong address with slashes shows the 404 page on a solid background", async ({
  browser,
}) => {
  const p = await open(browser, null);
  for (const path of ["/foo", "/foo/", "/foo/bar"]) {
    await p.goto(path);
    const page = p.locator(".not-found");
    await expect(page).toBeVisible();
    expect(await page.evaluate((e) => getComputedStyle(e).backgroundColor)).toMatch(/^rgb\(/);
  }
});
