import { createServer, type ServerResponse } from "node:http";
import { open } from "./util.ts";
import { expect, test, type Page } from "@playwright/test";

type Plan = { mapId: string; guns: unknown[]; marks: { aim?: string }[] };

const fakes: { stop: () => Promise<void> }[] = [];

async function fakeOverlay() {
  const plans: Plan[] = [];
  const streams = new Set<ServerResponse>();
  const server = createServer((req, res) => {
    res.setHeader("Access-Control-Allow-Origin", req.headers.origin ?? "*");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
    if (req.method === "GET") {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write("retry: 5000\n\n");
      streams.add(res);
      res.on("close", () => streams.delete(res));
      return;
    }
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      if (req.method === "POST") plans.push(JSON.parse(body));
      res.writeHead(204).end();
    });
  });
  await new Promise<void>((ready, fail) => {
    server.once("error", fail);
    server.listen(17321, "127.0.0.1", ready);
  });
  const stop = () =>
    new Promise<void>((done) => {
      server.close(() => done());
      server.closeAllConnections();
    });
  const fake = { plans, streams, stop };
  fakes.push(fake);
  return fake;
}

const overlayOn = () => localStorage.setItem("sqp:ui", JSON.stringify({ overlay: true }));
const asked = (page: Page) => {
  const urls: string[] = [];
  page.on("request", (r) => {
    if (r.url().startsWith("http://127.0.0.1:17321")) urls.push(r.url());
  });
  return urls;
};

test.afterEach(async () => {
  await Promise.all(fakes.splice(0).map((f) => f.stop()));
});

test("the site looks for the overlay only after the player asks for it", async ({ page }) => {
  const overlay = await fakeOverlay();
  const urls = asked(page);
  await page.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  await page.goto("/");
  await page.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await page.locator(".leaflet-container").boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator(".calc-gun")).toHaveCount(1);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.locator(".overlay-entry").click();
  const dialog = page.locator(".overlay-offer");
  await expect(dialog.getByRole("button", { name: "Уже стоит, подключить" })).toBeVisible();
  await page.waitForTimeout(500);
  expect(urls).toEqual([]);

  await dialog.getByRole("button", { name: "Уже стоит, подключить" }).click();
  await expect(dialog).toContainText("Оверлей подключён");
  await expect.poll(() => overlay.plans.at(-1)?.guns.length).toBe(1);
  await expect(page.locator(".overlay-entry")).toHaveAttribute("data-connected", "true");

  await page.reload();
  await expect(page.locator(".overlay-entry")).toHaveAttribute("data-connected", "true");

  await page.locator(".overlay-entry").click();
  await dialog.getByRole("button", { name: "Отключить" }).click();
  await expect(page.locator(".overlay-entry")).toHaveAttribute("data-connected", "false");
  await expect.poll(() => overlay.streams.size).toBe(0);
  urls.length = 0;
  await page.reload();
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await page.waitForTimeout(500);
  expect(urls).toEqual([]);
});

test("a player who forgot to start the overlay is told so and can try again", async ({ page }) => {
  const urls = asked(page);
  await page.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  await page.goto("/");
  await page.locator(".overlay-entry").click();
  const dialog = page.locator(".overlay-offer");
  await dialog.getByRole("button", { name: "Уже стоит, подключить" }).click();
  await expect(dialog).toContainText("Оверлей не отвечает");
  await expect(dialog.getByRole("button", { name: "Подключить ещё раз" })).toBeVisible();
  urls.length = 0;
  await page.reload();
  await page.locator(".overlay-entry").click();
  await page.waitForTimeout(500);
  expect(urls).toEqual([]);
  await dialog.getByRole("button", { name: "Уже стоит, подключить" }).click();
  await expect(dialog).toContainText("Оверлей не отвечает");
  await fakeOverlay();
  await dialog.getByRole("button", { name: "Подключить ещё раз" }).click();
  await expect(dialog).toContainText("Оверлей подключён");
});

test("with access granted the site finds the overlay by itself once it starts", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("sqp:tour", "done");
    navigator.permissions.query = async () => ({ state: "granted" }) as PermissionStatus;
  });
  await page.addInitScript(overlayOn);
  await page.goto("/");
  await page.locator(".overlay-entry").click();
  const dialog = page.locator(".overlay-offer");
  await expect(dialog).toContainText("сайт подключится сам");
  await expect(dialog.getByRole("button", { name: "Не искать" })).toBeVisible();
  await fakeOverlay();
  await expect(dialog).toContainText("Оверлей подключён", { timeout: 15000 });
});

