import { expect, test, type Page } from "@playwright/test";

async function command(page: Page, text: string): Promise<void> {
  await page.locator("#debug-cmd").fill(text);
  await page.locator("#debug-cmd").press("Enter");
}

function readSaves(page: Page): Promise<{ autosave: string | undefined; kept: string[]; companions: number }> {
  return page.evaluate(async () => {
    const path = "/2dnd/src/systems/save.ts";
    const { loadGame } = await import(path);
    const autosave = loadGame("autosave")?.player;
    return {
      autosave: autosave?.name,
      kept: ["manual-1", "manual-2", "manual-3"].flatMap((id) => loadGame(id)?.player.name ?? []),
      companions: autosave?.party.companions.length ?? 0,
    };
  });
}

test("debug mode jumps to later phases from any scene without losing a real campaign", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("game.html");
  const state = page.locator("#debug-state");
  await expect(page.locator("#debug-panel")).toBeHidden();
  await page.keyboard.press("Control+Shift+D");
  await expect(page.locator("#debug-panel")).toBeVisible();
  await expect(page.locator("#debug-checkbox")).toBeChecked();
  await expect(state).toContainText("BOOT");

  await page.evaluate(async () => {
    const paths = ["save", "player", "codex"].map((name) => `/2dnd/src/systems/${name}.ts`);
    const [save, player, codex] = await Promise.all(paths.map((path) => import(path)));
    const stats = { strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 };
    save.saveGame(player.createPlayer("Mock Hero", stats, "knight"), new Set(), codex.createCodex(), "knight");
  });
  await command(page, "/jump 6 1234");
  await expect(state).toContainText("OVERWORLD");
  await expect.poll(async () => (await readSaves(page)).autosave).toBe("Test 6-1234");
  const saves = await readSaves(page);
  expect(saves.kept).toEqual(["Mock Hero"]);
  expect(saves.companions).toBeGreaterThanOrEqual(2);
  await expect(page.locator("#debug-log")).toContainText("replay with /jump 6 1234");

  await command(page, "/spawn slime");
  await expect(state).toContainText("BATTLE");
  await page.locator("#debug-jump-phase").selectOption({ label: "8. After the story" });
  await page.locator("#debug-jump").click();
  await expect(state).toContainText("OVERWORLD");
  await expect.poll(async () => (await readSaves(page)).autosave).toMatch(/^Test 8-\d+$/);
  expect((await readSaves(page)).kept).toEqual(["Mock Hero"]);

  await command(page, "/jump 99");
  await expect(page.locator("#debug-log")).toContainText("Usage: /jump");
  expect(errors).toEqual([]);
});
