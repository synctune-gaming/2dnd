/**
 * Game configuration constants.
 */

export const GAME_WIDTH = 640;
export const GAME_HEIGHT = 528; // 480 map + 48 HUD message bar
export const TILE_SIZE = 32;

/**
 * Debug mode: toggled via the [debug mode] checkbox above the game canvas, or
 * Ctrl/Cmd+Shift+D, which is the only way in the desktop app.
 * When enabled: shows a debug panel below the game with full action logs
 * and live state, prints to the browser console, and enables cheat keys
 * in battle (K = kill monster, H = full heal, P = restore MP,
 * G = +100 gold, L = level up, X = max XP).
 */
/** Returns true only for loopback-hosted local development. */
export function isLocalDev(): boolean {
  const host = globalThis.location?.hostname ?? "localhost";
  return host === "localhost"
    || host === "127.0.0.1"
    || host === "[::1]"
    || host.endsWith(".localhost");
}

/** The packaged desktop game, as opposed to the public website. */
export function isDesktopApp(): boolean {
  return globalThis.location?.origin === "app://2dnd";
}

let _debug = false;
type DebugListener = (on: boolean) => void;
const _listeners: DebugListener[] = [];

export function isDebug(): boolean {
  return _debug;
}
export function toggleDebug(): boolean {
  _debug = !_debug;
  _listeners.forEach((fn) => fn(_debug));
  return _debug;
}
export function setDebug(on: boolean): void {
  if (_debug !== on) {
    _debug = on;
    _listeners.forEach((fn) => fn(_debug));
  }
}
export function onDebugChanged(fn: DebugListener): void {
  _listeners.push(fn);
}
export function offDebugChanged(fn: DebugListener): void {
  const idx = _listeners.indexOf(fn);
  if (idx >= 0) _listeners.splice(idx, 1);
}
export function debugLog(...args: unknown[]): void {
  if (_debug) console.log("[DEBUG]", ...args);
}

// --- HTML Debug Panel ---

/** Maximum number of log lines to keep in the debug panel. */
const MAX_DEBUG_LOG_LINES = 200;

/** Cached DOM element references for the debug panel (avoid re-querying every call). */
let _debugLogEl: HTMLElement | null | undefined;
let _debugStateEl: HTMLElement | null | undefined;

function getDebugLogEl(): HTMLElement | null {
  if (_debugLogEl === undefined) _debugLogEl = document.getElementById("debug-log");
  return _debugLogEl;
}

function getDebugStateEl(): HTMLElement | null {
  if (_debugStateEl === undefined) _debugStateEl = document.getElementById("debug-state");
  return _debugStateEl;
}

/** Append a message to the HTML debug log panel. */
export function debugPanelLog(msg: string, isDebugMsg = false, cssClass?: string): void {
  const el = getDebugLogEl();
  if (!el) return;
  // Remove previous spacer if present
  const oldSpacer = el.querySelector(".log-spacer");
  if (oldSpacer) oldSpacer.remove();
  // Add the log line
  const line = document.createElement("div");
  line.textContent = msg;
  if (cssClass) line.className = cssClass;
  else if (isDebugMsg) line.className = "debug-msg";
  el.appendChild(line);
  // Trim oldest lines if over limit
  const lines = el.querySelectorAll("div:not(.log-spacer)");
  if (lines.length > MAX_DEBUG_LOG_LINES) {
    const toRemove = lines.length - MAX_DEBUG_LOG_LINES;
    for (let i = 0; i < toRemove; i++) lines[i].remove();
  }
  // Add trailing spacer for readability
  const spacer = document.createElement("div");
  spacer.className = "log-spacer";
  el.appendChild(spacer);
  // Auto-scroll to bottom
  el.scrollTop = el.scrollHeight;
}

/** Update the live state bar in the HTML debug panel. */
export function debugPanelState(info: string): void {
  const el = getDebugStateEl();
  if (!el) return;
  if (el.firstChild instanceof Text) {
    if (el.firstChild.data !== info) el.firstChild.data = info;
  } else if (el.textContent !== info) {
    el.textContent = info;
  }
}

/** Clear the HTML debug log panel (e.g. when entering a new scene). */
export function debugPanelClear(): void {
  const el = getDebugLogEl();
  if (!el) return;
  el.innerHTML = "";
}

// --- Debug Command Input ---

type DebugCommandHandler = (command: string, args: string) => void;
let _debugCommandHandler: DebugCommandHandler | null = null;

/** Register a command handler for the debug text input. Called by the active scene. */
export function setDebugCommandHandler(handler: DebugCommandHandler | null): void {
  _debugCommandHandler = handler;
}

/** Initialize the debug command input (called once on startup). Global commands work in every scene. */
export function initDebugCommandInput(globalCommands: ReadonlyMap<string, (args: string) => void> = new Map()): void {
  const input = document.getElementById("debug-cmd") as HTMLInputElement | null;
  if (!input) return;
  input.addEventListener("keydown", (e) => {
    e.stopPropagation(); // prevent Phaser from capturing keys while typing
    if (e.key === "Enter") {
      const raw = input.value.trim();
      input.value = "";
      if (!raw.startsWith("/")) {
        debugPanelLog(`Unknown command: ${raw}. For a list of commands try /help. Commands start with /`, true);
        return;
      }
      if (!_debug) {
        debugPanelLog("Debug mode is off!", true);
        return;
      }
      const parts = raw.slice(1).split(/\s+/);
      const cmd = parts[0].toLowerCase();
      const args = parts.slice(1).join(" ");
      const globalCommand = globalCommands.get(cmd);
      if (globalCommand) {
        globalCommand(args);
      } else if (_debugCommandHandler) {
        _debugCommandHandler(cmd, args);
      } else {
        debugPanelLog(`No active command handler.`, true);
      }
    }
  });
  // Prevent Phaser from stealing focus events  
  input.addEventListener("keyup", (e) => e.stopPropagation());
  input.addEventListener("keypress", (e) => e.stopPropagation());
}
