import { expect, test } from "@playwright/test";
import { open, plain } from "./util.ts";

test("the range of a gun is said to be for flat ground", async ({ browser }) => {
  const p = await open(browser, null);
  await plain(p);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await expect(p.locator(".calc-note").first()).toHaveText(
    "Дальность по ровной земле 51–1237 м. Прицел с учётом высот",
  );
});