test("a player who blocked local access is told where to allow it", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("sqp:tour", "done");
    navigator.permissions.query = async () => ({ state: "denied" }) as PermissionStatus;
  });
  await page.goto("/");
  await page.locator(".overlay-entry").click();
  const dialog = page.locator(".overlay-offer");
  await dialog.getByRole("button", { name: "Уже стоит, подключить" }).click();
  await expect(dialog).toContainText("Браузер не пускает сайт к оверлею");
  await expect(dialog.getByRole("button", { name: "Подключить ещё раз" })).toBeVisible();
});

test("the overlay keeps wheel input received during zoom out", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("sqp:overlay-guide-seen", "1"));
  await page.goto("/overlay.html");
  const map = page.locator(".tactical-map");
  const image = map.locator(".leaflet-image-layer");
  const width = () => image.evaluate((img: HTMLImageElement) => img.offsetWidth);
  const wheel = (deltaY: number) => map.dispatchEvent("wheel", { deltaY, deltaMode: 0 });
  await map.locator(".map-tools button").last().click();
  const overview = await width();
  await wheel(-1200);
  await expect.poll(width).toBeGreaterThan(overview * 3);
  const zoomed = await width();
  await wheel(72);
  await wheel(72);
  await wheel(72);
  await expect.poll(width).toBeLessThan(zoomed * 0.63);
});

test("overlay zoom survives resizing and selecting an objective in compact mode", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("sqp:overlay-guide-seen", "1"));
  await page.route("**/maps/*.avif", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
    }),
  );
  await page.goto("/overlay.html");
  await page.locator(".candidate-heading-actions button").click();
  await page.setViewportSize({ width: 438, height: 500 });
  const map = page.locator(".tactical-map");
  const image = map.locator(".leaflet-image-layer");
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth), { timeout: 15_000 })
    .toBeGreaterThan(0);
  const width = () => image.evaluate((img) => img.getBoundingClientRect().width);
  const box = (await map.boundingBox())!;
  const initial = await width();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5);
  await page.mouse.wheel(0, -240);
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.offsetWidth))
    .toBeGreaterThan(initial * 1.5);
  const zoomed = await width();
  expect(zoomed).toBeGreaterThan(initial * 1.5);
  await page.setViewportSize({ width: 438, height: 520 });
  await page.locator(".compact-candidate").first().click();
  await expect(map.locator(".objective.picked")).toHaveCount(1);
  expect(await width()).toBeCloseTo(zoomed, 0);
  await page.locator(".compact-objectives-count button").click();
  await expect(map.locator(".objective.picked")).toHaveCount(0);
  await map.locator(".map-tools button").last().click();
  await expect.poll(width).toBeLessThan(zoomed);
});

test("the overlay keeps the planner sight and gun marker in sync", async ({ page }) => {
  const { plans } = await fakeOverlay();
  await page.addInitScript(() => {
    localStorage.setItem("sqp:tour", "done");
    localStorage.setItem("sqp:overlay-guide-seen", "1");
  });
  await page.addInitScript(overlayOn);
  await page.goto("/");
  await page.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await page.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.click(x, y);
  await page.mouse.click(x + 100, y);
  const sight = page.locator(".calc-list li .calc-nums b").first();
  await expect(sight).toHaveText(/^\d+$/);
  await expect
    .poll(async () => plans.at(-1)?.marks[0]?.aim === (await sight.innerText()))
    .toBe(true);
  const plan = plans.at(-1)!;
  const aim = plan.marks[0].aim!;
  const overlay = await page.context().newPage();
  await overlay.addInitScript(
    (data) => {
      Object.defineProperty(window, "overlay", {
        value: {
          compact() {},
          setHotkey: async () => true,
          onState: (receive: (data: Plan) => void) => receive(data),
        },
      });
    },
    { ...plan, mapId: "black_coast", layerId: "BlackCoast_RAAS_v1", picked: [] },
  );
  await overlay.goto("/overlay.html");
  await expect(overlay.locator(".calc-gun .cg-n")).toHaveText("1");
  await expect(overlay.locator(".shot strong")).toHaveText(aim);
  await overlay.locator(".mortar .section-title button").click();
  await overlay.setViewportSize({ width: 340, height: 190 });
  await expect(overlay.locator(".compact .shot strong")).toHaveText(aim);
  await expect(overlay.locator(".compact .shot strong")).toBeInViewport();
});

