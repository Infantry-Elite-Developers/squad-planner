import {
  expect,
  test,
  type Browser,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";
import { open, PHONE } from "./util.ts";

const fresh = async (browser: Browser, options: BrowserContextOptions = {}) =>
  (await browser.newContext({ baseURL: "http://localhost:5180", ...options })).newPage();

const walk = async (p: Page) => {
  await p.locator(".tour-hero .tour-go").click();
  while (await p.locator(".tour-card").count()) {
    const title = (await p.locator(".tour-card h3").textContent())!;
    await expect(p.locator(".tour-hole"), title).not.toHaveClass(/none/);
    await p.locator(".tour-card .tour-go").click();
  }
  await expect(p.locator(".tour-hero")).toBeVisible();
};

test("the login code is not hidden under the welcome, which comes after it", async ({
  browser,
}) => {
  const p = await fresh(browser);
  await p.goto("/?login=code&code=123456");
  await expect(p.locator(".login-code")).toBeVisible();
  await expect(p.locator(".tour")).toHaveCount(0);
  await p.locator(".dialog").getByRole("button", { name: "Закрыть" }).click();
  await expect(p.locator(".tour-hero")).toBeVisible();
});

test("enter presses the button that has the focus and tab stays inside the tour", async ({
  browser,
}) => {
  const p = await fresh(browser);
  await p.goto("/");
  await p.locator(".tour-hero .tour-go").press("Enter");
  await p.keyboard.press("Enter");
  await expect(p.locator(".tour-card h3")).toHaveText("Карта");
  await p.keyboard.press("Shift+Tab");
  await p.keyboard.press("Enter");
  await expect(p.locator(".tour-card h3")).toHaveText("Вход через Discord");
  for (let i = 0; i < 7; i++) {
    await p.keyboard.press("Tab");
    expect(await p.evaluate(() => !!document.activeElement?.closest(".tour"))).toBe(true);
  }
  await p.locator(".tour-done").focus();
  await p.keyboard.press("Enter");
  await expect(p.locator(".tour")).toHaveCount(0);
});

for (const locale of ["en-US", "uk-UA"])
  test(`every step of the phone tour points at something in ${locale}`, async ({ browser }) => {
    const p = await fresh(browser, { ...PHONE, locale });
    await p.goto("/");
    await walk(p);
  });

test("the tour replayed from the mortar with the panels closed shows every button it names", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("sqp:ui") ?? "{}");
    localStorage.setItem("sqp:ui", JSON.stringify({ ...s, panels: { l: true, r: true } }));
  });
  await p.reload();
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await p.keyboard.press("Shift+Slash");
  await p.locator(".dialog button", { hasText: "Пройти обучение" }).click();
  await walk(p);
});
