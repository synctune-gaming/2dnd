export const INPUT_ACTIONS = [
  "moveUp",
  "moveDown",
  "moveLeft",
  "moveRight",
  "navigateUp",
  "navigateDown",
  "navigateLeft",
  "navigateRight",
  "confirm",
  "cancel",
  "interact",
  "openMenu",
  "openJournal",
  "openParty",
  "openCodex",
  "openAchievements",
  "openGathering",
  "openCrafting",
  "openTips",
  "openSettings",
  "openMap",
  "openEquipment",
  "toggleMount",
  "battleAttack",
  "battleAbilities",
  "battleSpells",
  "battleItems",
  "battleDefend",
  "battleFlee",
  "battleTargetPrevious",
  "battleTargetNext",
  "battleLogUp",
  "battleLogDown",
  "battleToggleLog",
  "battleToggleVitals",
  "fastForwardDice",
  "settingsDiceFrequency",
  "settingsDiceSpeed",
  "cutsceneAdvance",
  "cutsceneSkip",
  "inventoryPrevious",
  "inventoryNext",
  "inventoryPagePrevious",
  "inventoryPageNext",
  "inventoryFirst",
  "inventoryLast",
  "inventoryPrimary",
  "inventoryTransfer",
  "inventoryCycleSort",
  "inventoryCycleFilter",
  "inventorySearch",
  "inventoryClearSearch",
  "inventoryNextTarget",
  "codexSearch",
  "codexCategoryPrevious",
  "codexCategoryNext",
] as const;

export type InputAction = (typeof INPUT_ACTIONS)[number];

export type InputSource = "keyboard" | "pointer" | "gamepad" | "touch";

export const DIRECTION_ICONS = { up: "↑", down: "↓", left: "←", right: "→" } as const;
export const FACE_BUTTON_ICONS = { up: "◉↑", down: "◉↓", left: "◉←", right: "◉→" } as const;

export function shouldShowTouchControls(
  visibility: "auto" | "on" | "off",
  touchDevice: boolean,
  nativeDesktop: boolean,
): boolean {
  return !nativeDesktop && (visibility === "on" || visibility === "auto" && touchDevice);
}

export function resolveControlPromptSource(
  source: InputSource,
  preference: InputSource | "auto",
  nativeDesktop: boolean,
): InputSource {
  const requested = preference === "auto" ? source : preference;
  return nativeDesktop && requested === "touch" ? "pointer" : requested;
}

export const INPUT_CONTEXTS = [
  "title", "characterCreation", "exploration", "overlay", "chronicle",
  "inventory", "gathering", "crafting", "minigame", "shop", "codex",
  "battle", "cutscene", "ending", "result",
] as const;
export type InputContext = (typeof INPUT_CONTEXTS)[number];

export interface SemanticInputEvent {
  action: InputAction;
  source: InputSource;
  timestamp: number;
  repeated: boolean;
  token?: string;
}

export interface InputContextRegistration {
  id: string;
  context: InputContext;
  priority: number;
  enabled: () => boolean;
}

export interface StandardGamepadBinding {
  action: InputAction;
  button?: number;
  axis?: number;
  direction?: -1 | 1;
  repeatable?: boolean;
}

export const STANDARD_GAMEPAD_BINDINGS: readonly StandardGamepadBinding[] = [
  { button: 0, action: "confirm" },
  { button: 1, action: "cancel" },
  { button: 2, action: "interact" },
  { button: 3, action: "openMenu" },
  { button: 4, action: "battleTargetPrevious", repeatable: true },
  { button: 5, action: "battleTargetNext", repeatable: true },
  { button: 6, action: "battleLogUp", repeatable: true },
  { button: 7, action: "battleLogDown", repeatable: true },
  { button: 8, action: "openTips" },
  { button: 9, action: "openMenu" },
  { button: 10, action: "fastForwardDice" },
  { button: 12, action: "navigateUp", repeatable: true },
  { button: 13, action: "navigateDown", repeatable: true },
  { button: 14, action: "navigateLeft", repeatable: true },
  { button: 15, action: "navigateRight", repeatable: true },
  { axis: 0, direction: -1, action: "navigateLeft", repeatable: true },
  { axis: 0, direction: 1, action: "navigateRight", repeatable: true },
  { axis: 1, direction: -1, action: "navigateUp", repeatable: true },
  { axis: 1, direction: 1, action: "navigateDown", repeatable: true },
];

