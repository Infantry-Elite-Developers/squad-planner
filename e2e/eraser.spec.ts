import { expect, test } from "@playwright/test";
import { count, open } from "./util.ts";

const state = (spots: [number, number][], lines: [number, number][][] = [], g?: number) => ({
  mapId: "gorodok",
  layerId: "Gorodok_AAS_v1",
  us: 0,
  picked: [],
  plans: {
    gorodok: spots.map(([x, y], i) => ({
      id: `o${i}`,
      type: "map_genericinfantry",
      side: "blue",
      angle: 0,
      x,
      y,
      ...(g ? { g } : {}),
    })),
  },
  lines: {
    gorodok: lines.map((pts, i) => ({
      id: `l${i}`,
      kind: "arrow",
      side: "blue",
      pts: pts.map(([x, y]) => ({ x, y })),
    })),
  },
});

test("a fast eraser takes everything it passes over", async ({ browser }) => {
  const row = Array.from({ length: 10 }, (_, i) => 1500 + i * 200);
  const p = await open(
    browser,
    null,
    state(
      row.map((x) => [x, 1500]),
      row.map((x) => [
        [x + 100, 1300],
        [x + 100, 1700],
      ]),
    ),
  );
  const a = (await p.locator(".obj-marker").first().boundingBox())!;
  const b = (await p.locator(".obj-marker").last().boundingBox())!;
  await p.click(".tool[aria-label='Ластик']:visible");
  const y = a.y + a.height / 2;
  await p.mouse.move(a.x - 20, y);
  await p.mouse.down();
  await p.mouse.move(b.x + 60, y, { steps: 3 });
  await p.mouse.up();
  await expect.poll(() => count(p)).toBe(0);
  await expect(p.locator(".arrow-head")).toHaveCount(0);
});

test("an icon that is being dragged does not jump back when the page updates", async ({
  browser,
}) => {
  const p = await open(browser, null, state([[2500, 1500]]));
  const icon = p.locator(".obj-marker");
  await icon.click();
  await p.keyboard.press("Control+c");
  const toast = p.getByText("Скопировано: 1");
  await expect(toast).toBeVisible();
  const b = (await icon.boundingBox())!;
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 100, y, { steps: 5 });
  await expect(toast).toHaveCount(0, { timeout: 15000 });
  expect((await icon.boundingBox())!.x).toBeGreaterThan(b.x + 80);
  await p.mouse.up();
  await expect.poll(async () => (await icon.boundingBox())!.x).toBeGreaterThan(b.x + 80);
});

test("a squad icon that failed to load once gets its colour later", async ({ browser }) => {
  const p = await open(browser, null, state([[2500, 1500]], [], 1));
  let failed = 0;
  await p.route("**/*genericinfantry*.svg", (r) =>
    r.request().resourceType() === "fetch" && !failed++
      ? r.fulfill({ status: 502, contentType: "text/html", body: "<h1>Bad gateway</h1>" })
      : r.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#00aaff"/></svg>',
        }),
  );
  await p.reload();
  const img = p.locator(".obj-marker img");
  await expect.poll(() => failed).toBeGreaterThan(0);
  await expect(img).toHaveAttribute("src", /^data:image\/svg/, { timeout: 15000 });
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
});
