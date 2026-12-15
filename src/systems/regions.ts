import { MAP_HEIGHT, MAP_WIDTH, Terrain } from "../data/mapTypes";
import type { CityData } from "../data/mapTypes";

/** Share of a region's tiles that must be revealed before it counts as charted. */
export const REGION_CHARTED_PERCENT = 90;
/** Base cartographer's fee for charting a region; difficulty scaling applies on top. */
export const REGION_CHARTED_GOLD = 25;

export interface RegionChartProgress {
  readonly explored: number;
  readonly total: number;
  readonly percent: number;
}

/** Derived from persisted fog keys only; nothing new is saved. */
export function getRegionChartProgress(
  exploredTiles: Readonly<Record<string, boolean>>, chunkX: number, chunkY: number,
): RegionChartProgress {
  let explored = 0;
  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      if (exploredTiles[`${chunkX},${chunkY},${x},${y}`]) explored++;
    }
  }
  const total = MAP_WIDTH * MAP_HEIGHT;
  return { explored, total, percent: Math.floor(explored * 100 / total) };
}

/** True exactly once per saved state: fog keys are monotonic and saved with the reward. */
export function crossedChartThreshold(before: RegionChartProgress, after: RegionChartProgress): boolean {
  return before.percent < REGION_CHARTED_PERCENT && after.percent >= REGION_CHARTED_PERCENT;
}

const LANDSCAPE_WORDS: ReadonlyArray<{ readonly terrains: readonly Terrain[]; readonly words: string }> = [
  { terrains: [Terrain.Grass, Terrain.Flower, Terrain.CropField], words: "open meadows" },
  { terrains: [Terrain.Forest], words: "old woods" },
  { terrains: [Terrain.DeepForest, Terrain.Mushroom], words: "deep forest" },
  { terrains: [Terrain.Mountain], words: "high peaks" },
  { terrains: [Terrain.Water, Terrain.River], words: "lakes and rivers" },
  { terrains: [Terrain.Sand, Terrain.Cactus], words: "shifting dunes" },
  { terrains: [Terrain.Tundra], words: "snowfields" },
  { terrains: [Terrain.Swamp], words: "murky bogs" },
  { terrains: [Terrain.Volcanic, Terrain.Geyser], words: "smoking lava fields" },
  { terrains: [Terrain.Canyon], words: "red canyons" },
];

/** A short landscape line from the region's own terrain, so the card never drifts from the map. */
export function describeRegionLandscape(map: readonly (readonly Terrain[])[]): string {
  const counts = LANDSCAPE_WORDS.map(({ terrains, words }) => ({
    words, count: map.reduce((total, row) => total + row.filter((terrain) => terrains.includes(terrain)).length, 0),
  })).filter(({ count }) => count >= 12).sort((a, b) => b.count - a.count);
  if (counts.length === 0) return "Untamed country";
  const [first, second] = counts;
  const phrase = second ? `${first!.words} and ${second.words}` : first!.words;
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

export interface RegionCard {
  readonly kicker: string;
  readonly name: string;
  readonly detail: string;
}

export function createRegionCard(
  name: string, map: readonly (readonly Terrain[])[], progress: RegionChartProgress, firstVisit: boolean,
): RegionCard {
  const charted = progress.percent >= REGION_CHARTED_PERCENT ? "Charted" : `${progress.percent}% charted`;
  return {
    kicker: firstVisit ? "New region discovered" : "Entering",
    name,
    detail: `${describeRegionLandscape(map)} · ${charted}`,
  };
}

// ── Signposts ────────────────────────────────────────────────────────

const COMPASS = ["E", "NE", "N", "NW", "W", "SW", "S", "SE"] as const;
export type CompassDirection = typeof COMPASS[number];

/** Screen y grows downward, so dy is negated before the bearing; 8 sectors of 45 degrees. */
export function getCompassDirection(dx: number, dy: number): CompassDirection {
  const angle = Math.atan2(-dy, dx);
  const sector = Math.round(angle / (Math.PI / 4));
  return COMPASS[(sector + 8) % 8]!;
}

export type DistanceBand = "close by" | "a short walk" | "a long road";

export function getDistanceBand(tiles: number): DistanceBand {
  if (tiles <= 20) return "close by";
  if (tiles <= 60) return "a short walk";
  return "a long road";
}

export interface SignpostDirection {
  readonly cityId: string;
  readonly name: string;
  readonly direction: CompassDirection;
  readonly distance: DistanceBand;
}

const SIGNPOST_ARM = 2;
const SIGNPOST_SPACING = 3;

function roadArm(map: readonly (readonly Terrain[])[], x: number, y: number, dx: number, dy: number): number {
  let length = 0;
  while (map[y + dy * (length + 1)]?.[x + dx * (length + 1)] === Terrain.Path) length++;
  return length;
}

/**
 * Junctions: road tiles with real arms (not just a parallel lane) in three or more directions.
 * Wide crossings collapse to one post, kept a few tiles apart.
 */
export function getSignpostTiles(map: readonly (readonly Terrain[])[]): Array<{ x: number; y: number }> {
  const tiles: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < map.length; y++) {
    for (let x = 0; x < map[y]!.length; x++) {
      if (map[y]![x] !== Terrain.Path) continue;
      const arms = [[0, -1], [1, 0], [0, 1], [-1, 0]]
        .filter(([dx, dy]) => roadArm(map, x, y, dx!, dy!) >= SIGNPOST_ARM).length;
      if (arms < 3) continue;
      if (tiles.some((tile) => Math.max(Math.abs(tile.x - x), Math.abs(tile.y - y)) <= SIGNPOST_SPACING)) continue;
      tiles.push({ x, y });
    }
  }
  return tiles;
}

/** Nearest towns by straight-line world distance; secret places are never named. */
export function getSignpostDirections(
  chunkX: number, chunkY: number, x: number, y: number,
  cities: readonly CityData[], hiddenCityIds: ReadonlySet<string>, limit = 2,
): SignpostDirection[] {
  const worldX = chunkX * MAP_WIDTH + x;
  const worldY = chunkY * MAP_HEIGHT + y;
  return cities
    .filter((city) => !hiddenCityIds.has(city.id))
    .map((city) => {
      const dx = city.chunkX * MAP_WIDTH + city.tileX - worldX;
      const dy = city.chunkY * MAP_HEIGHT + city.tileY - worldY;
      return { city, dx, dy, distance: Math.hypot(dx, dy) };
    })
    .filter(({ distance }) => distance > 0)
    .sort((a, b) => a.distance - b.distance || a.city.id.localeCompare(b.city.id))
    .slice(0, limit)
    .map(({ city, dx, dy, distance }) => ({
      cityId: city.id, name: city.name, direction: getCompassDirection(dx, dy), distance: getDistanceBand(distance),
    }));
}

export function formatSignpost(directions: readonly SignpostDirection[]): string {
  return `Signpost: ${directions.map(({ name, direction, distance }) => `${name} ${direction} (${distance})`).join(" · ")}`;
}