const REPEATABLE_ACTIONS = new Set<InputAction>([
  "moveUp",
  "moveDown",
  "moveLeft",
  "moveRight",
  "navigateUp",
  "navigateDown",
  "navigateLeft",
  "navigateRight",
  "battleTargetPrevious",
  "battleTargetNext",
  "battleLogUp",
  "battleLogDown",
  "inventoryPrevious",
  "inventoryNext",
  "inventoryPagePrevious",
  "inventoryPageNext",
]);

const KEYBOARD_SHORTCUTS: Readonly<Record<string, InputAction>> = {
  Escape: "cancel",
  F1: "openTips",
  KeyC: "openCodex",
  KeyY: "openAchievements",
  KeyK: "openGathering",
  KeyV: "openCrafting",
  KeyE: "openEquipment",
  KeyM: "openMap",
  KeyP: "openParty",
  KeyQ: "openJournal",
  KeyT: "toggleMount",
  KeyZ: "fastForwardDice",
  PageUp: "battleLogUp",
  PageDown: "battleLogDown",
  Home: "inventoryFirst",
  End: "inventoryLast",
  Tab: "inventoryNextTarget",
};

const NAVIGATION_CONTEXTS = new Set<InputContext>([
  "title",
  "characterCreation",
  "overlay",
  "chronicle",
  "inventory",
  "gathering",
  "minigame",
  "shop",
  "codex",
  "battle",
  "cutscene",
  "ending",
  "result",
]);

const EXPLORATION_ONLY_TOUCH_ACTIONS = new Set<InputAction>([
  "openMenu",
  "openTips",
]);

function directionalAction(
  direction: "Up" | "Down" | "Left" | "Right",
  context: InputContext,
): InputAction {
  const prefix = context === "exploration" ? "move" : "navigate";
  return `${prefix}${direction}` as InputAction;
}

export function isInputAction(value: unknown): value is InputAction {
  return typeof value === "string"
    && (INPUT_ACTIONS as readonly string[]).includes(value);
}

export function isInputContext(value: unknown): value is InputContext {
  return typeof value === "string" && (INPUT_CONTEXTS as readonly string[]).includes(value);
}

export function normalizeAnalogAxis(value: number, deadZone = 0.24): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.max(-1, Math.min(1, value));
  const magnitude = Math.abs(clamped);
  if (magnitude <= deadZone) return 0;
  const scaled = (magnitude - deadZone) / (1 - deadZone);
  return Math.sign(clamped) * scaled;
}

export function mapKeyboardCode(
  code: string,
  context: InputContext,
): InputAction | undefined {
  if (context === "battle" && code === "KeyU") return "battleToggleVitals";
  if (context === "battle" && code === "KeyJ") return "battleToggleLog";
  if (code === "Tab" && context === "characterCreation") return "interact";
  if (code === "Enter" || code === "Space") {
    return context === "exploration" ? "interact" : "confirm";
  }
  if (code.startsWith("Arrow")) {
    const direction = code.slice("Arrow".length) as
      | "Up"
      | "Down"
      | "Left"
      | "Right";
    return directionalAction(direction, context);
  }
  const wasd: Readonly<Record<string, "Up" | "Down" | "Left" | "Right">> = {
    KeyW: "Up",
    KeyS: "Down",
    KeyA: "Left",
    KeyD: "Right",
  };
  const direction = wasd[code];
  if (direction) return directionalAction(direction, context);
  if (context === "inventory") {
    const inventory: Readonly<Record<string, InputAction>> = {
      KeyR: "inventoryCycleSort",
      KeyF: "inventoryCycleFilter",
      Slash: "inventorySearch",
      KeyX: "inventoryTransfer",
    };
    if (inventory[code]) return inventory[code];
  }
  if (context === "codex" && code === "Slash") return "codexSearch";
  if (context === "title" || context === "overlay") {
    if (code === "BracketLeft") return "settingsDiceFrequency";
    if (code === "BracketRight") return "settingsDiceSpeed";
  }
  return KEYBOARD_SHORTCUTS[code];
}

/** Bumpers and triggers have nothing to page while exploring, so they open what the hero uses most. */
export const EXPLORATION_GAMEPAD_SHORTCUTS: Readonly<Record<number, InputAction>> = {
  4: "openMap",
  5: "openJournal",
  6: "openParty",
  7: "toggleMount",
};

