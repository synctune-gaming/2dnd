import { describe, expect, it, vi, afterEach } from "vitest";
import {
  ESCAPE_INITIATIVE_MALUS_STEP,
  MAX_ESCAPE_INITIATIVE_MALUS,
  getEscapeInitiativeMalus,
  getInitiativeEscapeBonus,
  isEncounterEscapable,
  registerEscape,
  resetEscapePenalty,
} from "../src/systems/escape";
import { attemptFlee } from "../src/systems/combat";
import { shortRest, createPlayer } from "../src/systems/player";

afterEach(() => vi.restoreAllMocks());

describe("escape", () => {
  it("higher initiative gives a bigger bonus, clamped", () => {
    expect(getInitiativeEscapeBonus(10)).toBe(0);
    expect(getInitiativeEscapeBonus(14)).toBe(1);
    expect(getInitiativeEscapeBonus(2)).toBe(-2);
    expect(getInitiativeEscapeBonus(-50)).toBe(-2);
    expect(getInitiativeEscapeBonus(100)).toBe(4);
  });

  it("initiative bonus and dexterity both raise the flee roll", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5); // natural 11
    expect(attemptFlee(0, 1).rollResult.total).toBe(11);
    expect(attemptFlee(2, 1, undefined, 3).rollResult.total).toBe(16);
  });

  it("successful escapes stack up to a cap, then reset", () => {
    const holder = { escapePenalty: 0 };
    registerEscape(holder);
    registerEscape(holder);
    expect(getEscapeInitiativeMalus(holder)).toBe(2 * ESCAPE_INITIATIVE_MALUS_STEP);
    for (let i = 0; i < 20; i++) registerEscape(holder);
    expect(holder.escapePenalty).toBe(MAX_ESCAPE_INITIATIVE_MALUS);
    resetEscapePenalty(holder);
    expect(holder.escapePenalty).toBe(0);
  });

  it("tolerates corrupt penalty values", () => {
    expect(getEscapeInitiativeMalus({ escapePenalty: Number.NaN })).toBe(0);
    expect(getEscapeInitiativeMalus({ escapePenalty: -3 })).toBe(0);
    expect(getEscapeInitiativeMalus({ escapePenalty: 99 })).toBe(MAX_ESCAPE_INITIATIVE_MALUS);
  });

  it("bosses and noEscape encounters are inescapable", () => {
    const normal = { members: [{ monster: { isBoss: false } }] };
    expect(isEncounterEscapable(normal)).toBe(true);
    expect(isEncounterEscapable({ ...normal, noEscape: true })).toBe(false);
    expect(isEncounterEscapable({ members: [{ monster: { isBoss: true } }] })).toBe(false);
  });

  it("short rest clears the penalty", () => {
    const player = createPlayer("Mock", {
      strength: 10, dexterity: 10, constitution: 10,
      intelligence: 10, wisdom: 10, charisma: 10,
    });
    player.escapePenalty = 3;
    shortRest(player);
    expect(player.escapePenalty).toBe(0);
  });
});
