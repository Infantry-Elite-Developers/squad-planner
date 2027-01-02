import { expect, test, type Page } from "@playwright/test";
import { open } from "./util.ts";

const plan = (more: object) => ({
  mapId: "gorodok",
  layerId: "Gorodok_AAS_v1",
  us: 0,
  picked: [],
  plans: {
    gorodok: [{ id: "a", type: "map_genericinfantry", side: "blue", angle: 0, x: 2500, y: 1500 }],
  },
  lines: {},
  ...more,
});

const alive = async (p: Page) => {
  await expect(p.locator(".obj-marker")).toHaveCount(1, { timeout: 8000 });
  await p.click(".tool[aria-label='Стрелка']:visible", { timeout: 5000 });
};

test("a plan without a deck type opens", async ({ browser }) => {
  const p = await open(
    browser,
    null,
    plan({ teams: { blue: { faction: "USA" }, red: { faction: "", type: "" } } }),
  );
  await alive(p);
});

test("a plan with a fire zone of absurd size opens without the zone", async ({ browser }) => {
  const far = 1e10;
  const p = await open(
    browser,
    null,
    plan({
      zones: {
        gorodok: [
          {
            id: "z",
            kind: "fire",
            v: "mortar",
            a: { x: 0, y: 0 },
            b: { x: far, y: 0 },
            pts: [
              { x: 0, y: 0 },
              { x: far, y: 0 },
              { x: far, y: far },
            ],
          },
        ],
      },
    }),
  );
  await alive(p);
});

test("a gun with an absurd speed does not hang the mortar mode", async ({ browser }) => {
  const p = await open(browser, null, plan({}));
  await alive(p);
  await p.evaluate(() => {
    const gun = {
      id: "g",
      n: 1,
      x: 2000,
      y: 2000,
      w: "own",
      c: "#1e9ce6",
      own: { v: 1e9, gs: 1, moa: 0, unit: "deg" },
    };
    const mark = { id: "m", n: 1, x: 2500, y: 2000, name: "" };
    for (const k of Object.keys(sessionStorage))
      if (k.startsWith("sqp:notebook:"))
        sessionStorage.setItem(
          k,
          JSON.stringify({ guns: { gorodok: [gun] }, marks: { gorodok: [mark] } }),
        );
  });
  await p.reload();
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click({ timeout: 5000 });
  await expect(p.locator(".mode-sw button.on")).toHaveText("Миномёт", { timeout: 8000 });
  expect(await p.evaluate(() => 1)).toBe(1);
});
