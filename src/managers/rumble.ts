import { debugLog } from "../config";
import { gamePreferences } from "../systems/accessibility";
import { inputSource } from "../systems/input";

export type RumbleCue = "hit" | "critical" | "trap" | "success";

const RUMBLE_EFFECTS: Readonly<Record<RumbleCue, GamepadEffectParameters>> = {
  hit: { duration: 110, strongMagnitude: 0.35, weakMagnitude: 0.4 },
  critical: { duration: 190, strongMagnitude: 0.8, weakMagnitude: 0.6 },
  trap: { duration: 260, strongMagnitude: 0.9, weakMagnitude: 0.5 },
  success: { duration: 140, strongMagnitude: 0, weakMagnitude: 0.5 },
};

/** Shake the controller in use; silent on every other input and on pads without motors. */
export function rumble(cue: RumbleCue): void {
  if (inputSource.get() !== "gamepad" || !gamePreferences.getControls().vibration) return;
  for (const pad of navigator.getGamepads()) {
    if (pad?.mapping !== "standard" || !pad.vibrationActuator) continue;
    pad.vibrationActuator.playEffect("dual-rumble", RUMBLE_EFFECTS[cue])
      .catch((error: unknown) => debugLog(`Controller vibration failed: ${String(error)}`));
  }
}
