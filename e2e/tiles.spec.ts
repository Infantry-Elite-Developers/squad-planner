import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { open } from "./util.ts";

const px = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

const broken = (p: Page) =>
  p
    .locator("img.leaflet-tile")
    .evaluateAll(
      (all) => (all as HTMLImageElement[]).filter((i) => i.complete && !i.naturalWidth).length,
    );

const shown = (p: Page) => p.locator("img.leaflet-tile-loaded").count();

async function cut(ctx: BrowserContext) {
  const net = { down: true, asked: 0 };
  await ctx.route(/\/tiles\//, (r) => {
    net.asked++;
    return net.down ? r.abort() : r.fulfill({ contentType: "image/gif", body: px });
  });
  return net;
}

test("map squares that failed to load come back by themselves", async ({ browser }) => {
  const p = await open(browser, null);
  const net = await cut(p.context());
  await p.reload();
  await expect.poll(() => broken(p)).toBeGreaterThan(3);
  net.down = false;
  await expect.poll(() => broken(p), { timeout: 8000 }).toBe(0);
  expect(await shown(p)).toBeGreaterThan(3);
});

test("after a long break the squares load as soon as the network is back", async ({ browser }) => {
  const p = await open(browser, null);
  const net = await cut(p.context());
  await p.clock.install();
  await p.reload();
  await expect.poll(() => broken(p)).toBeGreaterThan(3);
  for (const wait of [1600, 4100, 10100, 30100]) {
    const before = net.asked;
    await p.clock.runFor(wait);
    await expect.poll(() => net.asked).toBeGreaterThan(before);
    await p.waitForTimeout(300);
  }
  const spent = net.asked;
  await p.clock.runFor(120000);
  await p.waitForTimeout(300);
  expect(net.asked).toBe(spent);
  net.down = false;
  await p.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => broken(p)).toBe(0);
  expect(await shown(p)).toBeGreaterThan(3);
});
