import { expect, test, type Page } from "@playwright/test";
import { open, place } from "./util.ts";

const angle = (p: Page) =>
  p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("sqp:v1") ?? "{}") as {
      plans?: Record<string, { angle: number }[]>;
    };
    return Object.values(s.plans ?? {}).flat()[0]?.angle;
  });

const scroll = (p: Page, times: number, deltaY: number) =>
  p.evaluate(
    async ([times, deltaY]) => {
      for (let i = 0; i < times; i++) {
        document
          .querySelector(".obj-marker img")!
          .dispatchEvent(
            new WheelEvent("wheel", { deltaY, shiftKey: true, bubbles: true, cancelable: true }),
          );
        await new Promise((ok) => setTimeout(ok, 8));
      }
    },
    [times, deltaY],
  );

test("a trackpad swipe turns an icon a little, a wheel notch by one step, and one undo takes it back", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await place(p, 560, 420);
  await p.locator(".obj-marker").hover();
  await expect.poll(() => angle(p)).toBe(0);
  await scroll(p, 20, 3);
  await expect.poll(() => angle(p)).toBe(30);
  await p.waitForTimeout(400);
  await p.keyboard.press("Control+z");
  await expect.poll(() => angle(p)).toBe(0);
  await p.waitForTimeout(400);
  await scroll(p, 1, 100);
  await expect.poll(() => angle(p)).toBe(15);
  await p.waitForTimeout(400);
  await scroll(p, 1, 4);
  await expect.poll(() => angle(p)).toBe(30);
  await p.waitForTimeout(400);
  await scroll(p, 3, -100);
  await expect.poll(() => angle(p)).toBe(345);
});

test("a pinch in safari zooms the map and not the page", async ({ browser }) => {
  const p = await open(browser, null);
  const zoomed = () =>
    p.evaluate(() => {
      const a = [...document.querySelectorAll(".leaflet-marker-icon")].map((e) =>
        e.getBoundingClientRect(),
      );
      return Math.max(...a.map((r) => r.x)) - Math.min(...a.map((r) => r.x));
    });
  await expect.poll(zoomed).toBeGreaterThan(100);
  const before = await zoomed();
  const stopped = await p.evaluate(() => {
    const el = document.querySelector(".leaflet-container")!;
    const r = el.getBoundingClientRect();
    return [
      ["gesturestart", 1],
      ["gesturechange", 1.5],
      ["gesturechange", 2],
      ["gestureend", 2],
    ].map(([type, scale]) => {
      const e = new Event(type as string, { bubbles: true, cancelable: true });
      Object.assign(e, { scale, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 });
      el.dispatchEvent(e);
      return e.defaultPrevented;
    });
  });
  expect(stopped).toEqual([true, true, true, true]);
  await expect.poll(async () => (await zoomed()) / before).toBeGreaterThan(1.7);
});

test("the planner opens for a guest whose browser blocks all storage", async ({ browser }) => {
  const ctx = await browser.newContext({ baseURL: "http://localhost:5180" });
  await ctx.addInitScript(() => {
    const deny = {
      get() {
        throw new DOMException("denied", "SecurityError");
      },
    };
    Object.defineProperty(window, "localStorage", deny);
    Object.defineProperty(window, "sessionStorage", deny);
  });
  const p = await ctx.newPage();
  await p.goto("/");
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await expect(p.getByText("Что-то сломалось")).toHaveCount(0);
});
