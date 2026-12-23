import { expect, test, type Page } from "@playwright/test";
import { COLISEUM_CHUNK_INDEX, COLISEUM_CITY_ID } from "../src/data/themedCities";
import { createCompanionState } from "../src/systems/party";
import type { SaveData } from "../src/systems/save";
import { expectCleanLayout, readLayoutReport } from "./helpers/layout";
import { installMinigameGamepad, minigameCancel, minigameConfirm, minigamePad, readMinigameSave, seedMinigamePage, waitMinigameState } from "./helpers/minigames";
import { placedFixture } from "./helpers/placement";

async function start(page: Page, fixture: SaveData): Promise<void> {
  await installMinigameGamepad(page);
  await page.goto("game.html", { waitUntil: "domcontentloaded" });
  await seedMinigamePage(page, fixture, "gamepad");
}

const overlayOpen = async (page: Page, id: string): Promise<boolean> => id in (await readLayoutReport(page)).groups;

test("a controller solves a puzzle and feels it", async ({ page }) => {
  await start(page, placedFixture({ dungeonId: "gloamveil_catacombs", level: 2, x: 10, y: 1 }));
  await minigameConfirm(page, "gamepad");
  await expect.poll(async () => (await readMinigameSave(page)).player.progression.puzzles["gloamveil_epitaphs"]?.solved).toBe(true);
  await expect(page.locator("html")).toHaveAttribute("data-rumbles", "1");
});

test("a controller enters a cup and withdraws", async ({ page }) => {
  await start(page, placedFixture({ cityId: COLISEUM_CITY_ID, level: COLISEUM_CHUNK_INDEX, x: 9, y: 8 }));
  await minigameConfirm(page, "gamepad");
  await page.waitForTimeout(200);
  await expectCleanLayout(page);
  await minigameConfirm(page, "gamepad");
  await waitMinigameState(page, "[COLISEUM:bronze:1:0:0]");
  await minigameCancel(page, "gamepad");
  await expect.poll(async () => (await readMinigameSave(page)).player.progression.coliseum.active).toBeNull();
});

test("shoulder buttons open and close the map, journal and party", async ({ page }) => {
  const fixture = placedFixture({ cityId: COLISEUM_CITY_ID, level: 0, x: 9, y: 8 });
  fixture.player.party.companions = [createCompanionState("guardian", 3)];
  await start(page, fixture);
  for (const [button, id] of [[4, "city-map"], [5, "quest-journal"]] as const) {
    await minigamePad(page, button);
    await expect.poll(() => overlayOpen(page, id)).toBe(true);
    await expectCleanLayout(page);
    await minigameCancel(page, "gamepad");
    await expect.poll(() => overlayOpen(page, id)).toBe(false);
  }
  await minigamePad(page, 6);
  await waitMinigameState(page, "[PARTY:");
  await minigameCancel(page, "gamepad");
  await expect(page.locator("#debug-state")).not.toContainText("[PARTY:");
  await expect(page.locator("#debug-state")).toContainText("Pos: (9,8)");
});
