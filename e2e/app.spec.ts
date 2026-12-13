test("a repair station from the fob list goes on the map", async ({ browser }) => {
  const p = await open(browser, null, {
    ...invasion("albasrah", "AlBasrah_AAS_v2"),
    us: 0,
    teams: {
      blue: { faction: "USA", type: "Combined Arms" },
      red: { faction: "", type: "" },
    },
  });
  await p.click(".sidebar .tab:has-text('Фракции')");
  const row = p
    .locator(".unit li.pick")
    .filter({ has: p.locator(".pick-name", { hasText: "Ремонтная станция" }) });
  await expect(row.locator("img")).toHaveAttribute("src", /deployable_repairstation\.svg$/);
  await row.click();
  await p.mouse.click(700, 420);
  await p.keyboard.press("Escape");
  expect(await count(p)).toBe(1);
  await p.click(".sidebar .tab:has-text('Фракции')");
  await expect(row.locator(".unit-n")).toHaveText("1/1");
});

test("the calculator aims from the mortar, a target on an icon gets a name that survives a reload", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await place(p, 700, 420);
  const calc = ".dock-bar button[aria-label='Калькулятор']";
  await p.click(calc);
  await expect(p.locator(".calc-tab")).toBeVisible();
  await expect(p.locator(".calc-book")).not.toHaveClass(/open/);
  await p.mouse.click(600, 420);
  await expect(p.locator(".calc-gun")).toBeVisible();
  await p.mouse.click(700, 420);
  await expect(p.locator(".calc-mark")).toHaveCount(1);
  await expect(p.locator(".calc-label .cl-aim")).toHaveText(/^\d{3,4}$/);
  await expect(p.locator(".calc-tab b")).toHaveText("1");
  await p.locator(".calc-mark").click();
  const name = p.locator(".calc-book.open .calc-list input");
  await expect(name).toBeFocused();
  await p.keyboard.type("HAB у моста");
  await p.keyboard.press("Enter");
  await expect(p.locator(".calc-label .cl-name")).toHaveText("HAB у моста");
  await expect(p.locator(".calc-list .calc-nums b")).toHaveText(/^\d{3,4}$/);
  await p.reload();
  await p.click(calc);
  await expect(p.locator(".calc-label .cl-name")).toHaveText("HAB у моста");
  await p.locator(".calc-mark").click({ button: "right" });
  await expect(p.locator(".calc-mark")).toHaveCount(0);
  await expect(p.locator(".calc-gun")).toBeVisible();
  expect(await count(p)).toBe(1);
  await p.click(".dock-pop .calc-what");
  await expect(p.locator(".dock-pop .calc-legend li")).toHaveCount(10);
  await p.click(".dock-bar button[aria-label='Управление (?)']");
  await expect(p.locator(".keys .calc-legend li")).toHaveCount(10);
});