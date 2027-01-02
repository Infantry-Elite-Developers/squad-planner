import { expect, test, type Page } from "@playwright/test";
import { count, open, place } from "./util.ts";

const field = {
  mapId: "gorodok",
  layerId: "Gorodok_AAS_v1",
  us: 0,
  picked: [],
  plans: {},
  lines: {},
  teams: {
    blue: { faction: "USA", type: "Combined Arms", def: true },
    red: { faction: "", type: "" },
  },
};

const pick = (p: Page, name: string) => p.click(`.tool[aria-label='${name}']:visible`);

const saved = (p: Page, what: "lines" | "plans" | "zones") =>
  p.evaluate(
    (k) =>
      Object.values(
        (JSON.parse(localStorage.getItem("sqp:v1") ?? "{}")[k] ?? {}) as Record<string, object[]>,
      ).flat().length,
    what,
  );

const glide = (p: Page, x: number, y: number) => p.mouse.move(x, y, { steps: 8 });

async function arrow(p: Page, a: [number, number], b: [number, number]) {
  await pick(p, "Стрелка");
  await glide(p, ...a);
  await p.mouse.click(...a);
  await glide(p, ...b);
  await p.mouse.click(...b);
  await p.keyboard.press("Escape");
}

test("an arrow, an icon and a strike land on a line that is already drawn", async ({ browser }) => {
  const p = await open(browser, null, field);
  await arrow(p, [560, 400], [820, 400]);
  await expect.poll(() => saved(p, "lines")).toBe(1);
  await arrow(p, [650, 250], [650, 400]);
  await expect.poll(() => saved(p, "lines")).toBe(2);
  await arrow(p, [650, 402], [700, 520]);
  await expect.poll(() => saved(p, "lines")).toBe(3);
  await p
    .locator(".lib-h", { hasText: "Пехота" })
    .locator("xpath=following-sibling::div[1]")
    .locator(".obj")
    .first()
    .click();
  await glide(p, 600, 450);
  await glide(p, 760, 400);
  await p.mouse.click(760, 400);
  await p.keyboard.press("Escape");
  await expect.poll(() => count(p)).toBe(1);
  await pick(p, "Удар");
  await p.mouse.click(760, 400);
  await glide(p, 700, 401);
  await p.mouse.click(700, 401);
  await p.mouse.click(760, 480, { button: "right" });
  await expect.poll(() => saved(p, "lines")).toBe(4);
});

test("a right click while drawing keeps the icon, the line and the zone under the cursor", async ({
  browser,
}) => {
  const p = await open(browser, null, field);
  await place(p, 700, 300);
  await arrow(p, [560, 420], [820, 420]);
  for (const y of [300, 420]) {
    const was = await saved(p, "lines");
    await pick(p, "Удар");
    await p.mouse.click(760, 500);
    await p.mouse.click(800, 470);
    await glide(p, 700, y);
    await p.mouse.click(700, y, { button: "right" });
    await expect.poll(() => saved(p, "lines")).toBe(was + 1);
    expect(await count(p)).toBe(1);
  }
  await pick(p, "Зона огня");
  await p.mouse.click(860, 200);
  await glide(p, 910, 200);
  await p.mouse.click(910, 200);
  await expect.poll(() => saved(p, "zones")).toBe(1);
  await p.mouse.click(865, 205);
  await glide(p, 875, 210);
  await p.mouse.click(875, 210, { button: "right" });
  await glide(p, 885, 210);
  await p.waitForTimeout(700);
  expect(await saved(p, "zones")).toBe(1);
  await p.mouse.click(875, 210, { button: "right" });
  await expect.poll(() => saved(p, "zones")).toBe(0);
});

test("Ctrl+click on a Mac adds an icon to the selection instead of deleting it", async ({
  browser,
}) => {
  const p = await open(browser, null, field);
  await place(p, 620, 300);
  await place(p, 760, 300);
  await p.mouse.click(620, 300);
  await expect(p.locator(".sel-n")).toHaveText("Выделено: 1");
  await p
    .locator(".obj-marker")
    .last()
    .evaluate((el) =>
      el.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          button: 0,
          ctrlKey: true,
        }),
      ),
    );
  await expect(p.locator(".sel-n")).toHaveText("Выделено: 2");
  expect(await count(p)).toBe(2);
});
