import { describe, expect, it } from "vitest";
import {
  BATTLE_BACKDROP_LAYER_IDS,
  BATTLE_DEPTH,
  getBattleBackdropLayout,
  getBattleDepthOrder,
  getBattleFormation,
  getBattleMonsterScale,
  getBattlePartyPlacement,
  BATTLE_MONSTER_TEXTURE_WIDTH,
  normalizeBattleBiome,
} from "../src/renderers/battleDepth";

describe("Battle backdrop depth contract", () => {
  it("keeps every rendering band strictly ordered", () => {
    const depths = getBattleDepthOrder();
    expect(new Set(depths).size).toBe(depths.length);
    for (let index = 1; index < depths.length; index += 1) {
      expect(depths[index]).toBeGreaterThan(depths[index - 1]!);
    }
  });

  it("places scenery, actors, effects, weather, and UI in intentional bands", () => {
    expect(BATTLE_DEPTH.celestial).toBeGreaterThan(BATTLE_DEPTH.farSky);
    expect(BATTLE_DEPTH.distantScenery).toBeGreaterThan(BATTLE_DEPTH.clouds);
    expect(BATTLE_DEPTH.foregroundProps).toBeLessThan(BATTLE_DEPTH.actorShadows);
    expect(BATTLE_DEPTH.backActors).toBeLessThan(BATTLE_DEPTH.frontActors);
    expect(BATTLE_DEPTH.actionParticles).toBeLessThan(BATTLE_DEPTH.frontWeather);
    expect(BATTLE_DEPTH.frontWeather).toBeLessThan(BATTLE_DEPTH.uiBackdrop);
    expect(BATTLE_DEPTH.uiOverlay).toBeLessThan(BATTLE_DEPTH.inspection);
  });

  it("defines every inspected backdrop container in the shared contract", () => {
    expect(BATTLE_BACKDROP_LAYER_IDS).toEqual([
      "farSky",
      "stars",
      "celestial",
      "rearWeather",
      "clouds",
      "distantScenery",
      "ground",
      "midgroundProps",
      "foregroundProps",
      "actorShadows",
    ]);
    for (const id of BATTLE_BACKDROP_LAYER_IDS) {
      expect(BATTLE_DEPTH[id]).toBeTypeOf("number");
    }
  });
});

describe("Battle backdrop environment normalization", () => {
  it.each([
    ["grass", "grass"],
    ["deep forest", "deep_forest"],
    ["Sandport desert", "sand"],
    ["frost cavern", "tundra"],
    ["marsh island", "swamp"],
    ["volcanic forge", "volcanic"],
    ["red canyon", "canyon"],
    ["heartlands dungeon", "dungeon"],
    ["Tidehaven city", "city"],
    ["deep ocean", "sea"],
  ] as const)("normalizes %s to %s", (input, expected) => {
    expect(normalizeBattleBiome(input)).toBe(expected);
  });

  it("keeps celestial and star drawing above the visible horizon", () => {
    for (const [width, height] of [
      [640, 528],
      [528, 640],
      [1280, 720],
    ] as const) {
      const layout = getBattleBackdropLayout(width, height);
      expect(layout.skyBottom).toBeLessThanOrEqual(layout.groundTop);
      expect(layout.horizonY).toBeLessThan(layout.groundTop);
      expect(layout.actorBaseline).toBeGreaterThan(layout.groundTop);
      expect(layout.groundTop).toBeLessThan(height);
    }
  });

  it("places every front/back formation footpoint on the ground, never in the sky", () => {
    for (const [width, height] of [[640, 528], [528, 640], [1280, 720]] as const) {
      const layout = getBattleBackdropLayout(width, height);
      for (let count = 1; count <= 4; count++) {
        const front = getBattleFormation(layout, Array.from({ length: count }, () => ({ position: "front" as const, size: "medium" as const, isBoss: false })));
        const back = getBattleFormation(layout, Array.from({ length: count }, () => ({ position: "back" as const, size: "medium" as const, isBoss: false })));
        for (let index = 0; index < count; index++) {
          expect(front[index]!.y).toBe(layout.actorBaseline);
          expect(back[index]!.y).toBeGreaterThan(layout.groundTop);
          expect(back[index]!.y).toBeLessThan(front[index]!.y);
          for (const slot of [front[index]!, back[index]!]) {
            expect(slot.x).toBeGreaterThan(width * 0.4);
            expect(slot.x).toBeLessThan(width);
          }
        }
      }
    }
  });

  it("keeps same-row monster footprints apart and scales them by canonical size", () => {
    const layout = getBattleBackdropLayout(640, 528);
    for (const sizes of [["small", "small"], ["small", "medium", "small"], ["large", "large", "medium", "small"]] as const) {
      const slots = getBattleFormation(layout, sizes.map((size) => ({ position: "front" as const, size, isBoss: false })));
      for (let index = 1; index < slots.length; index++) {
        const previous = slots[index - 1]!;
        const current = slots[index]!;
        const reach = (BATTLE_MONSTER_TEXTURE_WIDTH * 0.68 * (previous.scale + current.scale)) / 2;
        expect(current.x - previous.x).toBeGreaterThanOrEqual(Math.floor(reach));
      }
    }
    const mixed = getBattleFormation(layout, [
      { position: "front", size: "small", isBoss: false },
      { position: "front", size: "large", isBoss: false },
    ]);
    expect(mixed[0]!.scale).toBeLessThan(mixed[1]!.scale);
    expect(getBattleMonsterScale("huge", true)).toBeGreaterThan(getBattleMonsterScale("huge", false));
  });

  it("stands the hero in front of companions on the near ground", () => {
    const layout = getBattleBackdropLayout(640, 528);
    const hero = getBattlePartyPlacement(layout, "hero");
    expect(hero.footY).toBeGreaterThan(layout.groundTop);
    expect(hero.footY).toBeLessThan(528);
    for (const slot of ["companion-0", "companion-1", "companion-2"] as const) {
      const companion = getBattlePartyPlacement(layout, slot);
      expect(companion.footY).toBeGreaterThan(layout.groundTop);
      expect(companion.x).toBeLessThan(layout.width * 0.42);
      expect(companion.scale).toBeLessThan(hero.scale);
    }
  });

});