export function resolveGamepadAction(
  binding: StandardGamepadBinding,
  context: InputContext,
  shortcutsReady = false,
): InputAction {
  const shortcut = binding.button === undefined ? undefined : EXPLORATION_GAMEPAD_SHORTCUTS[binding.button];
  if (context === "exploration" && shortcutsReady && shortcut) return shortcut;
  if (context === "battle" && binding.button === 8) return "battleToggleVitals";
  if (context === "battle" && (binding.button === 3 || binding.button === 9)) return "battleToggleLog";
  if (!binding.action.startsWith("navigate") || context !== "exploration") {
    return binding.action;
  }
  return binding.action.replace("navigate", "move") as InputAction;
}

export function isRepeatableAction(action: InputAction): boolean {
  return REPEATABLE_ACTIONS.has(action);
}

export function isTouchActionAvailable(
  action: InputAction,
  context: InputContext,
  featureAvailable = true,
): boolean {
  if (action === "battleToggleLog" || action === "battleToggleVitals") return featureAvailable && context === "battle";
  if (context === "battle" && action === "openParty") return false;
  if (context === "minigame") {
    return featureAvailable && (action.startsWith("navigate") || action === "confirm" || action === "cancel");
  }
  return featureAvailable
    && (
      !EXPLORATION_ONLY_TOUCH_ACTIONS.has(action)
      || context === "exploration"
    );
}

export class InputContextStack {
  private readonly registrations = new Map<string, InputContextRegistration>();

  register(registration: InputContextRegistration): () => void {
    this.registrations.set(registration.id, registration);
    return () => this.registrations.delete(registration.id);
  }

  resolve(fallback: InputContext): InputContext {
    return [...this.registrations.values()]
      .filter((registration) => registration.enabled())
      .sort((a, b) => b.priority - a.priority)[0]?.context ?? fallback;
  }

  clear(): void {
    this.registrations.clear();
  }
}

export class InputKeyOwnership {
  private readonly heldKeys = new Map<string, string>();
  private readonly ownerCounts = new Map<string, number>();

  acquire(token: string, key: string): boolean {
    if (this.heldKeys.has(token)) return false;
    this.heldKeys.set(token, key);
    const owners = this.ownerCounts.get(key) ?? 0;
    this.ownerCounts.set(key, owners + 1);
    return owners === 0;
  }

  release(token: string): { key: string; finalOwner: boolean } | null {
    const key = this.heldKeys.get(token);
    if (!key) return null;
    this.heldKeys.delete(token);
    const owners = this.ownerCounts.get(key) ?? 1;
    if (owners <= 1) {
      this.ownerCounts.delete(key);
      return { key, finalOwner: true };
    }
    this.ownerCounts.set(key, owners - 1);
    return { key, finalOwner: false };
  }

  clear(): string[] {
    const keys = [...this.ownerCounts.keys()];
    this.heldKeys.clear();
    this.ownerCounts.clear();
    return keys;
  }
}

interface HeldInput {
  action: InputAction;
  source: InputSource;
  nextRepeatAt: number;
}

export class SemanticInputState {
  private readonly held = new Map<string, HeldInput>();
  private readonly lastDispatch = new Map<InputAction, number>();
  private currentSource: InputSource = "keyboard";

  constructor(
    private readonly repeatDelay = 320,
    private readonly repeatInterval = 110,
    private readonly duplicateWindow = 45,
  ) {}

  get source(): InputSource {
    return this.currentSource;
  }

  press(
    token: string,
    action: InputAction,
    source: InputSource,
    timestamp: number,
  ): SemanticInputEvent | null {
    if (this.held.has(token)) return null;
    this.currentSource = source;
    this.held.set(token, {
      action,
      source,
      nextRepeatAt: timestamp + this.repeatDelay,
    });
    return this.createEvent(action, source, timestamp, false, token);
  }

  pulse(
    action: InputAction,
    source: InputSource,
    timestamp: number,
  ): SemanticInputEvent | null {
    this.currentSource = source;
    return this.createEvent(action, source, timestamp, false);
  }

  release(token: string): void {
    this.held.delete(token);
  }

  update(timestamp: number): SemanticInputEvent[] {
    const events: SemanticInputEvent[] = [];
    for (const [token, held] of this.held) {
      if (
        !isRepeatableAction(held.action)
        || timestamp < held.nextRepeatAt
      ) {
        continue;
      }
      held.nextRepeatAt = timestamp + this.repeatInterval;
      const event = this.createEvent(
        held.action,
        held.source,
        timestamp,
        true,
        token,
      );
      if (event) events.push(event);
    }
    return events;
  }

