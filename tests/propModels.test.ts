import { describe, expect, it } from "vitest";
import { CITIES } from "../src/data/map";
import { Terrain } from "../src/data/mapTypes";
import { createPropModel, getPropModelKey, getTerrainModelKey } from "../src/systems/propModels";
import type { SolidModel } from "../src/systems/modelBuilder";

function expectSolid(model: SolidModel): void {
  const count = model.colors.length;
  expect(model.vertices).toHaveLength(count * 3);
  expect(model.uvs).toHaveLength(count * 2);
  expect(count).toBeLessThan(65_536);
  expect(model.vertices.every(Number.isFinite)).toBe(true);
  expect(model.uvs.every((value) => value >= 0 && value <= 1)).toBe(true);
  expect(model.indices.every((index) => index >= 0 && index < count)).toBe(true);
  expect(model.colors.every((color) => color >= 0 && color <= 0xffffff)).toBe(true);
  expect(model.height).toBeGreaterThan(0.1);
}

const terrainKey = (terrain: Terrain, variant = 0, edges = 0): string => getTerrainModelKey({ terrain, variant, edges })!;

describe("solid prop models", () => {
  it.each([
    "window", "painting", "candle", "chair", "barrel", "bookshelf", "book", "sack", "pantry", "table", "bed", "hearth", "counter", "rack", "plant",
  ])("furnishes rooms with a solid %s, searched or not", (kind) => {
    for (const suffix of ["", "-searched"]) expectSolid(createPropModel(getPropModelKey(`interior-${kind}${suffix}`, 2, 1)!));
  });

  it.each([
    Terrain.Chest, Terrain.MinorTreasure, Terrain.CityExit, Terrain.CityGate, Terrain.DungeonExit, Terrain.ArenaGate, Terrain.Well,
    Terrain.Fountain, Terrain.Crate, Terrain.Barrel, Terrain.Temple, Terrain.Statue, Terrain.Mill, Terrain.Fence, Terrain.House,
    Terrain.Geyser, Terrain.Mushroom, Terrain.Casino, Terrain.Brazier, Terrain.MineCart, Terrain.Gondola, Terrain.MarketStall,
    Terrain.Gravestone, Terrain.Coral, Terrain.GasLamp, Terrain.Crystal,
  ])("builds every variant of terrain %s", (terrain) => {
    for (let variant = 0; variant < 4; variant++) expectSolid(createPropModel(terrainKey(terrain, variant, variant * 5)));
  });

  it("builds puzzles, landmarks, boats and minigame stands", () => {
    for (const art of ["statue", "lever", "stone", "bell", "tablet", "seal"]) {
      for (const state of ["on", "off"]) for (const facing of [0, 1, 2, 3]) expectSolid(createPropModel(getPropModelKey(`puzzle_${art}_${state}_${facing}`, 1, 1)!));
    }
    for (const texture of ["prop_signpost", "prop_fountain", "city_shrine", "city_windmill", "city_windmill_sails", "city_pavilion_3x2_1",
      "city_prop_50_2", "tile_quest_barrier", "tile_chest_open", "venue_archery", "venue_crownAndBones", "venue_regatta", "boat_stormcutter"]) {
      expectSolid(createPropModel(getPropModelKey(texture, 1, 1)!));
    }
  });

  it("gives every town on the world map its own miniature", () => {
    const shapes = CITIES.map((city) => createPropModel(getPropModelKey(`world-city-${city.id}`, 1, 1)!));
    shapes.forEach(expectSolid);
    expect(new Set(shapes.map(({ vertices }) => vertices.join())).size).toBe(CITIES.length);
  });

  it("shows whether a chest was opened and a lever pulled", () => {
    expect(createPropModel(getPropModelKey("tile_chest_open", 1, 1)!).vertices).not.toEqual(createPropModel(terrainKey(Terrain.Chest)).vertices);
    expect(createPropModel(getPropModelKey("puzzle_lever_on_0", 1, 1)!).vertices).not.toEqual(createPropModel(getPropModelKey("puzzle_lever_off_0", 1, 1)!).vertices);
  });

  it("leaves people, animals and anything lying on the floor alone", () => {
    for (const texture of ["interior-rug", "puzzle_plate_on_0", "trap_alarm", "sprite_dog", "npc_elder", "mount_horse"]) {
      expect(getPropModelKey(texture, 1, 1)).toBeNull();
    }
    expect(getTerrainModelKey({ terrain: Terrain.Grass, variant: 0, edges: 0 })).toBeNull();
  });

  it("winds faces outwards, so solids are visible from outside", () => {
    const { vertices, indices } = createPropModel(terrainKey(Terrain.Crate));
    const at = (index: number): readonly number[] => vertices.slice(index * 3, index * 3 + 3);
    let volume = 0;
    for (let index = 0; index < indices.length; index += 3) {
      const [a, b, c] = [at(indices[index]!), at(indices[index + 1]!), at(indices[index + 2]!)] as const;
      volume += a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!);
    }
    expect(volume).toBeGreaterThan(0);
  });
});
