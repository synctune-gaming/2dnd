import { expect, test, type Page } from "@playwright/test";
import { PATCH_NOTES } from "../src/data/patchNotes";
import { pressGameKey } from "./helpers/input";
import { clickLayoutItem, expectCleanLayout, readLayoutReport } from "./helpers/layout";
import { installMinigameGamepad, minigameCancel } from "./helpers/minigames";

const state = (page: Page) => page.locator("#debug-state");

async function openTitle(page: Page, textScale = 1): Promise<void> {
  await page.addInitScript((scale) => {
    localStorage.setItem("2dnd_preferences", JSON.stringify({ version: 4, accessibility: { textScale: scale, reducedMotion: true } }));
  }, textScale);
  await page.goto("game.html");
  await expect(state(page)).toContainText("BOOT | Screen: title");
}

const visibleSections = async (page: Page): Promise<string[]> =>
  (await readLayoutReport(page)).groups["whats-new"]!.items.map(({ id }) => id).filter((id) => id.startsWith("whats-new-section-"));

for (const textScale of [1, 1.5]) {
  test(`What's New shows every latest change at ${textScale}x text`, async ({ page }) => {
    await openTitle(page, textScale);
    await expectCleanLayout(page);
    await clickLayoutItem(page, "title-whats-new");
    await expect(state(page)).toContainText("[WHATS_NEW]");
    const seen = new Set<string>();
    for (let index = 0; index < PATCH_NOTES.changes.length; index += 1) {
      await page.waitForTimeout(150);
      await expectCleanLayout(page);
      await page.screenshot({ path: test.info().outputPath(`whats-new-${textScale}-${index}.png`) });
      (await visibleSections(page)).forEach((id) => seen.add(id));
      if (seen.size === PATCH_NOTES.changes.length) break;
      await pressGameKey(page, "ArrowRight");
    }
    expect(seen.size).toBe(PATCH_NOTES.changes.length);
    await clickLayoutItem(page, "whats-new-close");
    await expect(state(page)).not.toContainText("[WHATS_NEW]");
  });
}

test("the desktop title offers a ready patch and a controller can leave the page", async ({ page }) => {
  await installMinigameGamepad(page);
  await page.addInitScript(() => {
    const calls: string[] = [];
    Object.assign(window, { __patchCalls: calls });
    Object.defineProperty(window, "desktop", { value: {
      getState: async () => ({ appVersion: "2.0.0", isFullscreen: false, logPath: "", platform: "other" }),
      toggleFullscreen: async () => false, onFullscreenChanged: () => () => {}, quitApp: () => {}, reportError: () => {},
      getPatchStatus: async () => ({ phase: "ready", version: "9.9.9" }), onPatchStatusChanged: () => () => {},
      checkForPatch: () => calls.push("check"), applyPatch: () => calls.push("apply"), reportReady: () => calls.push("ready"),
    } });
  });
  await openTitle(page);
  await clickLayoutItem(page, "title-whats-new");
  await expect(state(page)).toContainText("[WHATS_NEW]");
  await expectCleanLayout(page);
  await page.screenshot({ path: test.info().outputPath("whats-new-ready.png") });
  await clickLayoutItem(page, "whats-new-action");
  await expect.poll(() => page.evaluate(() => (window as unknown as { __patchCalls: string[] }).__patchCalls)).toEqual(["ready", "apply"]);
  await minigameCancel(page, "gamepad");
  await expect(state(page)).not.toContainText("[WHATS_NEW]");
});
