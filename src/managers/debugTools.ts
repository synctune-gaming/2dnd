import type * as Phaser from "phaser";
import {
  debugPanelLog, initDebugCommandInput, isDebug, isDesktopApp, isLocalDev, onDebugChanged, toggleDebug,
} from "../config";
import { createRandomCampaign, isRandomCampaignHero, parseCampaignRequest, CAMPAIGN_PHASES } from "../systems/randomCampaign";
import { persistSaveData, readSaveSlotData } from "../systems/save";
import { copySaveSlot, listSaveSlots } from "../systems/saveSlots";

/** A generated campaign replaces the autosave, so a real one is copied to a free slot first. */
function keepRealAutosave(): boolean {
  const current = readSaveSlotData("autosave");
  if (!current || isRandomCampaignHero(current.player.name)) return true;
  const free = listSaveSlots(true).find(({ kind, state }) => kind === "manual" && state === "empty");
  if (!free) {
    debugPanelLog("[JUMP] Stopped: your autosave is a real campaign and every save slot is full. Free a slot first.", true);
    return false;
  }
  const copied = copySaveSlot("autosave", free.slotId);
  debugPanelLog(`[JUMP] ${copied.message}`, true);
  return copied.ok;
}

/** Leave whatever is on screen and start a generated campaign, from any scene. */
export function jumpToRandomCampaign(game: Phaser.Game, args: string): void {
  const request = parseCampaignRequest(args, Math.random);
  if ("error" in request) {
    debugPanelLog(request.error, true);
    return;
  }
  const [current, ...others] = game.scene.getScenes(true);
  if (!current) {
    debugPanelLog("[JUMP] The game is still loading.", true);
    return;
  }
  if (!keepRealAutosave()) return;
  const { data, summary } = createRandomCampaign(request.phase, request.seed);
  const saved = persistSaveData("autosave", data, true);
  if (!saved.ok) {
    debugPanelLog(`[JUMP] ${saved.message}`, true);
    return;
  }
  for (const scene of others) scene.scene.stop();
  current.scene.start("OverworldScene", {
    player: data.player, defeatedBosses: new Set(data.defeatedBosses), codex: data.codex,
    timeStep: data.timeStep, weatherState: data.weatherState, savedSpecialNpcs: [],
  });
  document.getElementById("debug-cmd")?.blur();
  for (const line of summary) debugPanelLog(`[JUMP] ${line}`, true);
}

function installJumpControls(game: Phaser.Game): void {
  const phase = document.querySelector<HTMLSelectElement>("#debug-jump-phase");
  const button = document.querySelector<HTMLButtonElement>("#debug-jump");
  if (!phase || !button) return;
  phase.append(new Option("Any later phase", "any"), ...CAMPAIGN_PHASES.map((title, index) =>
    new Option(`${index + 1}. ${title}`, String(index + 1))));
  // The game listens for keys on the window; a focused control would share them.
  phase.addEventListener("change", () => phase.blur());
  button.addEventListener("click", () => {
    button.blur();
    jumpToRandomCampaign(game, phase.value);
  });
}

/**
 * Wire the debug toggle, panel and commands. Local development always shows the toggle;
 * the desktop app reveals it with Ctrl+Shift+D (Cmd+Shift+D on a Mac); the website never does.
 * Install before the game's own input so the shortcut does not also steer the hero.
 */
export function installDebugTools(game: Phaser.Game): void {
  const byId = (id: string): HTMLElement | null => document.getElementById(id);
  const toggle = byId("debug-toggle");
  const checkbox = byId("debug-checkbox") as HTMLInputElement | null;
  const show = (element: HTMLElement | null, visible: boolean): void => {
    if (element) element.style.display = visible ? "" : "none";
  };
  const allowed = isLocalDev() || isDesktopApp();
  show(toggle, isLocalDev());
  if (!allowed) return;

  const sync = (on: boolean): void => {
    if (checkbox) checkbox.checked = on;
    const label = byId("debug-label");
    if (label) label.style.color = on ? "#00ff00" : "#555";
    for (const id of ["debug-panel", "debug-cheats"]) {
      const element = byId(id);
      if (element) element.style.display = on ? "block" : "none";
    }
    if (on) show(toggle, true);
  };
  checkbox?.addEventListener("change", () => {
    toggleDebug();
    // Otherwise the Space that starts the game would untick the box.
    checkbox.blur();
  });
  window.addEventListener("keydown", (event) => {
    if (event.code !== "KeyD" || !event.shiftKey || !(event.ctrlKey || event.metaKey) || event.repeat) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    toggleDebug();
  }, true);
  onDebugChanged(sync);
  sync(isDebug());
  initDebugCommandInput(new Map([["jump", (args) => jumpToRandomCampaign(game, args)]]));
  installJumpControls(game);
}
