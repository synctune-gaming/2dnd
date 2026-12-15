import { describe, expect, it, vi } from "vitest";
import {
  describeBattleCue, getBattleAffinity, getBattleImpactFrame, type BattleImpactKind,
} from "../src/systems/battleEffects";
import { getMeleeAttackOffset, MELEE_CONTACT_FRACTION } from "../src/systems/animation";

const KINDS: readonly BattleImpactKind[] = ["strike", "spell", "ability", "heal", "guard"];

describe("resolved battle impact geometry", () => {
  it("uses deterministic bounded geometry without gameplay randomness", () => {
    const random = vi.spyOn(Math, "random");
    try {
      for (const kind of KINDS) {
        for (const critical of [false, true]) {
          for (const direction of [-1, 1] as const) {
            for (const progress of [0, 0.1, 0.5, 0.9, 1]) {
              const options = { kind, critical, direction };
              const frame = getBattleImpactFrame(options, progress);
              expect(frame).toEqual(getBattleImpactFrame(options, progress));
              expect(frame.pixels).toHaveLength(8);
              expect(frame.strokes.length).toBeLessThanOrEqual(6);
              for (const pixel of frame.pixels) {
                expect(Number.isInteger(pixel.x) && Number.isInteger(pixel.y)).toBe(true);
                expect(Math.abs(pixel.x)).toBeLessThanOrEqual(48);
                expect(Math.abs(pixel.y)).toBeLessThanOrEqual(48);
                expect(pixel.alpha).toBeGreaterThanOrEqual(0);
                expect(pixel.alpha).toBeLessThanOrEqual(1);
              }
            }
          }
        }
      }
      expect(random).not.toHaveBeenCalled();
    } finally {
      random.mockRestore();
    }
  });

  it("distinguishes attack direction, critical strikes, healing and guard silhouettes", () => {
    const strike = { kind: "strike", direction: 1, critical: false } as const;
    const right = getBattleImpactFrame(strike, 0.4);
    const left = getBattleImpactFrame({ ...strike, direction: -1 }, 0.4);
    expect(left.strokes[0]!.x2).toBe(-right.strokes[0]!.x2);
    expect(getBattleImpactFrame({ ...strike, critical: true }, 0.4).strokes)
      .toHaveLength(6);
    expect(getBattleImpactFrame({ ...strike, kind: "heal" }, 0.4).strokes)
      .toHaveLength(2);
    expect(getBattleImpactFrame({ ...strike, kind: "guard" }, 0.4).strokes)
      .toHaveLength(4);
  });

  it("fades every primitive completely and rejects non-finite motion", () => {
    for (const kind of KINDS) {
      const options = { kind, direction: 1, critical: true } as const;
      const frame = getBattleImpactFrame(options, 1);
      expect([...frame.pixels, ...frame.strokes].every((shape) => shape.alpha === 0)).toBe(true);
      expect(() => getBattleImpactFrame(options, Number.NaN)).toThrow(RangeError);
    }
  });
});

describe("battle cue descriptions", () => {
  it("shows plain damage numbers and emphasizes critical hits", () => {
    expect(describeBattleCue({ hit: true, damage: 12, healing: 0 }, false))
      .toEqual({ value: "12", caption: "", tone: "damage", label: "12 damage" });
    expect(describeBattleCue({ hit: true, damage: 30, healing: 0 }, true))
      .toMatchObject({ value: "30", caption: "CRITICAL!", tone: "critical" });
  });

  it("labels affinities without relying on color", () => {
    expect(describeBattleCue({ hit: true, damage: 18, healing: 0, elementalLabel: "weak" }, false))
      .toMatchObject({ caption: "WEAK!", label: "weak! 18 damage" });
    expect(describeBattleCue({ hit: true, damage: 4, healing: 0, physicalLabel: "resistant" }, true).caption)
      .toBe("CRITICAL RESIST");
    expect(describeBattleCue({ hit: true, damage: 0, healing: 0, elementalLabel: "immune" }, false))
      .toMatchObject({ value: "0", caption: "IMMUNE" });
    expect(getBattleAffinity({ elementalLabel: "weak", physicalLabel: "immune" })).toBe("immune");
    expect(getBattleAffinity({ elementalLabel: "resistant", physicalLabel: "weak" })).toBe("weak");
  });

  it("describes misses, healing and non-damaging effects", () => {
    expect(describeBattleCue({ hit: false, damage: 0, healing: 0 }, false).value).toBe("MISS");
    expect(describeBattleCue({ hit: true, damage: 0, healing: 9 }, false)).toMatchObject({ value: "+9", tone: "heal" });
    expect(describeBattleCue({ hit: true, damage: 0, healing: 0 }, false).tone).toBe("effect");
  });
});

describe("melee attack motion", () => {
  it("winds up away, reaches contact, holds, and returns home", () => {
    expect(getMeleeAttackOffset(0, 200)).toBeCloseTo(0);
    expect(getMeleeAttackOffset(0.1, 200)).toBeLessThan(0);
    expect(getMeleeAttackOffset(MELEE_CONTACT_FRACTION, 200)).toBe(200);
    expect(getMeleeAttackOffset(0.6, 200)).toBe(200);
    expect(getMeleeAttackOffset(1, 200)).toBeCloseTo(0);
    for (let step = 0; step <= 20; step++) {
      const offset = getMeleeAttackOffset(step / 20, 120);
      expect(offset).toBeGreaterThanOrEqual(-10);
      expect(offset).toBeLessThanOrEqual(120);
    }
    expect(() => getMeleeAttackOffset(Number.NaN, 10)).toThrow(RangeError);
  });
});
