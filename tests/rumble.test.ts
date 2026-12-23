import { afterEach, describe, expect, it, vi } from "vitest";
import { rumble } from "../src/managers/rumble";
import { gamePreferences } from "../src/systems/accessibility";
import { inputSource } from "../src/systems/input";

afterEach(() => {
  vi.unstubAllGlobals();
  inputSource.set("keyboard");
  if (!gamePreferences.getControls().vibration) gamePreferences.toggleVibration();
});

describe("controller vibration", () => {
  it("shakes only a pad in use with vibration switched on", () => {
    const playEffect = vi.fn(async () => "complete");
    vi.stubGlobal("navigator", { getGamepads: () => [null, { mapping: "standard", vibrationActuator: { playEffect } }, { mapping: "standard", vibrationActuator: null }] });
    rumble("hit");
    expect(playEffect).not.toHaveBeenCalled();
    inputSource.set("gamepad");
    rumble("critical");
    expect(playEffect).toHaveBeenCalledOnce();
    gamePreferences.toggleVibration();
    rumble("trap");
    expect(playEffect).toHaveBeenCalledOnce();
  });

  it("survives a pad that rejects the effect", async () => {
    vi.stubGlobal("navigator", { getGamepads: () => [{ mapping: "standard", vibrationActuator: { playEffect: async () => { throw new Error("busy"); } } }] });
    inputSource.set("gamepad");
    expect(() => rumble("hit")).not.toThrow();
    await Promise.resolve();
  });
});
