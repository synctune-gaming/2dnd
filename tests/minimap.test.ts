import { describe, expect, it } from "vitest";
import { Terrain } from "../src/data/mapTypes";
import { CITIES, getCity, getCityChunk } from "../src/data/cities";
import { createMinimapPlan, getMinimapBounds, getMinimapStreet } from "../src/systems/minimap";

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
    expect(second.cells.every((cell) => cell.dx * cell.dx + cell.dy * cell.dy <= 25)).toBe(true);
    expect(second.cells).toHaveLength(81);
  });

  it("shows nearby known dungeon stairs, doors and explicitly required story items", () => {
    const map = Array.from({ length: 15 }, () => Array<Terrain>(20).fill(Terrain.DungeonFloor));
    map[6]![10] = Terrain.DungeonStairs;
    map[7]![12] = Terrain.CityGate;
    const plan = createMinimapPlan(map, 10, 7, () => true, new Map([["9,7", "story"]]));
    expect(plan.cells.find((cell) => cell.dx === 0 && cell.dy === -1)?.marker).toBe("stairs");
    expect(plan.cells.find((cell) => cell.dx === -1 && cell.dy === 0)?.marker).toBe("story");
    expect(plan.description).toContain("Tile 11, 8");
    expect(plan.description).toContain("stairs");
    expect(plan.description).toContain("door");
  });

  it("pins shops, homes and libraries, and keeps far shops on the rim in their direction", () => {
    const room = getCityChunk(getCity("willowdale_city")!, 1)!;
    const street = getMinimapStreet(room, Terrain.Grass);
    const plan = createMinimapPlan(room.mapData, 9, 9, () => true, new Map(), street);
    expect(plan.pins.map(({ emblem }) => emblem)).toEqual(expect.arrayContaining(["general", "magic", "home", "library"]));
    const magic = plan.pins.find(({ emblem }) => emblem === "magic")!;
    expect(magic).toMatchObject({ rim: true });
    expect(magic.dx).toBeGreaterThan(0);
    expect(magic.dy).toBeLessThan(0);
    expect(plan.pins.every(({ dx, dy }) => Math.hypot(dx, dy) <= 5.5)).toBe(true);
    const home = room.buildings!.find(({ kind }) => kind === "residence")!;
    const roof = plan.cells.find(({ dx, dy }) => dx === home.x - 9 && dy === home.y - 9);
    expect(roof?.color).toBe(street.roofs.get(`${home.x},${home.y}`));
    expect(plan.description).toContain("home");
    expect(createMinimapPlan(room.mapData, 9, 9, () => false, new Map(), street).pins).toEqual([]);
  });

  it("never hides a shop behind another one in the same direction", () => {
    for (const city of CITIES) {
      const room = getCityChunk(city, 0)!;
      const street = getMinimapStreet(room, Terrain.Grass);
      for (const [x, y] of [[2, 5], [10, 7], [16, 4]] as const) {
        const { pins } = createMinimapPlan(room.mapData, x, y, () => true, new Map(), street);
        expect(pins.filter(({ emblem }) => emblem !== "home" && emblem !== "temple"))
          .toHaveLength(room.shops.filter((shop) => shop.x !== x || shop.y !== y).length + (room.buildings ?? []).filter(({ kind }) => kind === "library").length);
        const rim = pins.filter((pin) => pin.rim);
        rim.forEach((pin, index) => rim.slice(index + 1).forEach((other) => expect(Math.hypot(pin.dx - other.dx, pin.dy - other.dy)).toBeGreaterThan(1.5)));
      }
    }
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
