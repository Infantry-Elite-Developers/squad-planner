import { expect, test, type Page } from "@playwright/test";
import { api, count, open, plan, uniq } from "./util.ts";

const SIZES = [
  { width: 360, height: 640 },
  { width: 390, height: 760 },
  { width: 844, height: 340 },
];
const phone = (viewport: { width: number; height: number }) => ({
  viewport,
  hasTouch: true,
  isMobile: true,
});

const join = async (p: Page, t: { id: string }, name: string, view: boolean) => {
  await p.evaluate((r) => sessionStorage.setItem("sqp:room", JSON.stringify(r)), {
    id: t.id,
    name,
    map: "albasrah",
    view,
  });
  await p.reload();
  await expect(p.locator(".live-dot.on")).toBeVisible();
};

for (const size of SIZES)
  test(`the room bar leaves the finish button alone on ${size.width}x${size.height}`, async ({
    browser,
  }) => {
    const name = uniq("E2E bar");
    const p = await open(browser, "a", undefined, phone(size));
    const t = (await api(p, "POST", "/api/tactics", { name, plan: plan() }))!;
    await join(p, t, name, false);
    await expect(p.locator(".live-txt")).toBeHidden();
    await p.locator(".dock").getByRole("button", { name: "Маршрут" }).tap();
    const bar = p.locator(".draw-bar");
    for (const x of [0.1, 0.9]) {
      await p.touchscreen.tap(size.width * x, size.width > 800 ? 255 : 330);
      await p.waitForTimeout(350);
    }
    const live = (await p.locator(".live-bar").boundingBox())!;
    const draw = (await bar.boundingBox())!;
    expect(draw.y).toBeGreaterThanOrEqual(live.y + live.height);
    const done = (await bar.getByRole("button", { name: "Готово" }).boundingBox())!;
    await p.touchscreen.tap(done.x + done.width - 6, done.y + done.height / 2);
    await expect(bar).toHaveCount(0);
    await expect(p.locator(".live-bar")).toBeVisible();
    await p.getByRole("button", { name: "Инструменты", exact: true }).tap();
    await expect(p.locator(".live-bar")).toBeHidden();
    const button = await p.evaluate(() => {
      document.querySelector<HTMLElement>(".shade")!.click();
      return new Promise<number[]>((ok) =>
        setTimeout(() => {
          const b = document.querySelector<HTMLElement>(".live-bar > button")!;
          ok([b.scrollWidth, b.clientWidth]);
        }, 300),
      );
    });
    expect(button[0]).toBeLessThanOrEqual(button[1]);
  });

test("the tool tip does not cover the finish button outside a room either", async ({ browser }) => {
  const p = await open(browser, null, undefined, phone(SIZES[1]));
  await p.locator(".dock").getByRole("button", { name: "Маршрут" }).tap();
  const box = (await p.locator(".stage").boundingBox())!;
  await p.touchscreen.tap(box.x + 150, box.y + 350);
  const toast = (await p.locator(".toast").boundingBox())!;
  const bar = (await p.locator(".draw-bar").boundingBox())!;
  expect(toast.y).toBeGreaterThanOrEqual(bar.y + bar.height);
});

test("watching on a phone is labelled and drawing is refused out loud", async ({ browser }) => {
  const name = uniq("E2E view");
  const a = await open(browser, "a");
  const t = (await api(a, "POST", "/api/tactics", { name, plan: plan() }))!;
  await api(a, "PATCH", `/api/tactics/${t.id}`, { vis: "public" });
  const p = await open(browser, "b", undefined, phone(SIZES[0]));
  await join(p, t, name, true);
  const text = p.locator(".live-txt");
  await expect(text).toBeVisible();
  await expect(text).toHaveText("Онлайн, только просмотр");
  const bar = (await p.locator(".live-bar").boundingBox())!;
  expect(bar.x).toBeGreaterThanOrEqual(0);
  expect(bar.x + bar.width).toBeLessThanOrEqual(360);
  await p.locator(".dock").getByRole("button", { name: "Стрелка" }).tap();
  const toast = p.locator(".toast");
  await expect(toast).toContainText("только просмотр");
  const box = (await toast.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  await expect(p.locator(".draw-bar")).toHaveCount(0);
  expect(await count(p)).toBe(1);
});

test("a lost connection is written on the phone", async ({ browser }) => {
  const name = uniq("E2E lost");
  const p = await open(browser, "a", undefined, phone(SIZES[1]));
  const t = (await api(p, "POST", "/api/tactics", { name, plan: plan() }))!;
  let down = false;
  const socks: { close: () => Promise<void> }[] = [];
  await p.routeWebSocket(/\/api\/collab/, (ws) => {
    if (down) return void ws.close();
    socks.push(ws);
    ws.connectToServer();
  });
  await join(p, t, name, false);
  down = true;
  for (const s of socks) await s.close();
  await expect(p.locator(".live-txt")).toBeVisible();
  await expect(p.locator(".live-txt")).toHaveText("Нет связи, переподключаюсь...");
});
