import { afterEach, describe, expect, it, vi } from "vitest";
import { ABILITIES } from "../src/data/abilities";
import { ALL_MONSTERS } from "../src/data/monsters";
import { SPELLS } from "../src/data/spells";
import {
  ABILITY_EFFECTS, EFFECT_PALETTES, FAMILY_STRIKES, getActionEffectTiming, MONSTER_EFFECTS, SPELL_EFFECTS, WEAPON_EFFECTS, type ActionEffect,
} from "../src/systems/actionEffects";
import { drawCharge, drawConfetti, IMPACTS, TRAVELS, type EffectBrush, type EffectContext } from "../src/systems/effectMotifs";

const monsterAbilities = [...new Set(ALL_MONSTERS.flatMap((monster) => (monster.abilities ?? []).map((ability) => ability.name)))];
const ALL_EFFECTS: ReadonlyArray<readonly [string, ActionEffect]> = [SPELL_EFFECTS, ABILITY_EFFECTS, MONSTER_EFFECTS, WEAPON_EFFECTS, FAMILY_STRIKES]
  .flatMap((table) => Object.entries(table));

function record(): { readonly brush: EffectBrush; readonly strokes: number[][] } {
  const strokes: number[][] = [];
  const add = (...values: number[]): void => { strokes.push(values); };
  return { strokes, brush: { glow: add, ray: add, ring: add, square: add, shape: (points, color, alpha) => add(...points.flatMap(({ x, y }) => [x, y]), color, alpha) } };
}

function context(effect: ActionEffect): EffectContext {
  return { from: { x: 150, y: 330 }, to: { x: 440, y: 320 }, floor: 360, reach: 40, palette: EFFECT_PALETTES[effect.palette], count: effect.count, power: effect.power, seed: 97, direction: 1 };
}

afterEach(() => vi.restoreAllMocks());

describe("per-move battle animations", () => {
  it("covers exactly the moves that exist", () => {
    expect(Object.keys(SPELL_EFFECTS).sort()).toEqual(SPELLS.map((spell) => spell.id).sort());
    expect(Object.keys(ABILITY_EFFECTS).sort()).toEqual(ABILITIES.map((ability) => ability.id).sort());
    expect(Object.keys(MONSTER_EFFECTS).sort()).toEqual([...monsterAbilities].sort());
  });

  it("gives no two moves the same animation", () => {
    const owners = new Map<string, string[]>();
    for (const [id, effect] of ALL_EFFECTS) {
      const signature = [effect.travel, ...[effect.impact, effect.also ?? ""].sort(), effect.palette].join("|");
      owners.set(signature, [...(owners.get(signature) ?? []), id]);
    }
    expect([...owners.values()].filter((ids) => ids.length > 1)).toEqual([]);
  });

  it("makes stronger moves longer but never slows a turn past two seconds", () => {
    const total = (effect: ActionEffect): number => Object.values(getActionEffectTiming(effect, 210)).reduce((sum, ms) => sum + ms, 0);
    expect(total(SPELL_EFFECTS.meteorSwarm!)).toBeGreaterThan(total(SPELL_EFFECTS.fireball!));
    expect(total(SPELL_EFFECTS.fireball!)).toBeGreaterThan(total(SPELL_EFFECTS.fireBolt!));
    for (const [, effect] of ALL_EFFECTS) expect(total(effect)).toBeLessThan(2000);
  });

  it("draws finite, bounded, repeatable strokes without touching the gameplay dice", () => {
    const dice = vi.spyOn(Math, "random");
    for (const [id, effect] of ALL_EFFECTS) {
      const c = context(effect);
      const render = (): number[][] => {
        const { brush, strokes } = record();
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          const before = strokes.length;
          drawCharge(brush, c, 380, t, true);
          TRAVELS[effect.travel](brush, c, t);
          IMPACTS[effect.impact](brush, c, t);
          if (effect.also) IMPACTS[effect.also](brush, c, t);
          drawConfetti(brush, c, t);
          expect(strokes.length - before, id).toBeLessThan(420);
        }
        return strokes;
      };
      const strokes = render();
      expect(strokes.flat().every(Number.isFinite), id).toBe(true);
      expect(render()).toEqual(strokes);
    }
    expect(dice).not.toHaveBeenCalled();
  });
});
