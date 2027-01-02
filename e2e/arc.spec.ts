import { expect, test } from "@playwright/test";
import { open, plain } from "./util.ts";

test("the arc picked for one kind of gun does not change the sight of another kind", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await plain(p);
  await p.evaluate(() => localStorage.setItem("sqp:ui", JSON.stringify({ calcGun: "ags17" })));
  await p.reload();
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  const box = (await p.locator(".leaflet-container").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.mouse.click(x - 60, y);
  await p.mouse.click(x + 60, y);
  const flip = p.locator(".calc-now .calc-flip");
  const pick = async (name: string) => {
    await p.locator(".calc-book .calc-cur").click();
    await p.locator(".calc-guns button", { hasText: name }).first().click();
  };
  await expect(flip).toHaveText("настилом");
  await flip.click();
  await expect(flip).toHaveText("навесом");
  await pick("МТ-ЛБ 6МА УБ-32");
  await expect(flip).toHaveText("настилом");
  await pick("AGS-17");
  await expect(flip).toHaveText("навесом");
  await p.reload();
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await p.locator(".calc-book .calc-row").first().click();
  await expect(flip).toHaveText("навесом");
});
