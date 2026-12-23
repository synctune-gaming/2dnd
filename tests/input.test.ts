import { describe, expect, it } from "vitest";
import {
  InputContextStack,
  InputKeyOwnership,
  SemanticInputState,
  STANDARD_GAMEPAD_BINDINGS,
  isRepeatableAction,
  isTouchActionAvailable,
  mapKeyboardCode,
  normalizeAnalogAxis,
  resolveGamepadAction,
  formatControlPrompt,
  resolveControlPromptSource,
  shouldShowTouchControls,
} from "../src/systems/input";

describe("semantic input mappings", () => {
  it.each(["auto", "on", "off"] as const)("never exposes desktop touch rails with %s preferences", (visibility) => {
    expect(shouldShowTouchControls(visibility, true, true)).toBe(false);
    expect(shouldShowTouchControls(visibility, false, true)).toBe(false);
  });

  it("preserves mobile and explicit browser touch settings", () => {
    expect(shouldShowTouchControls("auto", true, false)).toBe(true);
    expect(shouldShowTouchControls("auto", false, false)).toBe(false);
    expect(shouldShowTouchControls("on", false, false)).toBe(true);
    expect(shouldShowTouchControls("off", true, false)).toBe(false);
  });

  it("keeps native canvas touch pointer-first without changing controller or keyboard prompts", () => {
    expect(resolveControlPromptSource("touch", "auto", true)).toBe("pointer");
    expect(resolveControlPromptSource("keyboard", "touch", true)).toBe("pointer");
    expect(resolveControlPromptSource("gamepad", "auto", true)).toBe("gamepad");
    expect(resolveControlPromptSource("keyboard", "auto", true)).toBe("keyboard");
    expect(resolveControlPromptSource("touch", "auto", false)).toBe("touch");
  });

  it("resolves the same physical direction by active context", () => {
    expect(mapKeyboardCode("KeyW", "exploration")).toBe("moveUp");
    expect(mapKeyboardCode("KeyW", "battle")).toBe("navigateUp");
    expect(mapKeyboardCode("ArrowLeft", "inventory")).toBe("navigateLeft");
    expect(mapKeyboardCode("Space", "exploration")).toBe("interact");
    expect(mapKeyboardCode("Space", "cutscene")).toBe("confirm");
    expect(mapKeyboardCode("Slash", "inventory")).toBe("inventorySearch");
    expect(mapKeyboardCode("Slash", "codex")).toBe("codexSearch");
    expect(mapKeyboardCode("KeyK", "exploration")).toBe("openGathering");
    expect(mapKeyboardCode("Tab", "characterCreation")).toBe("interact");
    expect(mapKeyboardCode("Tab", "inventory")).toBe("inventoryNextTarget");
  });

  it("keeps debug keys outside production semantic mappings", () => {
    expect(mapKeyboardCode("KeyG", "exploration")).toBeUndefined();
    expect(mapKeyboardCode("KeyH", "battle")).toBeUndefined();
    expect(mapKeyboardCode("KeyL", "battle")).toBeUndefined();
    expect(mapKeyboardCode("KeyO", "inventory")).toBeUndefined();
  });

  it("routes Battle display controls without debug shortcuts or changes to exploration", () => {
    expect(mapKeyboardCode("KeyU", "battle")).toBe("battleToggleVitals");
    expect(mapKeyboardCode("KeyJ", "battle")).toBe("battleToggleLog");
    expect(mapKeyboardCode("KeyU", "exploration")).toBeUndefined();
    expect(mapKeyboardCode("KeyJ", "exploration")).toBeUndefined();
    expect(resolveGamepadAction({ button: 8, action: "openTips" }, "battle")).toBe("battleToggleVitals");
    expect(resolveGamepadAction({ button: 9, action: "openMenu" }, "battle")).toBe("battleToggleLog");
    expect(isTouchActionAvailable("battleToggleVitals", "battle")).toBe(true);
    expect(isTouchActionAvailable("battleToggleLog", "battle")).toBe(true);
    expect(isTouchActionAvailable("battleToggleVitals", "exploration")).toBe(false);
  });

  it("maps non-conflicting dice skip and settings controls without taking input context", () => {
    expect(mapKeyboardCode("KeyZ", "battle")).toBe("fastForwardDice");
    expect(mapKeyboardCode("KeyZ", "exploration")).toBe("fastForwardDice");
    expect(mapKeyboardCode("BracketLeft", "overlay")).toBe("settingsDiceFrequency");
    expect(mapKeyboardCode("BracketRight", "title")).toBe("settingsDiceSpeed");
    expect(STANDARD_GAMEPAD_BINDINGS.find((binding) => binding.button === 10)?.action)
      .toBe("fastForwardDice");
    expect(isRepeatableAction("fastForwardDice")).toBe(false);
    expect(mapKeyboardCode("Space", "exploration")).toBe("interact");
  });

  it("normalizes analog axes around a configurable dead zone", () => {
    expect(normalizeAnalogAxis(0.2)).toBe(0);
    expect(normalizeAnalogAxis(-0.24)).toBe(0);
    expect(normalizeAnalogAxis(1)).toBe(1);
    expect(normalizeAnalogAxis(-1)).toBe(-1);
    expect(normalizeAnalogAxis(0.62)).toBeCloseTo(0.5);
    expect(normalizeAnalogAxis(Number.NaN)).toBe(0);
  });

  it("turns shoulder buttons into shortcuts only while the hero is free to walk", () => {
    const shoulder = (button: number) => STANDARD_GAMEPAD_BINDINGS.find((binding) => binding.button === button)!;
    expect([4, 5, 6, 7].map((button) => resolveGamepadAction(shoulder(button), "exploration", true)))
      .toEqual(["openMap", "openJournal", "openParty", "toggleMount"]);
    expect(resolveGamepadAction(shoulder(6), "exploration", false)).toBe("battleLogUp");
    expect(resolveGamepadAction(shoulder(4), "battle", true)).toBe("battleTargetPrevious");
  });

  it("names the held device in keyboard hints", () => {
    expect(formatControlPrompt("Old Well  [SPACE] Read", "gamepad")).toBe("Old Well  [◉↓] Read");
    expect(formatControlPrompt("Old Well  [SPACE] Read", "touch")).toBe("Old Well  [A] Read");
    expect(formatControlPrompt("Up/Down choose | Enter/Space confirm | Esc leaves", "gamepad")).toBe("Up/Down choose | ◉↓ confirm | ◉→ leaves");
    expect(formatControlPrompt("Scroll / +/- zoom · Drag to pan · Click a region for detail · M / Esc close", "gamepad"))
      .toBe("LT / RT zoom · Right stick points · Click a region for detail · ◉→ close");
    expect(formatControlPrompt("Up/Down select  Left/Right page  / search  Enter equip  Esc close", "gamepad"))
      .toBe("Up/Down select  Left/Right page  ◉← search  ◉↓ equip  ◉→ close");
    expect(formatControlPrompt("Leave [Esc]", "keyboard")).toBe("Leave [Esc]");
  });

  it("uses standard gamepad bindings with exploration movement fallback", () => {
    const up = STANDARD_GAMEPAD_BINDINGS.find(
      (binding) => binding.button === 12,
    );
    expect(up).toBeDefined();
    expect(resolveGamepadAction(up!, "exploration")).toBe("moveUp");
    expect(resolveGamepadAction(up!, "battle")).toBe("navigateUp");
    expect(STANDARD_GAMEPAD_BINDINGS.find(
      (binding) => binding.button === 0,
    )?.action).toBe("confirm");
  });

  it("marks only held navigation actions as repeatable", () => {
    expect(isRepeatableAction("moveLeft")).toBe(true);
    expect(isRepeatableAction("navigateDown")).toBe(true);
    expect(isRepeatableAction("confirm")).toBe(false);
    expect(isRepeatableAction("openMenu")).toBe(false);
  });

  it("shows menu and Tips touch actions only during exploration", () => {
    expect(isTouchActionAvailable("openMenu", "exploration")).toBe(true);
    expect(isTouchActionAvailable("openTips", "exploration")).toBe(true);
    expect(isTouchActionAvailable("openMenu", "battle")).toBe(false);
    expect(isTouchActionAvailable("openTips", "characterCreation")).toBe(false);
    expect(isTouchActionAvailable("confirm", "battle")).toBe(true);
    expect(isTouchActionAvailable("openMenu", "exploration", false)).toBe(false);
  });
});

