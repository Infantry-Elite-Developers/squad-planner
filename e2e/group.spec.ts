import { expect, test, type Page } from "@playwright/test";
import { open } from "./util.ts";

type Obj = { x: number; y: number };
type Line = { pts: Obj[] };

const state = (objs: [number, number][], lines: [number, number][][], map = "gorodok") => ({
  mapId: map,
  layerId: map === "gorodok" ? "Gorodok_AAS_v1" : "AlBasrah_AAS_v1",
  us: 0,
  picked: [],
  plans: {
    [map]: objs.map(([x, y], i) => ({
      id: `o${i}`,
      type: "map_genericinfantry",
      side: "blue",
      angle: 0,
      g: 1,
      x,
      y,
    })),
  },
  lines: {
    [map]: lines.map((pts, i) => ({
      id: `l${i}`,
      kind: "arrow",
      side: "blue",
      g: 1,
      pts: pts.map(([x, y]) => ({ x, y })),
    })),
  },
});

const saved = (p: Page, map = "gorodok") =>
  p.evaluate((m) => {
    const s = JSON.parse(localStorage.getItem("sqp:v1")!);
    return { objs: s.plans[m] ?? [], lines: s.lines[m] ?? [] };
  }, map) as Promise<{ objs: Obj[]; lines: Line[] }>;

const shape = (s: { objs: Obj[]; lines: Line[] }) => {
  const all = [...s.objs, ...s.lines.flatMap((d) => d.pts)];
  return all.map((p) => [Math.round(p.x - all[0].x), Math.round(p.y - all[0].y)]);
};

test("a squad dragged past the map edge stops there and keeps its shape", async ({ browser }) => {
  const p = await open(
    browser,
    null,
    state(
      [
        [3300, 1500],
        [3500, 1700],
      ],
      [
        [
          [3500, 1700],
          [3700, 1500],
          [3800, 1900],
        ],
      ],
    ),
  );
  const first = p.locator(".obj-marker").first();
  await first.click();
  await expect(p.locator(".sel-n")).toHaveText("Выделено: 3");
  const was = shape(await saved(p));
  const b = (await first.boundingBox())!;
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.down();
  await p.mouse.move(b.x + 90, b.y + 20, { steps: 5 });
  await p.mouse.move(b.x + 180, b.y + 20, { steps: 5 });
  await p.mouse.up();
  await expect.poll(async () => (await saved(p)).objs[0].x).toBeGreaterThan(3400);
  const now = await saved(p);
  expect(shape(now)).toEqual(was);
  expect(Math.max(...now.lines[0].pts.map((q) => q.x))).toBeLessThan(4200);
});

test("turning a squad turns its arrow with it", async ({ browser }) => {
  const p = await open(
    browser,
    null,
    state(
      [
        [1500, 2000],
        [1700, 2000],
      ],
      [
        [
          [1700, 2000],
          [2600, 2000],
        ],
      ],
    ),
  );
  await p.locator(".obj-marker").first().click();
  await p.locator(".sel-bar button", { hasText: "90°" }).click();
  await expect
    .poll(async () => shape(await saved(p)))
    .toEqual([
      [0, 0],
      [0, 200],
      [0, 200],
      [0, 1100],
    ]);
});

test("a copy pasted on a smaller map lands inside it", async ({ browser }) => {
  const p = await open(
    browser,
    null,
    state(
      [
        [3000, 2400],
        [3400, 2700],
      ],
      [],
    ),
  );
  await p.locator(".obj-marker").first().click();
  await p.keyboard.press("Control+c");
  await p.locator(".topbar button", { hasText: "Gorodok" }).click();
  await p.locator(".menu button", { hasText: "Sumari" }).click();
  await expect(p.locator(".obj-marker")).toHaveCount(0);
  await p.mouse.move(700, 20);
  await p.keyboard.press("Control+v");
  await expect(p.locator(".obj-marker")).toHaveCount(2);
  await expect.poll(async () => (await saved(p, "sumari")).objs.length).toBe(2);
  const now = (await saved(p, "sumari")).objs;
  for (const k of ["x", "y"] as const) {
    const mid = (now[0][k] + now[1][k]) / 2;
    expect(mid).toBeGreaterThan(350);
    expect(mid).toBeLessThan(950);
  }
  expect(now[1].x - now[0].x).toBeCloseTo(400, 3);
});

test("a shortened arrow stays after a reload", async ({ browser }) => {
  const p = await open(
    browser,
    null,
    state(
      [],
      [
        [
          [2000, 2000],
          [2003, 2000],
        ],
      ],
    ),
  );
  await expect(p.locator(".arrow-head")).toHaveCount(1);
  await p.reload();
  await expect(p.locator(".arrow-head")).toHaveCount(1);
});
