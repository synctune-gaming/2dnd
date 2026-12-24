import { getCityChunk, getCityChunkCount } from "../data/map";
import { Terrain, type CityData } from "../data/mapTypes";
import { getCityBuildingStyle } from "./cityArt";
import type { EmblemId } from "./cityEmblems";
import { getCityServiceDescriptions, getCityServiceId, getCityShopSignLabel } from "./cityServices";
import { getCityGround, getCityThemeLook } from "./cityThemes";
import type { LayoutRect } from "./layout";
import { WORLD_ART_COLORS } from "./terrainArt";

/** Somewhere worth finding: a shop, a home, a library or a temple. */
export interface TownMapPlace { readonly x: number; readonly y: number; readonly emblem: EmblemId; readonly label: string }
export interface TownMapPlan {
  readonly name: string;
  /** The street shown, and the room the hero is in when that is indoors. */
  readonly district: number;
  readonly room?: string;
  readonly ground: readonly (readonly number[])[];
  readonly roofs: readonly (LayoutRect & { readonly color: number })[];
  readonly places: readonly TownMapPlace[];
  /** Ways out of this street: to the wilds or to another district. */
  readonly exits: readonly { readonly x: number; readonly y: number }[];
  readonly hero: { readonly x: number; readonly y: number };
  readonly description: string;
}

/** Follow the doors from a room to the street it stands on. */
function findStreet(city: CityData, chunkIndex: number, x: number, y: number): { district: number; x: number; y: number } {
  const queue = [{ district: chunkIndex, x, y }];
  const seen = new Set([chunkIndex]);
  for (const place of queue) {
    if (!getCityChunk(city, place.district)?.interior) return place;
    for (const door of city.connections) {
      if (door.fromChunkIndex !== place.district || seen.has(door.toChunkIndex)) continue;
      seen.add(door.toChunkIndex);
      queue.push({ district: door.toChunkIndex, x: door.toX, y: door.toY });
    }
  }
  throw new Error(`[townMap] ${city.id} room ${chunkIndex} does not lead to a street.`);
}

/** The streets of a town, without its rooms. */
export function getTownDistricts(city: CityData): number[] {
  return Array.from({ length: getCityChunkCount(city) }, (_value, index) => index)
    .filter((index) => !getCityChunk(city, index)?.interior);
}

/** Street props stand on the town's own ground, whatever they are made of. */
function getStreetColor(city: CityData, terrain: Terrain): number {
  const look = getCityThemeLook(city.theme);
  if (terrain === Terrain.CityWall && look) return look.wallColor;
  if (WORLD_ART_COLORS[terrain] !== WORLD_ART_COLORS[Terrain.CityFloor]) return WORLD_ART_COLORS[terrain];
  return look?.groundColor ?? WORLD_ART_COLORS[getCityGround(city)];
}

/** The whole street the hero is on, or the one outside the room they are in. */
export function createTownMapPlan(city: CityData, chunkIndex: number, playerX: number, playerY: number): TownMapPlan {
  const { district, x: heroX, y: heroY } = findStreet(city, chunkIndex, playerX, playerY);
  const chunk = getCityChunk(city, district)!;
  const room = district === chunkIndex ? undefined : getCityChunk(city, chunkIndex)?.name;
  const places: TownMapPlace[] = chunk.shops.map((shop) => {
    const label = getCityShopSignLabel(shop);
    return { x: shop.x, y: shop.y, emblem: getCityServiceId(shop), label: label[0] + label.slice(1).toLowerCase() };
  });
  const roofs: Array<LayoutRect & { color: number }> = [];
  for (const building of chunk.buildings ?? []) {
    const { x, y, width, height } = building;
    roofs.push({ x, y, width, height, color: getCityBuildingStyle(getCityGround(city), building, city.theme).roof });
    if (building.kind === "shop") continue;
    const door = building.door ?? { x: x + (width >> 1), y: y + height - 1 };
    places.push({ x: door.x, y: door.y, ...(building.kind === "library"
      ? { emblem: "library", label: "Library" } : { emblem: "home", label: "Home" }) });
  }
  const exits = city.connections
    .filter((door) => door.fromChunkIndex === district && !getCityChunk(city, door.toChunkIndex)?.interior)
    .map(({ fromX, fromY }) => ({ x: fromX, y: fromY }));
  chunk.mapData.forEach((row, y) => row.forEach((terrain, x) => {
    if (terrain === Terrain.Temple) places.push({ x, y, emblem: "temple", label: "Temple" });
    if (terrain === Terrain.CityExit) exits.push({ x, y });
  }));
  const others = places.filter(({ emblem }) => emblem === "home" || emblem === "library" || emblem === "temple")
    .map(({ label, x, y }) => `${label} at tile ${x + 1}, ${y + 1}`);
  return {
    name: chunk.name, district, room, places, roofs, exits, hero: { x: heroX, y: heroY },
    ground: chunk.mapData.map((row) => row.map((terrain) => getStreetColor(city, terrain))),
    description: `North-up map of ${chunk.name}. You are ${room ? `inside ${room}` : "outside"}, at tile ${heroX + 1}, ${heroY + 1}. `
      + `${[...getCityServiceDescriptions(chunk.shops), ...others].join("; ")}.`,
  };
}
