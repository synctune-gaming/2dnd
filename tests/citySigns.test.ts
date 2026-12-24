import { describe, expect, it, vi } from "vitest";
import { CITIES, getCityChunk, getCityChunkCount } from "../src/data/cities";
import { Terrain } from "../src/data/mapTypes";
import { CITY_EMBLEMS, type EmblemId } from "../src/systems/cityEmblems";
import { getCityServiceId, getVisibleCityServiceDescriptions } from "../src/systems/cityServices";
import { createSignArt, getSignKey, type SignMount } from "../src/systems/citySigns";
import { getCityGround } from "../src/systems/cityThemes";
import { createPropModel, getPropModelKey } from "../src/systems/propModels";

const EMBLEMS = Object.keys(CITY_EMBLEMS) as EmblemId[];

function luminance(color: number): number {
  const channel = (shift: number): number => {
    const value = ((color >> shift) & 255) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

describe("town signs", () => {
  it("has an emblem for every trade found in a town, each with its own shape", () => {
    for (const city of CITIES) {
      for (let index = 0; index < getCityChunkCount(city); index++) {
        for (const shop of getCityChunk(city, index)!.shops) expect(EMBLEMS).toContain(getCityServiceId(shop));
      }
    }
    expect(new Set(EMBLEMS.map((id) => JSON.stringify(CITY_EMBLEMS[id]))).size).toBe(EMBLEMS.length);
  });

  it.each(EMBLEMS)("keeps the %s emblem convex, inside its square and readable on dark paint", (id) => {
    let readable = 0;
    for (const { points, color } of CITY_EMBLEMS[id]) {
      expect(points.every(([x, y]) => Math.abs(x) <= 1.05 && Math.abs(y) <= 1.05)).toBe(true);
      const turns = points.map(([x, y], index) => {
        const [bx, by] = points[(index + 1) % points.length]!;
        const [cx, cy] = points[(index + 2) % points.length]!;
        return (bx - x) * (cy - by) - (by - y) * (cx - bx);
      });
      expect(turns.every((turn) => turn >= -1e-9) || turns.every((turn) => turn <= 1e-9)).toBe(true);
      if ((luminance(color) + 0.05) / (luminance(0x54391c) + 0.05) >= 3) readable++;
    }
    expect(readable).toBeGreaterThan(0);
  });

  it("builds the sign of every town for every mount without gameplay RNG", () => {
    const random = vi.spyOn(Math, "random").mockImplementation(() => { throw new Error("Shared RNG used."); });
    try {
      for (const city of CITIES) {
        for (const mount of ["wall", "stall", "post"] as const satisfies readonly SignMount[]) {
          const key = getSignKey("inn", mount, city, getCityGround(city));
          const model = createPropModel(getPropModelKey(key, 1, 1)!);
          expect(model.vertices.every(Number.isFinite)).toBe(true);
          expect(model.vertices.filter((_value, index) => index % 3 === 1).every((y) => y >= 0)).toBe(true);
          expect(createSignArt(key).pixels.some((value) => value > 0)).toBe(true);
        }
      }
    } finally { random.mockRestore(); }
  });

  it("follows the building style of the town, not just its name", () => {
    const board = (theme: "arena" | "necropolis" | undefined, ground: Terrain): string =>
      createPropModel(getPropModelKey(getSignKey("inn", "wall", { id: "test_city", theme }, ground), 1, 1)!).vertices.join();
    const boards = [board("arena", Terrain.Sand), board("necropolis", Terrain.Swamp), board(undefined, Terrain.Tundra), board(undefined, Terrain.Sand), board(undefined, Terrain.Grass)];
    expect(new Set(boards).size).toBe(boards.length);
  });

  it("describes only explored services for the accessible minimap", () => {
    const shops = CITIES.find((city) => city.id === "willowdale_city")!.shops;
    const selected = shops[0]!;
    expect(getVisibleCityServiceDescriptions(shops, (x, y) => x === selected.x && y === selected.y)).toEqual([
      `WEAPONS: ${selected.name} at tile ${selected.x + 1}, ${selected.y + 1}`,
    ]);
  });
});