describe("semantic input state", () => {
  it("suppresses duplicate actions across simultaneous sources", () => {
    const state = new SemanticInputState(300, 100, 50);
    expect(state.press("keyboard:Space", "confirm", "keyboard", 100)).toEqual({
      action: "confirm",
      source: "keyboard",
      timestamp: 100,
      repeated: false,
      token: "keyboard:Space",
    });
    expect(state.press("gamepad:0", "confirm", "gamepad", 120)).toBeNull();
    expect(state.pulse("confirm", "touch", 151)?.source).toBe("touch");
  });

  it("debounces held tokens and emits deterministic repeats", () => {
    const state = new SemanticInputState(300, 100, 0);
    expect(state.press("gamepad:left", "moveLeft", "gamepad", 0)).not.toBeNull();
    expect(state.press("gamepad:left", "moveLeft", "gamepad", 1)).toBeNull();
    expect(state.update(299)).toEqual([]);
    expect(state.update(300)).toEqual([{
      action: "moveLeft",
      source: "gamepad",
      timestamp: 300,
      repeated: true,
      token: "gamepad:left",
    }]);
    expect(state.update(399)).toEqual([]);
    expect(state.update(400)).toHaveLength(1);
  });

  it("switches source and clears disconnected or blurred inputs", () => {
    const state = new SemanticInputState(300, 100, 0);
    state.press("keyboard:KeyW", "moveUp", "keyboard", 0);
    expect(state.source).toBe("keyboard");
    state.press("gamepad:axis", "moveLeft", "gamepad", 10);
    expect(state.source).toBe("gamepad");
    state.clearSource("gamepad");
    expect(state.update(400).map((event) => event.action)).toEqual(["moveUp"]);
    state.clear();
    expect(state.update(800)).toEqual([]);
  });

  it("releases only tokens owned by a disconnected gamepad", () => {
    const state = new SemanticInputState(300, 100, 0);
    state.press("gamepad:0:button:12", "moveUp", "gamepad", 0);
    state.press("gamepad:1:button:15", "moveRight", "gamepad", 0);
    state.press("touch:7:navigateDown", "moveDown", "touch", 0);

    expect(state.releaseMatching("gamepad:0:")).toEqual([{
      token: "gamepad:0:button:12",
      action: "moveUp",
    }]);
    expect(state.update(300).map((event) => event.action)).toEqual([
      "moveRight",
      "moveDown",
    ]);
  });
});

