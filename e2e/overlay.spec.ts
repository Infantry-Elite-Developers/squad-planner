import { expect, test } from "@playwright/test";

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
