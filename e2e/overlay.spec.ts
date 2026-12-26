import { open } from "./util.ts";
import { expect, test } from "@playwright/test";

type Plan = { marks: { aim?: string }[] };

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
  let plan: Plan | undefined;
  await page.addInitScript(() => {
    localStorage.setItem("sqp:tour", "done");
    localStorage.setItem("sqp:overlay-guide-seen", "1");
  });
  await page.route("http://127.0.0.1:17321/**", async (route) => {
    if (route.request().method() !== "POST") return route.abort();
    plan = route.request().postDataJSON();
    await route.fulfill({ status: 204 });
  });
  await page.goto("/");
  await page.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await page.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.click(x, y);
  await page.mouse.click(x + 100, y);
  const sight = page.locator(".calc-list li .calc-nums b").first();
  await expect(sight).toHaveText(/^\d+$/);
  await expect.poll(async () => plan?.marks[0]?.aim === (await sight.innerText())).toBe(true);
  const aim = plan!.marks[0].aim!;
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
    { ...plan!, mapId: "black_coast", layerId: "BlackCoast_RAAS_v1", picked: [] },
  );
  await overlay.goto("/overlay.html");
  await expect(overlay.locator(".calc-gun .cg-n")).toHaveText("1");
  await expect(overlay.locator(".shot strong")).toHaveText(aim);
  await overlay.locator(".mortar .section-title button").click();
  await overlay.setViewportSize({ width: 340, height: 190 });
  await expect(overlay.locator(".compact .shot strong")).toHaveText(aim);
  await expect(overlay.locator(".compact .shot strong")).toBeInViewport();
});

test("the overlay offer uses a published installer and stays accessible on mobile", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  await page.route("http://127.0.0.1:17321/**", (route) => route.abort());
  const file = "Squad-Planner-Overlay-Setup.exe";
  const download =
    "https://github.com/Infantry-Elite-Developers/squad-planner/releases/download/v1/" + file;
  let published = false;
  await page.route(
    "https://api.github.com/repos/Infantry-Elite-Developers/squad-planner/releases",
    (route) =>
      route.fulfill({
        json: [
          { assets: [] },
          {
            assets: published
              ? [{ name: file, state: "uploaded", browser_download_url: download }]
              : [],
          },
        ],
      }),
  );
  await page.goto("/");
  const entry = page.locator(".overlay-entry");
  const dialog = page.locator(".overlay-offer");
  await expect(entry).toHaveAttribute("data-new", "true");
  await entry.click();
  await expect(dialog).toContainText("Установщик ещё не опубликован");
  await expect(dialog.getByRole("link")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(entry).toHaveAttribute("data-new", "false");
  published = true;
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(entry).toBeHidden();
  await page.locator(".more-btn").click();
  await page.getByRole("button", { name: "Оверлей для Squad" }).click();
  await expect(dialog.getByRole("link")).toHaveAttribute("href", download);
  await expect(dialog).toBeInViewport({ ratio: 1 });
});

test("guest mortar survives reload without creating a draft", async ({ page, context }) => {
  await context.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
  await context.route("http://127.0.0.1:17321/**", (route) => route.abort());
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
  const sent: { guns: unknown[] }[] = [];
  await page.route("http://127.0.0.1:17321/**", async (route) => {
    if (route.request().method() !== "POST") return route.abort();
    sent.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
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
  await context.route("http://127.0.0.1:17321/**", (route) => route.abort());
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
  await page.goto("/");
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForTimeout(300);
  await expect(page.locator(".crash")).toHaveCount(0);
  await expect(page.locator(".leaflet-container")).toBeVisible();
});
