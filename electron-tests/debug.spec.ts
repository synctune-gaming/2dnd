import { expect, test, type ElectronApplication } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closeDesktop, launchDesktop, monitorRendererErrors, waitForState } from "./helpers/desktop";

test("the desktop app keeps debug mode hidden until its shortcut is pressed", async () => {
  const directory = await mkdtemp(join(tmpdir(), "2dnd-debug-electron-"));
  let application: ElectronApplication | undefined;
  try {
    application = await launchDesktop(directory);
    const page = await application.firstWindow();
    const errors = monitorRendererErrors(page);
    await waitForState(page, "BOOT | Screen: title");
    await expect(page.locator("#debug-toggle")).toBeHidden();
    await expect(page.locator("#debug-panel")).toBeHidden();

    await page.keyboard.press("Control+Shift+D");
    await expect(page.locator("#debug-toggle")).toBeVisible();
    await expect(page.locator("#debug-panel")).toBeVisible();
    await page.locator("#debug-cmd").fill("/jump 5 42");
    await page.locator("#debug-cmd").press("Enter");
    await waitForState(page, "OVERWORLD");
    await expect(page.locator("#debug-log")).toContainText("replay with /jump 5 42");

    await page.keyboard.press("Control+Shift+D");
    await expect(page.locator("#debug-panel")).toBeHidden();
    expect(errors).toEqual([]);
  } finally {
    if (application) await closeDesktop(application);
    await rm(directory, { recursive: true, force: true });
  }
});
