import { expect, test } from "@playwright/test";
import type { Plan } from "../src/overlay/state";

test("the overlay keeps the planner sight and gun marker in sync", async ({ page }) => {
  let plan: Plan | undefined;
  await page.addInitScript(() => localStorage.setItem("sqp:tour", "done"));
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
