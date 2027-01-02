import { expect, test, type Page } from "@playwright/test";
import { open } from "./util.ts";

const field = (blue: string, red = "") => ({
  mapId: "gorodok",
  layerId: "Gorodok_AAS_v1",
  us: 0,
  picked: [],
  plans: {},
  lines: {},
  teams: {
    blue: { faction: blue, type: blue && "Combined Arms" },
    red: { faction: red, type: red && "Combined Arms" },
  },
});

type Z = { a: { x: number; y: number }; b: { x: number; y: number } };
const zones = (p: Page) =>
  p.evaluate(
    () => JSON.parse(localStorage.getItem("sqp:v1") ?? "{}").zones?.gorodok ?? [],
  ) as Promise<Z[]>;
const len = (z: Z) => Math.round(Math.hypot(z.b.x - z.a.x, z.b.y - z.a.y));
const course = (z: Z) => Math.round((Math.atan2(z.b.y - z.a.y, z.b.x - z.a.x) * 180) / Math.PI);

const tool = (p: Page, name: string) => p.click(`.tool[aria-label='${name}']:visible`);
const size = (p: Page, text: string) =>
  p.locator(".fire-pick button:visible", { hasText: text }).click();

test("a zone at the map edge keeps its size and course", async ({ browser }) => {
  const p = await open(browser, null, field("USA"));
  await tool(p, "Абилки командира");
  await p.locator(".cmd-btn:visible", { hasText: "Static" }).click();
  await size(p, "300 м");
  await p.mouse.click(962, 300);
  await expect.poll(async () => (await zones(p)).length).toBe(1);
  const arty = (await zones(p))[0];
  expect(arty.a.x).toBeGreaterThan(3950);
  expect(len(arty)).toBe(150);
  await p.locator(".cmd-btn:visible", { hasText: "Creeping" }).click();
  await size(p, "450 м");
  await p.mouse.click(950, 380);
  await p.mouse.move(970, 400, { steps: 3 });
  await p.mouse.click(970, 400);
  await expect.poll(async () => (await zones(p)).length).toBe(2);
  const creep = (await zones(p))[1];
  expect([len(creep), course(creep)]).toEqual([450, 45]);
  await tool(p, "Зона огня");
  await p.locator(".fire-pick button:visible", { hasText: "Сектор" }).click();
  await size(p, "1000 м");
  await p.mouse.click(940, 200);
  await p.mouse.move(960, 220, { steps: 3 });
  await p.mouse.click(960, 220);
  await expect.poll(async () => (await zones(p)).length).toBe(3);
  const sector = (await zones(p))[2];
  expect([len(sector), course(sector)]).toEqual([1000, 45]);
});

test("the size of one ability does not leak into another", async ({ browser }) => {
  const p = await open(browser, null, field("USA"));
  await tool(p, "Абилки командира");
  await p.locator(".cmd-btn:visible", { hasText: "MQ-9" }).click();
  await size(p, "500 м");
  await p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("sqp:v1")!);
    s.teams.blue = { faction: "PLA", type: "Combined Arms" };
    localStorage.setItem("sqp:v1", JSON.stringify(s));
  });
  await p.reload();
  await tool(p, "Абилки командира");
  await expect(p.locator(".cmd-btn.active:visible")).toHaveText("152mm Artillery Static Barrage");
  await expect(p.locator(".fire-pick button.active:visible")).toHaveText("Авто");
  await p.mouse.click(860, 300);
  await p.mouse.move(930, 300, { steps: 3 });
  await p.mouse.click(930, 300);
  await expect.poll(async () => (await zones(p)).length).toBe(1);
  expect(len((await zones(p))[0])).toBe(150);
});

test("changing the size drops the zone that was started", async ({ browser }) => {
  const p = await open(browser, null, field("USA"));
  await tool(p, "Абилки командира");
  await p.locator(".cmd-btn:visible", { hasText: "Static" }).click();
  await size(p, "Авто");
  await p.mouse.click(860, 300);
  await p.mouse.move(880, 300, { steps: 3 });
  await expect(p.locator(".cmd-label")).toHaveCount(1);
  await size(p, "300 м");
  await expect(p.locator(".cmd-label")).toHaveCount(0);
  await p.mouse.click(900, 250);
  await p.mouse.move(920, 200, { steps: 3 });
  await expect(p.locator(".cmd-label")).toHaveCount(1);
  await tool(p, "Зона огня");
  await size(p, "Авто");
  await p.mouse.click(760, 300);
  await p.mouse.move(780, 300, { steps: 3 });
  await expect(p.locator(".fire-label")).toHaveCount(1);
  await size(p, "300 м");
  await expect(p.locator(".fire-label")).toHaveCount(0);
});
