import { expect, test, type Page } from "@playwright/test";
import { api, count, online, open, place, plan, tactics, uniq } from "./util.ts";

const at = (p: Page) => p.locator(".ph.on .ph-n, .ph.active .ph-n").first().textContent();

async function phases(p: Page) {
  await place(p, 520, 420);
  await p.locator(".ph-add").click();
  await place(p, 620, 420);
  await expect.poll(() => count(p)).toBe(2);
}

async function goesToThePhase(p: Page) {
  const second = await at(p);
  await p.locator(".ph .ph-n").first().click();
  await expect.poll(() => count(p)).toBe(1);
  const first = await at(p);
  await p.keyboard.press("Control+z");
  await expect.poll(() => at(p)).toBe(second);
  await expect.poll(() => count(p)).toBe(1);
  await p.locator(".ph .ph-n").first().click();
  await p.keyboard.press("Control+y");
  await expect.poll(() => at(p)).toBe(second);
  await expect.poll(() => count(p)).toBe(2);
  await p.locator(".ph-add").click();
  await expect(p.locator(".ph")).toHaveCount(3);
  await p.keyboard.press("Control+z");
  await expect(p.locator(".ph")).toHaveCount(2);
  await expect.poll(() => at(p)).toBe(second);
  expect(first).not.toBe(second);
}

async function room(browser: Parameters<typeof open>[0]) {
  const name = uniq("E2E undo");
  const p = await open(browser, "a");
  await api(p, "POST", "/api/tactics", { name, plan: { ...plan(), o: [] } });
  await p.reload();
  await tactics(p);
  await online(p, name, "Редактировать вместе онлайн");
  await expect(p.locator(".live-bar .live-txt")).toHaveText("Онлайн");
  return p;
}

test("undo and redo open the phase they change", async ({ browser }) => {
  const p = await open(browser, null);
  await phases(p);
  await goesToThePhase(p);
});

test("undo and redo open the phase they change online too", async ({ browser }) => {
  const p = await room(browser);
  await phases(p);
  await goesToThePhase(p);
});

test("online one undo takes back exactly one action", async ({ browser }) => {
  const p = await room(browser);
  await place(p, 460, 420);
  await p.waitForTimeout(700);
  await p
    .locator(".lib-h", { hasText: "Пехота" })
    .locator("xpath=following-sibling::div[1]")
    .locator(".obj")
    .first()
    .click();
  await p.mouse.click(560, 420);
  await p.waitForTimeout(150);
  await p.mouse.click(660, 420);
  await p.keyboard.press("Escape");
  await expect.poll(() => count(p)).toBe(3);
  await p.keyboard.press("Control+z");
  await expect.poll(() => count(p)).toBe(2);
  await p.keyboard.press("Control+y");
  await expect.poll(() => count(p)).toBe(3);
  await p.locator("button.tool[aria-label='Ластик']:visible").click();
  await p.mouse.move(420, 420);
  await p.mouse.down();
  for (const x of [460, 560, 660]) {
    await p.mouse.move(x, 420, { steps: 6 });
    await p.waitForTimeout(700);
  }
  await p.mouse.up();
  await expect.poll(() => count(p)).toBe(0);
  await p.keyboard.press("Escape");
  await p.keyboard.press("Control+z");
  await expect.poll(() => count(p)).toBe(3);
});