describe("input context priority", () => {
  it("selects the highest active context and falls back safely", () => {
    let overlayOpen = false;
    let inventoryOpen = false;
    const stack = new InputContextStack();
    stack.register({
      id: "overlay",
      context: "overlay",
      priority: 10,
      enabled: () => overlayOpen,
    });

    stack.register({
      id: "inventory",
      context: "inventory",
      priority: 20,
      enabled: () => inventoryOpen,
    });

    expect(stack.resolve("exploration")).toBe("exploration");
    overlayOpen = true;
    expect(stack.resolve("exploration")).toBe("overlay");
    inventoryOpen = true;
    expect(stack.resolve("exploration")).toBe("inventory");
    inventoryOpen = false;
    expect(stack.resolve("exploration")).toBe("overlay");
  });
});

describe("synthetic key ownership", () => {
  it("releases a shared key only after its final controller token", () => {
    const ownership = new InputKeyOwnership();
    expect(ownership.acquire("gamepad:0:right", "KeyD")).toBe(true);
    expect(ownership.acquire("gamepad:1:right", "KeyD")).toBe(false);
    expect(ownership.release("gamepad:0:right")).toEqual({
      key: "KeyD",
      finalOwner: false,
    });
    expect(ownership.release("gamepad:1:right")).toEqual({
      key: "KeyD",
      finalOwner: true,
    });
  });
});
