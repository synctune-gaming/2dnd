import { describe, expect, it } from "vitest";
import { Terrain } from "../src/data/mapTypes";
import { createMinimapPlan, getMinimapBounds, MINIMAP_TILES } from "../src/systems/minimap";

describe("exploration minimap", () => {
  it("never exposes terrain or markers behind fog", () => {
    const a = Array.from({ length: 15 }, () => Array<Terrain>(20).fill(Terrain.Grass));
    const b = structuredClone(a);
    b[7]![11] = Terrain.Chest;
    b[6]![10] = Terrain.DungeonBoss;
    const explored = (x: number, y: number): boolean => x === 10 && y === 7;
    const first = createMinimapPlan(a, 10, 7, explored);
    const second = createMinimapPlan(b, 10, 7, explored);
    expect(second).toEqual(first);
    expect(second.description).not.toMatch(/treasure|boss/);
  });

  it("shows nearby known dungeon stairs, doors and explicitly required story items", () => {
    const map = Array.from({ length: 15 }, () => Array<Terrain>(20).fill(Terrain.DungeonFloor));
    map[6]![10] = Terrain.DungeonStairs;
    map[7]![12] = Terrain.CityGate;
    const plan = createMinimapPlan(map, 10, 7, () => true, new Map([["9,7", "story"]]));
    expect(plan.cells.find((cell) => cell.column === plan.hero.column && cell.row === plan.hero.row - 1)?.marker).toBe("stairs");
    expect(plan.cells.find((cell) => cell.column === plan.hero.column - 1 && cell.row === plan.hero.row)?.marker).toBe("story");
    expect(plan.description).toContain("Tile 11, 8");
    expect(plan.description).toContain("stairs");
    expect(plan.description).toContain("door");
  });

  it("fills its window everywhere and keeps the hero inside it", () => {
    const map = Array.from({ length: 15 }, () => Array<Terrain>(20).fill(Terrain.Grass));
    for (const [x, y] of [[0, 0], [19, 14], [10, 7], [19, 0]] as const) {
      const { cells, hero } = createMinimapPlan(map, x, y, () => true);
      expect(cells).toHaveLength(MINIMAP_TILES ** 2);
      expect(Math.min(hero.column, hero.row)).toBeGreaterThanOrEqual(0);
      expect(Math.max(hero.column, hero.row)).toBeLessThan(MINIMAP_TILES);
    }
    expect(createMinimapPlan(map, 0, 14, () => true).hero).toEqual({ column: 0, row: MINIMAP_TILES - 1 });
  });

  it("does not point out ordinary treasure, chests or furnishings even after exploration", () => {
    const map = Array.from({ length: 15 }, () => Array<Terrain>(20).fill(Terrain.ShopFloor));
    map[7]![9] = Terrain.MinorTreasure;
    map[7]![11] = Terrain.Chest;
    const plan = createMinimapPlan(map, 10, 7, () => true);
    expect(plan.cells.every((cell) => cell.marker === undefined)).toBe(true);
    expect(plan.description).not.toMatch(/treasure|supplies|book/);
  });

  it("fits supported viewports and moves away from the hero at the upper-right map edge", () => {
    for (const viewport of [{ x: 0, y: 0, width: 640, height: 528 }, { x: 0, y: 0, width: 320, height: 240 }]) {
      const bounds = getMinimapBounds(viewport, 10, 7);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
      expect(getMinimapBounds(viewport, 18, 2).x).toBe(8);
    }
  });
});
