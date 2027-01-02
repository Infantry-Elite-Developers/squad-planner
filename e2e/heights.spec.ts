import { createServer } from "node:http";
import { expect, test, type Page } from "@playwright/test";
import { encode } from "../src/heights.ts";
import { open } from "./util.ts";

const N = 64;
const rise = Buffer.from(
  encode({
    w: N,
    h: N,
    fx: N,
    fy: N,
    k: 1,
    z: Uint16Array.from({ length: N * N }, (_, i) => (i % N) * 4),
  }),
);

const sight = (p: Page) => p.locator(".calc-aim b").first();

async function shoot(p: Page) {
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x - 50, y);
  await p.mouse.click(x + 50, y);
}

test("heights that failed to load once are asked again and the sight is marked until then", async ({
  browser,
}) => {
  const p = await open(browser, null);
  let net = false;
  await p.route("**/heights/**/*.bin", (r) =>
    net ? r.fulfill({ body: rise, contentType: "application/octet-stream" }) : r.abort(),
  );
  await p.reload();
  await shoot(p);
  await expect(sight(p)).toHaveText(/^≈\d+$/);
  const flat = (await sight(p).innerText()).slice(1);
  net = true;
  await expect(sight(p)).toHaveText(/^\d+$/, { timeout: 15000 });
  expect(await sight(p).innerText()).not.toBe(flat);
});

test("a map without heights says so and shows a plain sight", async ({ browser }) => {
  const p = await open(browser, null);
  await p.route("**/heights/**/*.bin", (r) => r.fulfill({ status: 404 }));
  await p.reload();
  await shoot(p);
  await expect(sight(p)).toHaveText(/^\d+$/);
});

test("the overlay gets a sight with heights even when the mortar mode is closed", async ({
  browser,
}) => {
  const aims: (string | undefined)[] = [];
  const server = createServer((req, res) => {
    res.setHeader("Access-Control-Allow-Origin", req.headers.origin ?? "*");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
    if (req.method === "GET") {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write("retry: 5000\n\n");
      return;
    }
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      if (req.method === "POST") aims.push(JSON.parse(body).marks[0]?.aim);
      res.writeHead(204).end();
    });
  });
  await new Promise<void>((ready) => server.listen(17321, "127.0.0.1", ready));
  try {
    const p = await open(browser, null);
    await p.route("**/heights/**/*.bin", async (r) => {
      await new Promise((ok) => setTimeout(ok, 1500));
      await r.fulfill({ body: rise, contentType: "application/octet-stream" });
    });
    const loaded = p.waitForResponse(/\/heights\/.*\.bin$/);
    await p.reload();
    await shoot(p);
    await (await loaded).finished();
    await p.waitForTimeout(500);
    await expect(sight(p)).toHaveText(/^\d+$/);
    const real = await sight(p).innerText();
    await p.locator(".mode-sw button", { hasText: "План" }).click();
    await p.evaluate(() => {
      const ui = JSON.parse(localStorage.getItem("sqp:ui") ?? "{}");
      localStorage.setItem("sqp:ui", JSON.stringify({ ...ui, overlay: true }));
    });
    await p.reload();
    await expect.poll(() => aims.filter(Boolean).length, { timeout: 15000 }).toBeGreaterThan(0);
    await p.waitForTimeout(2000);
    expect([...new Set(aims.filter(Boolean))]).toEqual([real]);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
