import {
  expect,
  test,
  type ElectronApplication,
} from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closeDesktop, launchDesktop, resizeDesktop } from "./helpers/desktop";
import { ON_SLOW_RUNNER } from "./helpers/slowRunner";
import {
  MINIGAME_TEST_WEATHER,
  continueMinigameFixture,
  crownFixtureSeed,
  finishArcheryFixture,
  finishRegattaFixture,
  installMinigameGamepad,
  minigameBrowserErrors,
  minigameCancel,
  minigameConfirm,
  minigameFixture,
  openMinigameFixture,
  readMinigameSave,
  seedMinigamePage,
  waitMinigameState,
} from "../e2e/helpers/minigames";
import type { MinigameVenueId } from "../src/data/minigames";
import type { MinigameTestSource } from "../e2e/helpers/minigames";

if (ON_SLOW_RUNNER) test.describe.configure({ timeout: 480_000 });

for (const [venueId, expectedPayout] of [
  ["willowInnTable", 10],
  ["willowdaleRange", 13],
  ["sandportRegatta", 15],
] as const satisfies readonly (readonly [MinigameVenueId, number])[]) {
  for (const source of ["keyboard", "touch", "gamepad"] as const satisfies readonly MinigameTestSource[]) {
    test(`${venueId} persists actual ${source} play and once-only results in Electron`, async () => {
      const directory = await mkdtemp(join(tmpdir(), "2dnd-minigame-electron-"));
      let application: ElectronApplication | undefined;
      try {
        application = await launchDesktop(directory);
        const page = await application.firstWindow();
        if (ON_SLOW_RUNNER) page.setDefaultTimeout(90_000);
        await resizeDesktop(application);
        const errors = minigameBrowserErrors(page);
        await expect.poll(() => page.evaluate(() => location.origin)).toBe("app://2dnd");
        await waitMinigameState(page, "BOOT | Screen: title");
        await installMinigameGamepad(page);
        const fixture = minigameFixture(venueId, venueId === "willowInnTable" ? crownFixtureSeed() : 167);
        if (venueId === "sandportRegatta") {
          fixture.weatherState = { current: MINIGAME_TEST_WEATHER, stepsUntilChange: 40 };
        }
        await seedMinigamePage(page, fixture, source);
        await openMinigameFixture(page, source);
        const started = await readMinigameSave(page);
        expect(started.player.gold).toBe(995);
        const pending = started.player.progression.minigames.pending;
        await page.reload({ waitUntil: "networkidle" });
        await continueMinigameFixture(page);
        await waitMinigameState(page, "[MINIGAME_VIEW:game]");
        expect((await readMinigameSave(page)).player.progression.minigames.pending).toEqual(pending);
        if (venueId === "willowInnTable") {
          for (let index = 0; index < 4; index += 1) await minigameConfirm(page, source);
        } else if (venueId === "willowdaleRange") {
          await finishArcheryFixture(page, source);
        } else {
          await finishRegattaFixture(page, source);
        }
        await waitMinigameState(page, "[MINIGAME_VIEW:result]");
        const settled = await readMinigameSave(page);
        expect(settled.player.gold).toBe(995 + expectedPayout);
        expect(settled.player.progression.minigames.history).toHaveLength(1);
        const receipt = settled.player.progression.minigames.pending?.receipt;
        await page.reload({ waitUntil: "networkidle" });
        await continueMinigameFixture(page);
        await waitMinigameState(page, "[MINIGAME_VIEW:result]");
        const resumed = await readMinigameSave(page);
        expect(resumed.player.progression.minigames.pending?.receipt).toEqual(receipt);
        expect(resumed.player.gold).toBe(995 + expectedPayout);
        await minigameCancel(page, source);
        await expect(page.locator("#debug-state")).not.toContainText("[MINIGAME:");
        await expect(page.locator("#minigame-live-region")).toHaveCount(0);
        expect((await readMinigameSave(page)).player.progression.minigames.pending).toBeNull();
        expect(errors).toEqual([]);
      } finally {
        if (application) await closeDesktop(application);
        await rm(directory, { recursive: true, force: true });
      }
    });
  }
}