test("the overlay offer downloads right away and stays accessible on mobile", async ({ page }) => {
  const github: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).hostname === "api.github.com") github.push(r.url());
  });
  await page.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  const download =
    "https://github.com/Infantry-Elite-Developers/squad-planner/releases/latest/download/Squad-Planner-Overlay-Setup.exe";
  await page.goto("/");
  const entry = page.locator(".overlay-entry");
  const dialog = page.locator(".overlay-offer");
  const link = dialog.getByRole("link", { name: "Скачать для Windows" });
  await expect(entry).toHaveAttribute("data-new", "true");
  await entry.click();
  await expect(link).toHaveAttribute("href", download);
  expect(github).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(entry).toHaveAttribute("data-new", "false");
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(entry).toBeHidden();
  await page.locator(".more-btn").click();
  await page.getByRole("button", { name: "Оверлей для Squad" }).click();
  await expect(link).toHaveAttribute("href", download);
  await expect(dialog).toBeInViewport({ ratio: 1 });
});

test("guest mortar survives reload without creating a draft", async ({ page, context }) => {
  await context.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  await page.goto("/");
  const mortar = (p: typeof page) => p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await mortar(page);
  const box = (await page.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.click(x, y);
  await page.mouse.click(x + 100, y);
  await expect(page.locator(".calc-mark")).toHaveCount(1);
  await page.reload();
  await mortar(page);
  await expect(page.locator(".calc-mark")).toHaveCount(1);
  const next = await context.newPage();
  await page.close();
  await next.goto("/");
  await mortar(next);
  await expect(next.locator(".calc-gun")).toHaveCount(0);
  await next.locator(".more-btn").click();
  await expect(next.locator(".acct-pop")).toBeVisible();
  await expect(next.locator(".acct-item", { hasText: "Черновики" })).toHaveCount(0);
  expect(
    await next.evaluate(() =>
      Object.keys(localStorage).filter((key) => key.startsWith("sqp:draft:")),
    ),
  ).toEqual([]);
});

test("Sanxian mortar from a previous session is available only as a draft", async ({ browser }) => {
  const page = await open(browser, "a");
  const { plans: sent } = await fakeOverlay();
  await page.addInitScript(overlayOn);
  await page.addInitScript(() => {
    localStorage.setItem("sqp:tour", "done");
    sessionStorage.clear();
    localStorage.setItem(
      "sqp:v1",
      JSON.stringify({
        mapId: "sanxian",
        us: 0,
        picked: [],
        plans: {},
        lines: {},
        guns: { sanxian: [{ id: "old", n: 1, x: 2150, y: 2200, w: "mortar", c: "#ff4fd8" }] },
        marks: { sanxian: [{ id: "mark", n: 1, x: 2450, y: 2200, name: "Склад" }] },
      }),
    );
  });
  await page.goto("/");
  await page.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  await expect(page.locator(".calc-gun")).toHaveCount(0);
  await page.locator(".more-btn").click();
  await page.locator(".acct-item", { hasText: "Черновики" }).click();
  await expect(page.locator(".draft-row")).toContainText("Sanxian Islands");
  await expect(page.locator(".draft-row")).toContainText("Орудий 1 · целей 1");
  expect(sent.every((plan) => !plan.guns.length)).toBe(true);
  await page.locator(".draft-row button").first().click();
  await page.locator(".drafts .primary").click();
  await expect(page.locator(".calc-gun")).toHaveCount(1);
  await expect.poll(() => sent.at(-1)?.guns.length).toBe(1);
});

test("signed-in players can restore their own autosaved draft", async ({ browser }) => {
  const page = await open(browser, "a");
  const context = page.context();
  await page.goto("/");
  await page.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await page.locator(".leaflet-container").boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator(".calc-gun")).toHaveCount(1);
  const next = await context.newPage();
  await page.close();
  await next.goto("/");
  await next.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await expect(next.locator(".calc-gun")).toHaveCount(0);
  await next.locator(".more-btn").click();
  await next.locator(".acct-item", { hasText: "Черновики" }).click();
  await next.locator(".draft-row button").first().click();
  await next.locator(".drafts .primary").click();
  await expect(next.locator(".calc-gun")).toHaveCount(1);
});

test("the planner opens when safari refuses the connection to the overlay", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("sqp:tour", "done");
    const Real = window.EventSource;
    window.EventSource = class extends Real {
      constructor(url: string | URL, init?: EventSourceInit) {
        if (String(url).startsWith("http://127.0.0.1:17321"))
          throw new DOMException("The operation is insecure.", "SecurityError");
        super(url, init);
      }
    };
  });
  await page.addInitScript(overlayOn);
  await page.goto("/");
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForTimeout(300);
  await expect(page.locator(".crash")).toHaveCount(0);
  await expect(page.locator(".leaflet-container")).toBeVisible();
});
