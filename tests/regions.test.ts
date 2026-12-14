import { describe, expect, it } from "vitest";
import { CITIES } from "../src/data/cities";
import { getChunk } from "../src/data/chunks";
import { STARFALL_ATOLL } from "../src/data/islands";
import { MAP_HEIGHT, MAP_WIDTH, Terrain, WORLD_HEIGHT, WORLD_WIDTH } from "../src/data/mapTypes";
import {
  createRegionCard, crossedChartThreshold, describeRegionLandscape, formatSignpost, getCompassDirection,
  getDistanceBand, getRegionChartProgress, getSignpostDirections, getSignpostTiles, REGION_CHARTED_PERCENT,
} from "../src/systems/regions";

function exploredKeys(chunkX: number, chunkY: number, count: number): Record<string, boolean> {
  const tiles: Record<string, boolean> = {};
  for (let index = 0; index < count; index++) {
    tiles[`${chunkX},${chunkY},${index % MAP_WIDTH},${Math.floor(index / MAP_WIDTH)}`] = true;
  }
  return tiles;
}

describe("region charting", () => {
  it("counts only the region's own fog keys", () => {
    const tiles = { ...exploredKeys(2, 3, 30), ...exploredKeys(1, 1, 200), "c:willowdale_city,1,1": true, "d:crypt,1,1": true };
    expect(getRegionChartProgress(tiles, 2, 3)).toEqual({ explored: 30, total: 300, percent: 10 });
    expect(getRegionChartProgress({}, 0, 0).percent).toBe(0);
  });

  it("crosses the charted threshold exactly once as fog only grows", () => {
    const steps = [0, 100, 260, 269, 270, 290, 300].map((count) => getRegionChartProgress(exploredKeys(0, 0, count), 0, 0));
    const crossings = steps.slice(1).filter((after, index) => crossedChartThreshold(steps[index]!, after));
    expect(crossings).toHaveLength(1);
    expect(crossings[0]!.percent).toBe(REGION_CHARTED_PERCENT);
  });

  it("describes the landscape from the region's own terrain", () => {
    const map = Array.from({ length: 15 }, (_, y) => Array.from({ length: 20 }, () => y < 9 ? Terrain.Tundra : Terrain.Mountain));
    expect(describeRegionLandscape(map)).toBe("Snowfields and high peaks");
    expect(describeRegionLandscape([[Terrain.Path]])).toBe("Untamed country");
    const card = createRegionCard("Frozen Vale", map, { explored: 0, total: 300, percent: 0 }, true);
    expect(card).toEqual({ kicker: "New region discovered", name: "Frozen Vale", detail: "Snowfields and high peaks · 0% charted" });
    expect(createRegionCard("Frozen Vale", map, { explored: 280, total: 300, percent: 93 }, false).detail).toMatch(/Charted$/);
  });
});

describe("signposts", () => {
  it("uses screen-space bearings with north up", () => {
    expect(getCompassDirection(0, -5)).toBe("N");
    expect(getCompassDirection(0, 5)).toBe("S");
    expect(getCompassDirection(5, 0)).toBe("E");
    expect(getCompassDirection(-5, 0)).toBe("W");
    expect(getCompassDirection(4, -4)).toBe("NE");
    expect(getCompassDirection(-4, 4)).toBe("SW");
    expect(getDistanceBand(10)).toBe("close by");
    expect(getDistanceBand(45)).toBe("a short walk");
    expect(getDistanceBand(90)).toBe("a long road");
  });

  it("stands once at each junction, never along a wide straight road", () => {
    const P = Terrain.Path;
    const G = Terrain.Grass;
    const tee = [
      [G, G, P, G, G], [G, G, P, G, G], [P, P, P, P, P], [G, G, G, G, G],
    ];
    expect(getSignpostTiles(tee)).toEqual([{ x: 2, y: 2 }]);
    const wide = Array.from({ length: 10 }, () => [G, P, P, G]);
    expect(getSignpostTiles(wide)).toEqual([]);
    const crossing = Array.from({ length: 9 }, (_, y) => Array.from({ length: 9 }, (_, x) =>
      x === 4 || x === 5 || y === 4 || y === 5 ? P : G));
    expect(getSignpostTiles(crossing)).toHaveLength(1);
  });

  it("names the nearest towns, never secret places, with directions that match the world", () => {
    const hidden = new Set([STARFALL_ATOLL.id]);
    let signposts = 0;
    for (let chunkY = 0; chunkY < WORLD_HEIGHT; chunkY++) {
      for (let chunkX = 0; chunkX < WORLD_WIDTH; chunkX++) {
        const chunk = getChunk(chunkX, chunkY);
        if (!chunk) continue;
        for (const tile of getSignpostTiles(chunk.mapData)) {
          signposts++;
          const directions = getSignpostDirections(chunkX, chunkY, tile.x, tile.y, CITIES, hidden);
          expect(directions).toHaveLength(2);
          for (const entry of directions) {
            expect(entry.cityId).not.toBe(STARFALL_ATOLL.id);
            const city = CITIES.find(({ id }) => id === entry.cityId)!;
            const dx = city.chunkX * MAP_WIDTH + city.tileX - (chunkX * MAP_WIDTH + tile.x);
            const dy = city.chunkY * MAP_HEIGHT + city.tileY - (chunkY * MAP_HEIGHT + tile.y);
            expect(entry.direction).toBe(getCompassDirection(dx, dy));
            if (entry.direction.includes("N")) expect(dy).toBeLessThan(0);
            if (entry.direction.includes("S")) expect(dy).toBeGreaterThan(0);
          }
          expect(formatSignpost(directions)).toMatch(/^Signpost: .+ (N|NE|E|SE|S|SW|W|NW) \(.+\) · .+$/);
        }
      }
    }
    expect(signposts).toBeGreaterThan(5);
  });
});
