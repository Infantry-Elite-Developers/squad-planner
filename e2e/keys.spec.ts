import { expect, test, type Page } from "@playwright/test";
import { count, open, place, tactics } from "./util.ts";

const field = {
  mapId: "gorodok",
  layerId: "Gorodok_AAS_v1",
  us: 0,
  picked: [],
  plans: {},
  lines: {},
};

const at = async (p: Page) => (await p.locator(".obj-marker").first().boundingBox())!.x;

async function two(p: Page) {
  await place(p, 720, 300);
  await place(p, 820, 300);
  await p.mouse.click(720, 300);
  await expect(p.locator(".sel-n")).toHaveText("Выделено: 1");
}

test("keys do nothing to the map while a window is open, Backspace deletes like Delete", async ({
  browser,
}) => {
  const p = await open(browser, null, field);
  await two(p);
  const x = await at(p);
  await p.keyboard.press("?");
  await expect(p.locator(".backdrop")).toBeVisible();
  await p.keyboard.press("Delete");
  await p.keyboard.down("a");
  await p.waitForTimeout(300);
  await p.keyboard.up("a");
  await p.keyboard.press("Control+z");
  expect(await count(p)).toBe(2);
  expect(await at(p)).toBe(x);
  await p.keyboard.press("Escape");
  await expect(p.locator(".backdrop")).toHaveCount(0);
  await expect(p.locator(".sel-n")).toHaveText("Выделено: 1");
  await p.keyboard.press("Backspace");
  await expect.poll(() => count(p)).toBe(1);
});

test("keys do not delete the hidden plan in the mortar and navigator modes", async ({
  browser,
}) => {
  const p = await open(browser, null, field);
  await two(p);
  for (const mode of ["Миномёт", "Навигатор"]) {
    await p.locator(".mode-sw button", { hasText: mode }).click();
    await p.keyboard.press("Delete");
    await p.keyboard.press("Control+a");
    await p.keyboard.press("Delete");
    await p.locator(".mode-sw button", { hasText: "План" }).click();
    expect(await count(p)).toBe(2);
  }
});

test("typing in a field does not edit the route that is being drawn", async ({ browser }) => {
  const p = await open(browser, "a", field);
  await tactics(p);
  await p.click(".tool[aria-label='Маршрут']:visible");
  for (const [x, y] of [
    [700, 200],
    [780, 260],
    [860, 200],
    [900, 300],
  ])
    await p.mouse.click(x, y);
  const name = p.getByPlaceholder("Название тактики").first();
  await name.fill("абв");
  await name.press("Backspace");
  await name.press("Backspace");
  await expect(name).toHaveValue("а");
  await p.mouse.click(900, 380);
  await p.mouse.click(820, 420, { button: "right" });
  const points = () =>
    p.evaluate(() =>
      (Object.values(JSON.parse(localStorage.getItem("sqp:v1")!).lines) as { pts: object[] }[][])
        .flat()
        .map((d) => d.pts.length),
    );
  await expect.poll(points).toEqual([5]);
});

test("Cmd works on the map like Ctrl and never leaves the map moving", async ({ browser }) => {
  const p = await open(browser, null, field);
  await two(p);
  await p.keyboard.down("Meta");
  await p.mouse.click(820, 300);
  await expect(p.locator(".sel-n")).toHaveText("Выделено: 2");
  await p.keyboard.up("Meta");
  await p.keyboard.press("Escape");
  await expect(p.locator(".sel-n")).toHaveCount(0);
  await p.keyboard.down("Meta");
  await p.mouse.move(680, 250);
  await p.mouse.down();
  await p.mouse.move(880, 350, { steps: 6 });
  await p.mouse.up();
  await p.keyboard.up("Meta");
  await expect(p.locator(".sel-n")).toHaveText("Выделено: 2");
  const key = (type: string, init: object) =>
    p.evaluate(
      ([t, i]) =>
        document.body.dispatchEvent(
          new KeyboardEvent(t as string, { bubbles: true, ...(i as object) }),
        ),
      [type, init] as const,
    );
  await key("keydown", { code: "KeyA", key: "a" });
  await key("keydown", { code: "MetaLeft", key: "Meta", metaKey: true });
  await key("keyup", { code: "MetaLeft", key: "Meta" });
  await p.waitForTimeout(100);
  const x = await at(p);
  await p.waitForTimeout(400);
  expect(await at(p)).toBe(x);
});
