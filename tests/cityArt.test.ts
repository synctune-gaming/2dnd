import { describe, expect, it, vi } from "vitest";
import { CITIES, getCityChunk, getCityChunkCount } from "../src/data/cities";
import { Terrain } from "../src/data/mapTypes";
import {
  createPavilionArt, createShrineArt, createSignpostArt, createWindmillSailsArt, createWindmillTowerArt,
  getCityBuildingStyle, getCityPathMaterial,
} from "../src/systems/cityArt";
import { getCitySurfaceTerrainOverride, isCityLandmarkTerrain } from "../src/systems/citySurface";
import { createTerrainArt, getTerrainArtKey } from "../src/systems/terrainArt";
import type { PixelSurface } from "../src/systems/pixelArt";

const BIOMES = [Terrain.Grass, Terrain.Forest, Terrain.Sand, Terrain.Tundra, Terrain.Swamp, Terrain.Volcanic] as const;

function signature(art: PixelSurface): string {
  return Buffer.from(art.pixels).toString("base64");
}

function opaque(art: PixelSurface): boolean {
  return art.pixels.every((value, offset) => offset % 4 !== 3 || value === 255);
}

describe("city street materials", () => {
  it("gives every biome its own paving and porch art without shared RNG", () => {
    const random = vi.spyOn(Math, "random").mockImplementation(() => { throw new Error("Shared RNG used."); });
    try {
      const paths = new Set<string>();
      const decks = new Set<string>();
      for (const ground of BIOMES) {
        const path = createTerrainArt({ terrain: Terrain.CityPath, ground, variant: 0, edges: 0 });
        const deck = createTerrainArt({ terrain: Terrain.ShopFloor, ground, variant: 0, edges: 0, context: "street" });
        expect(opaque(path)).toBe(true);
        expect(opaque(deck)).toBe(true);
        expect(signature(path)).toBe(signature(createTerrainArt({ terrain: Terrain.CityPath, ground, variant: 0, edges: 0 })));
        paths.add(signature(path));
        decks.add(signature(deck));
      }
      expect(paths.size).toBe(BIOMES.length);
      expect(decks.size).toBeGreaterThanOrEqual(4);
      expect(new Set(BIOMES.map((biome) => getCityPathMaterial(biome))).size).toBe(BIOMES.length);
    } finally { random.mockRestore(); }
  });

  it("raises a curb only on exposed edges and keys street art apart from rooms", () => {
    const closed = createTerrainArt({ terrain: Terrain.CityPath, ground: Terrain.Grass, variant: 1, edges: 0 });
    const north = createTerrainArt({ terrain: Terrain.CityPath, ground: Terrain.Grass, variant: 1, edges: 1 });
    const row = (art: PixelSurface, y: number): string => signature({ ...art, pixels: art.pixels.slice(y * 128, y * 128 + 128) } as PixelSurface);
    expect(row(north, 0)).not.toBe(row(closed, 0));
    expect(row(north, 20)).toBe(row(closed, 20));
    const room = { terrain: Terrain.ShopFloor, ground: Terrain.Grass, variant: 0, edges: 0 } as const;
    expect(getTerrainArtKey({ ...room, context: "street" })).not.toBe(getTerrainArtKey(room));
    expect(signature(createTerrainArt({ ...room, context: "street" }))).not.toBe(signature(createTerrainArt(room)));
  });
});

describe("city building styles", () => {
  it("follows biome culture, varies by stable building ID and is repeatable", () => {
    const home = { id: "fixture:home:a", kind: "home" } as const;
    expect(getCityBuildingStyle(Terrain.Tundra, home).snow).toBe(true);
    expect(getCityBuildingStyle(Terrain.Grass, home).snow).toBe(false);
    expect(getCityBuildingStyle(Terrain.Grass, home).beams).not.toBeNull();
    expect(getCityBuildingStyle(Terrain.Sand, home).beams).toBeNull();
    expect(getCityBuildingStyle(Terrain.Forest, home).logs).toBe(true);
    expect(getCityBuildingStyle(Terrain.Grass, { id: "fixture:library", kind: "library" }).roof).toBe(0x4f7f7a);
    expect(getCityBuildingStyle(Terrain.Grass, home)).toEqual(getCityBuildingStyle(Terrain.Grass, home));
    const roofs = new Set(Array.from({ length: 12 }, (_, index) =>
      getCityBuildingStyle(Terrain.Grass, { id: `fixture:home:${index}`, kind: "home" }).roof));
    expect(roofs.size).toBeGreaterThan(1);
  });
});

describe("city landmark art", () => {
  it("draws pavilions, shrines, windmills and signposts as bounded non-empty art", () => {
    const random = vi.spyOn(Math, "random").mockImplementation(() => { throw new Error("Shared RNG used."); });
    try {
      for (const art of [createPavilionArt(2, 2, 3), createShrineArt(), createWindmillTowerArt(),
        createWindmillSailsArt(), createSignpostArt()]) {
        expect(art.pixels.some((value, offset) => offset % 4 === 3 && value > 0)).toBe(true);
      }
      expect(createPavilionArt(2, 2, 0).width).toBe(64);
      expect(signature(createPavilionArt(2, 2, 0))).not.toBe(signature(createPavilionArt(2, 2, 1)));
    } finally { random.mockRestore(); }
  });

  it("draws bare ground under every street landmark tile without changing the map", () => {
    let landmarks = 0;
    for (const city of CITIES) {
      for (let index = 0; index < getCityChunkCount(city); index++) {
        const chunk = getCityChunk(city, index)!;
        if (chunk.interior) continue;
        const before = JSON.stringify(chunk.mapData);
        chunk.mapData.forEach((row, y) => row.forEach((terrain, x) => {
          if (!isCityLandmarkTerrain(terrain)) return;
          landmarks++;
          expect(getCitySurfaceTerrainOverride(chunk, x, y)).toBe(Terrain.CityFloor);
        }));
        expect(JSON.stringify(chunk.mapData)).toBe(before);
      }
    }
    expect(landmarks).toBeGreaterThan(0);
  });
});

describe("city landmark grouping", async () => {
  const { getCityLandmarkGroups } = await import("../src/renderers/cityLandmarks");
  it("joins Sandport's market blocks into two pavilions and keeps single-tile shrines", () => {
    const sandport = CITIES.find(({ id }) => id === "sandport_city")!;
    const groups = getCityLandmarkGroups(sandport.mapData);
    const pavilions = groups.filter(({ terrain }) => terrain === Terrain.Casino);
    expect(pavilions).toEqual([
      { terrain: Terrain.Casino, left: 7, top: 4, width: 2, height: 2 },
      { terrain: Terrain.Casino, left: 11, top: 4, width: 2, height: 2 },
    ]);
    expect(groups.filter(({ terrain }) => terrain === Terrain.Temple)).toEqual([
      { terrain: Terrain.Temple, left: 9, top: 1, width: 1, height: 1 },
    ]);
    expect(groups.filter(({ terrain }) => terrain === Terrain.Fountain)).toHaveLength(1);
  });
});
