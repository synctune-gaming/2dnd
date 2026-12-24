/**
 * 2D&D - Main entry point.
 * A browser-based JRPG with Dragon Quest gameplay and D&D mechanics.
 */

import * as Phaser from "phaser";
import { BootScene } from "./scenes/Boot";
import { OverworldScene } from "./scenes/Overworld";
import { BattleScene } from "./scenes/Battle";
import { ShopScene } from "./scenes/Shop";
import { CodexScene } from "./scenes/Codex";
import { EndingScene } from "./scenes/Ending";
import { CutsceneScene } from "./scenes/Cutscene";
import { DefeatScene } from "./scenes/Defeat";
import {
  GAME_WIDTH,
  GAME_HEIGHT,
  debugLog,
} from "./config";
import { installSharpDisplay } from "./renderers/sharpDisplay";
import { installTextPlates } from "./renderers/textPlates";
import { installDebugTools } from "./managers/debugTools";
import { SemanticInputRuntime } from "./managers/input";
import { getInputPromptSource, inputPromptSource } from "./systems/input";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "game-container",
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  pixelArt: true,
  sdfShapes: false,
  backgroundColor: "#111111",
  audio: { noAudio: true },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    zoom: 6,
  },
  scene: [
    BootScene,
    OverworldScene,
    BattleScene,
    ShopScene,
    CodexScene,
    CutsceneScene,
    EndingScene,
    DefeatScene,
  ],
};

installTextPlates();
const game = new Phaser.Game(config);
installDebugTools(game);
const semanticInput = new SemanticInputRuntime(game);
semanticInput.start();
let disposeSharpDisplay: (() => void) | undefined;
game.events.once(Phaser.Core.Events.READY, () => { disposeSharpDisplay = installSharpDisplay(game); });
let disposeDesktopListener: (() => void) | undefined;
const formatRendererError = (value: unknown): string => {
  if (value instanceof Error) return value.stack ?? value.message;
  return String(value);
};
const handleRendererError = (event: ErrorEvent): void => {
  window.desktop?.reportError(
    `Unhandled error: ${formatRendererError(event.error ?? event.message)}`,
  );
};
const handleRendererRejection = (event: PromiseRejectionEvent): void => {
  window.desktop?.reportError(
    `Unhandled rejection: ${formatRendererError(event.reason)}`,
  );
};
window.addEventListener("error", handleRendererError);
window.addEventListener("unhandledrejection", handleRendererRejection);
window.addEventListener("beforeunload", () => {
  window.removeEventListener("error", handleRendererError);
  window.removeEventListener("unhandledrejection", handleRendererRejection);
  disposeDesktopListener?.();
  disposeSharpDisplay?.();
  semanticInput.destroy();
}, { once: true });

const controlsToggle = document.getElementById(
  "controls-toggle",
) as HTMLButtonElement | null;
const controlsPanel = document.getElementById("controls-panel");
controlsToggle?.addEventListener("click", () => {
  controlsPanel?.classList.toggle("collapsed");
  const collapsed = controlsPanel?.classList.contains("collapsed") ?? true;
  controlsToggle.textContent = collapsed ? "?" : "? Controls";
  controlsToggle.setAttribute("aria-expanded", String(!collapsed));
  controlsToggle.setAttribute(
    "title",
    collapsed ? "Show keyboard controls" : "Hide keyboard controls",
  );
});

const desktopFullscreen = document.getElementById(
  "desktop-fullscreen",
) as HTMLButtonElement | null;
if (window.desktop && desktopFullscreen) {
  desktopFullscreen.style.display = "block";
  let currentFullscreen = false;
  const updateFullscreenLabel = (isFullscreen: boolean): void => {
    currentFullscreen = isFullscreen;
    const suffix = getInputPromptSource() === "gamepad" ? " (cursor)" : " (F11)";
    desktopFullscreen.textContent = isFullscreen
      ? `Windowed${suffix}`
      : `Fullscreen${suffix}`;
    desktopFullscreen.title = `Toggle fullscreen${suffix}`;
    desktopFullscreen.setAttribute("aria-pressed", String(isFullscreen));
  };
  window.desktop.getState()
    .then((state) => updateFullscreenLabel(state.isFullscreen))
    .catch((error: unknown) => {
      desktopFullscreen.disabled = true;
      desktopFullscreen.title = "Fullscreen control unavailable";
      debugLog("[desktop] Failed to read window state", error);
    });
  const toggleFullscreen = (): void => {
    // A focused button would swallow the next Space or Enter and leave fullscreen again.
    desktopFullscreen.blur();
    window.desktop?.toggleFullscreen()
      .then(updateFullscreenLabel)
      .catch((error: unknown) => {
        debugLog("[desktop] Failed to toggle fullscreen", error);
      });
  };
  const handleFullscreenShortcut = (event: KeyboardEvent): void => {
    if (event.key !== "F11") return;
    event.preventDefault();
    toggleFullscreen();
  };
  desktopFullscreen.addEventListener("click", toggleFullscreen);
  document.addEventListener("keydown", handleFullscreenShortcut);
  const disposeFullscreenChange = window.desktop.onFullscreenChanged(
    updateFullscreenLabel,
  );
  const disposePromptChange = inputPromptSource.subscribe(() => {
    updateFullscreenLabel(currentFullscreen);
  });
  disposeDesktopListener = () => {
    disposeFullscreenChange();
    disposePromptChange();
    desktopFullscreen.removeEventListener("click", toggleFullscreen);
    document.removeEventListener("keydown", handleFullscreenShortcut);
  };
}

// Clicking on the game canvas should blur the debug command input
// so that Phaser regains keyboard focus
const gameContainer = document.getElementById("game-container");
const debugCmd = document.getElementById("debug-cmd") as HTMLInputElement | null;
if (gameContainer && debugCmd) {
  gameContainer.addEventListener("pointerdown", () => {
    if (document.activeElement === debugCmd) {
      debugCmd.blur();
    }
  });
}
