import { Terrain } from "../data/mapTypes";
import { TimePeriod } from "./daynight";
import { WeatherType } from "./weather";
import { artNoise } from "./pixelArt";

/** Presentation-only creatures and motes; never collide, block, persist or consume gameplay RNG. */
export type AmbientKind = "butterfly" | "firefly" | "leaf" | "snowMote" | "dust" | "ember" | "glint" | "birdShadow";

export interface AmbientAgent {
  readonly id: string;
  readonly kind: AmbientKind;
  /** Tile coordinates; the renderer converts to pixels. */
  readonly x: number;
  readonly y: number;
  /** Stable per-agent variation (timing, drift direction). */
  readonly seed: number;
}

export interface AmbientLifeInput {
  readonly map: readonly (readonly Terrain[])[];
  readonly explored: (x: number, y: number) => boolean;
  readonly period: TimePeriod;
  readonly weather: WeatherType;
  readonly seed: number;
  readonly reducedMotion: boolean;
}

const MEADOW = new Set([Terrain.Grass, Terrain.Flower, Terrain.Path, Terrain.CropField]);
const WOODS = new Set([Terrain.Forest, Terrain.DeepForest]);
const DRY = new Set([Terrain.Sand, Terrain.Canyon, Terrain.Cactus]);
const ASH = new Set([Terrain.Volcanic, Terrain.Geyser]);
const WET = new Set([Terrain.Swamp, Terrain.Mushroom]);
const WATER = new Set([Terrain.Water, Terrain.River]);

/** Upper bound on live ambient objects, so a busy chunk cannot flood the display list. */
export const MAX_AMBIENT_AGENTS = 14;

function pick(tiles: readonly { x: number; y: number }[], count: number, seed: number, salt: number): Array<{ x: number; y: number }> {
  const chosen: Array<{ x: number; y: number }> = [];
  if (tiles.length === 0) return chosen;
  const used = new Set<number>();
  for (let index = 0; chosen.length < Math.min(count, tiles.length) && index < count * 6; index++) {
    const at = artNoise(index, salt, seed) % tiles.length;
    if (used.has(at)) continue;
    used.add(at);
    chosen.push(tiles[at]!);
  }
  return chosen;
}

export function planAmbientLife(input: AmbientLifeInput): AmbientAgent[] {
  if (input.reducedMotion || input.period === TimePeriod.Dungeon) return [];
  const buckets = { meadow: [] as Array<{ x: number; y: number }>, woods: [] as Array<{ x: number; y: number }>,
    dry: [] as Array<{ x: number; y: number }>, ash: [] as Array<{ x: number; y: number }>,
    wet: [] as Array<{ x: number; y: number }>, water: [] as Array<{ x: number; y: number }>,
    snow: [] as Array<{ x: number; y: number }> };
  for (let y = 0; y < input.map.length; y++) {
    for (let x = 0; x < input.map[y]!.length; x++) {
      if (!input.explored(x, y)) continue;
      const terrain = input.map[y]![x]!;
      if (MEADOW.has(terrain)) buckets.meadow.push({ x, y });
      else if (WOODS.has(terrain)) buckets.woods.push({ x, y });
      else if (DRY.has(terrain)) buckets.dry.push({ x, y });
      else if (ASH.has(terrain)) buckets.ash.push({ x, y });
      else if (WET.has(terrain)) buckets.wet.push({ x, y });
      else if (WATER.has(terrain)) buckets.water.push({ x, y });
      else if (terrain === Terrain.Tundra) buckets.snow.push({ x, y });
    }
  }
  const night = input.period === TimePeriod.Night || input.period === TimePeriod.Dusk;
  const calm = input.weather === WeatherType.Clear || input.weather === WeatherType.Fog;
  const agents: AmbientAgent[] = [];
  const add = (kind: AmbientKind, tiles: readonly { x: number; y: number }[], count: number, salt: number): void => {
    pick(tiles, count, input.seed, salt).forEach((tile, index) => agents.push({
      id: `${kind}:${tile.x},${tile.y}:${index}`, kind, x: tile.x, y: tile.y,
      seed: artNoise(tile.x, tile.y, input.seed + salt + index),
    }));
  };
  if (calm) {
    if (night) {
      add("firefly", [...buckets.meadow, ...buckets.woods, ...buckets.wet], 6, 11);
    } else {
      add("butterfly", buckets.meadow, 3, 13);
      add("leaf", buckets.woods, 2, 17);
      add("dust", buckets.dry, 2, 19);
      if (buckets.meadow.length + buckets.woods.length > 40) add("birdShadow", [...buckets.meadow, ...buckets.woods], 1, 23);
    }
    add("glint", buckets.water, night ? 1 : 3, 29);
  }
  if (input.weather !== WeatherType.Snow) add("snowMote", buckets.snow, 3, 31);
  add("ember", buckets.ash, 3, 37);
  return agents.slice(0, MAX_AMBIENT_AGENTS);
}
