import { expect, test, type Page } from "@playwright/test";
import { COLISEUM_CHUNK_INDEX, COLISEUM_CITY_ID } from "../src/data/themedCities";
import type { SaveData } from "../src/systems/save";
import { pressGameKey } from "./helpers/input";
import { expectCleanLayout } from "./helpers/layout";
import { readMinigameSave, seedMinigamePage, waitMinigameState } from "./helpers/minigames";
import { placedFixture } from "./helpers/placement";

const pageErrors = new WeakMap<Page, string[]>();

test.beforeEach(({ page }) => {
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on("pageerror", (error) => errors.push(error.message));
});

test.afterEach(({ page }) => {
  expect(pageErrors.get(page)).toEqual([]);
});

async function start(page: Page, fixture: SaveData, reducedMotion = true): Promise<void> {
  await page.goto("game.html", { waitUntil: "domcontentloaded" });
  await seedMinigamePage(page, fixture, "keyboard", { reducedMotion });
}

/** The city fades in on arrival, for longer than any fixed wait on a slow machine. */
async function captureSettled(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<Buffer> {
  let latest = await page.screenshot({ clip });
  let unchanged = 0;
  await expect.poll(async () => {
    const next = await page.screenshot({ clip });
    unchanged = next.equals(latest) ? unchanged + 1 : 0;
    latest = next;
    return unchanged;
  }, { intervals: [200] }).toBeGreaterThanOrEqual(3);
  return latest;
}

test("a sealed alcove opens once its riddle is answered", async ({ page }) => {
  await start(page, placedFixture({ dungeonId: "gloamveil_catacombs", level: 2, x: 10, y: 1 }));
  await pressGameKey(page, "Space");
  await expect.poll(async () => (await readMinigameSave(page)).player.progression.puzzles["gloamveil_epitaphs"])
    .toEqual({ progress: [1], solved: true });
  expect((await readMinigameSave(page)).player.gold).toBeGreaterThan(placedFixture({ dungeonId: "gloamveil_catacombs", level: 2, x: 10, y: 1 }).player.gold);
});

test("the coliseum sells an entry and keeps the run across a reload", async ({ page }) => {
  const fixture = placedFixture({ cityId: COLISEUM_CITY_ID, level: COLISEUM_CHUNK_INDEX, x: 9, y: 8 });
  const { gold } = fixture.player;
  await start(page, fixture);
  await pressGameKey(page, "Space");
  await page.waitForTimeout(200);
  await expectCleanLayout(page);
  await pressGameKey(page, "Enter");
  await waitMinigameState(page, "[COLISEUM:bronze:1:0:0]");
  await expectCleanLayout(page);
  expect((await readMinigameSave(page)).player.gold).toBe(gold - 20);

  await page.reload({ waitUntil: "domcontentloaded" });
  await waitMinigameState(page, "BOOT | Screen: title");
  await pressGameKey(page, "Enter");
  await waitMinigameState(page, "[COLISEUM:bronze:1:0:0]");
  await pressGameKey(page, "Enter");
  await waitMinigameState(page, "BATTLE");
});

test("withdrawing ends the run without a refund", async ({ page }) => {
  const fixture = placedFixture({ cityId: COLISEUM_CITY_ID, level: COLISEUM_CHUNK_INDEX, x: 9, y: 9 });
  fixture.player.progression.coliseum = { wonCupIds: ["bronze"], eternalTier: 0, active: { leagueId: "silver", round: 3, tier: 0 } };
  await start(page, fixture);
  await waitMinigameState(page, "[COLISEUM:silver:4:1:0]");
  await pressGameKey(page, "Escape");
  await expect.poll(async () => (await readMinigameSave(page)).player.progression.coliseum.active).toBeNull();
  expect((await readMinigameSave(page)).player.gold).toBe(fixture.player.gold);
});

for (const reducedMotion of [false, true]) {
  test(`talking ${reducedMotion ? "keeps the map still with" : "moves the camera without"} reduced motion`, async ({ page }) => {
    await start(page, placedFixture({ cityId: "thalassar_city", level: 0, x: 6, y: 1 }), reducedMotion);
    const canvas = page.locator("#game-container canvas");
    const corner = { x: 0, y: 300, width: 60, height: 60 };
    const box = (await canvas.boundingBox())!;
    const clip = { ...corner, x: box.x + corner.x, y: box.y + corner.y };
    const before = await captureSettled(page, clip);
    await pressGameKey(page, "Space");
    await page.waitForTimeout(900);
    const during = await page.screenshot({ clip });
    expect(during.equals(before)).toBe(reducedMotion);
    await expectCleanLayout(page);
    for (let press = 0; press < 3; press++) {
      await pressGameKey(page, "Space");
      await page.waitForTimeout(150);
      if ((await page.locator("#dialogue-status").count()) === 0) break;
    }
    await expect.poll(async () => (await page.screenshot({ clip })).equals(before)).toBe(true);
  });
}
