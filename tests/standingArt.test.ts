import { describe, expect, it, vi } from "vitest";
import { Terrain } from "../src/data/mapTypes";
import { createRockFaceArt, createTreeArt, createTuftArt } from "../src/systems/standingArt";
import { getHouseWindows } from "../src/systems/houseArt";
import { getTorchTiles } from "../src/renderers/dungeonLighting";

vi.mock("phaser", () => ({}));

describe("standing scenery art", () => {
  it("paints trees and tufts that repeat, stay transparent around the edges and use no gameplay RNG", () => {
    const rng = vi.spyOn(Math, "random");
    for (const kind of ["broadleaf", "dark", "snowPine", "palm", "dead", "cactus"] as const) {
      const art = createTreeArt(kind, 1, 68, 92);
      expect(art.pixels).toEqual(createTreeArt(kind, 1, 68, 92).pixels);
      expect(art.pixels[3], kind).toBe(0);
      expect(art.pixels.some((value, index) => index % 4 === 3 && value === 255), kind).toBe(true);
    }
    expect(createTuftArt("grass", 0).pixels).not.toEqual(createTuftArt("grass", 1).pixels);
    expect(rng).not.toHaveBeenCalled();
    rng.mockRestore();
  });

  it("puts snow only above the snow line of a peak", () => {
    const bare = createRockFaceArt(0x837f78, 13);
    const snowy = createRockFaceArt(0x837f78, 13, 64, 0.3);
    expect(snowy.pixels.slice(0, 4)).not.toEqual(bare.pixels.slice(0, 4));
    expect(snowy.pixels.slice(-64 * 4)).toEqual(bare.pixels.slice(-64 * 4));
  });

  it("keeps ground-floor windows clear of the door", () => {
    const facade = { width: 128, floors: 2, doorX: 40, enterable: true, clock: false };
    const windows = getHouseWindows(facade);
    const ground = windows.filter(({ y }) => y > 42);
    expect(windows.length - ground.length).toBeGreaterThan(ground.length);
    for (const { x, width } of ground) expect(x + width < 40 - 9 || x > 40 + 9).toBe(true);
    for (const { x, width } of windows) expect(x >= 0 && x + width <= facade.width).toBe(true);
  });
});

describe("dungeon torches", () => {
  const { DungeonWall: wall, DungeonFloor: floor } = Terrain;
  const map = [Array<Terrain>(40).fill(wall), Array<Terrain>(40).fill(floor), Array<Terrain>(40).fill(wall)];

  it("hangs a bounded number on explored walls that face open floor", () => {
    const torches = getTorchTiles(map, 0, () => true);
    expect(torches.length).toBeGreaterThan(0);
    expect(torches.length).toBeLessThanOrEqual(12);
    expect(torches.every(({ y }) => y === 0)).toBe(true);
    expect(getTorchTiles(map, 0, () => true)).toEqual(torches);
  });

  it("hangs none in the dark", () => {
    expect(getTorchTiles(map, 0, () => false)).toEqual([]);
    expect(getTorchTiles(map, 0, (_, y) => y === 0)).toEqual([]);
  });
});