  clearSource(source: InputSource): void {
    for (const [token, held] of this.held) {
      if (held.source === source) this.held.delete(token);
    }
  }

  releaseMatching(tokenPrefix: string): Array<{
    token: string;
    action: InputAction;
  }> {
    const released: Array<{ token: string; action: InputAction }> = [];
    for (const [token, held] of this.held) {
      if (!token.startsWith(tokenPrefix)) continue;
      released.push({ token, action: held.action });
      this.held.delete(token);
    }
    return released;
  }

  clear(): void {
    this.held.clear();
    this.lastDispatch.clear();
  }

  private createEvent(
    action: InputAction,
    source: InputSource,
    timestamp: number,
    repeated: boolean,
    token?: string,
  ): SemanticInputEvent | null {
    const last = this.lastDispatch.get(action);
    if (last !== undefined && timestamp - last < this.duplicateWindow) {
      return null;
    }
    this.lastDispatch.set(action, timestamp);
    return { action, source, timestamp, repeated, token };
  }
}

type InputSourceListener = (source: InputSource) => void;

class InputSourceStore {
  private source: InputSource = "keyboard";
  private readonly listeners = new Set<InputSourceListener>();

  get(): InputSource {
    return this.source;
  }

  set(source: InputSource): void {
    if (source === this.source) return;
    this.source = source;
    for (const listener of this.listeners) listener(source);
  }

  subscribe(listener: InputSourceListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const inputSource = new InputSourceStore();
export const inputPromptSource = new InputSourceStore();

const GAMEPAD_PROMPTS: readonly (readonly [RegExp, string])[] = [
  [/\[SPACE\]/g, `[${FACE_BUTTON_ICONS.down}]`],
  [/Space \/ Enter \/ click|Enter\/Space/g, FACE_BUTTON_ICONS.down],
  [/\b(?:[BCM] ?\/ ?|Q or )?Esc\b/g, FACE_BUTTON_ICONS.right],
  [/\bEnter\b/g, FACE_BUTTON_ICONS.down],
  [/PgUp \/ PgDn or arrows|Scroll \/ \+\/-/g, "LT / RT"],
  [/ Drag to pan · Click/g, " Right stick points · Click"],
  [/(^| )\/ search/g, `$1${FACE_BUTTON_ICONS.left} search`],
];

/** Rewrite a hint authored for the keyboard so it names what the player is holding. */
export function formatControlPrompt(text: string, source: InputSource = getInputPromptSource()): string {
  if (source === "touch") return text.replace(/\[SPACE\]/g, "[A]");
  if (source !== "gamepad") return text;
  return GAMEPAD_PROMPTS.reduce((prompt, [pattern, replacement]) => prompt.replace(pattern, replacement), text);
}

export interface InputAvailability {
  readonly pageVisible: boolean;
  readonly windowFocused: boolean;
  readonly textEntryActive: boolean;
  readonly controllerRecovery: boolean;
}

export function hasLostActiveGamepad(
  source: InputSource,
  activeIndex: number | null,
  connectedIndices: readonly number[],
): boolean {
  return source === "gamepad" && activeIndex !== null
    && !connectedIndices.includes(activeIndex);
}

/** Browser adapter signals only; consumers decide whether they block a decision. */
export class InputAvailabilityStore {
  private availability: Readonly<InputAvailability> = Object.freeze({
    pageVisible: true,
    windowFocused: true,
    textEntryActive: false,
    controllerRecovery: false,
  });
  private readonly listeners = new Set<(state: Readonly<InputAvailability>) => void>();

  get(): Readonly<InputAvailability> {
    return this.availability;
  }

  update(changes: Partial<InputAvailability>): void {
    const next = { ...this.availability, ...changes };
    if (
      next.pageVisible === this.availability.pageVisible
      && next.windowFocused === this.availability.windowFocused
      && next.textEntryActive === this.availability.textEntryActive
      && next.controllerRecovery === this.availability.controllerRecovery
    ) {
      return;
    }
    this.availability = Object.freeze(next);
    for (const listener of this.listeners) listener(this.availability);
  }

  acknowledgeControllerRecovery(): void {
    this.update({ controllerRecovery: false });
  }

  reset(): void {
    this.update({
      pageVisible: true, windowFocused: true,
      textEntryActive: false, controllerRecovery: false,
    });
  }

  subscribe(listener: (state: Readonly<InputAvailability>) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const inputAvailability = new InputAvailabilityStore();

export function getInputPromptSource(): InputSource {
  return inputPromptSource.get();
}
