import { Terrain, type CityChunk, type CityTheme } from "../data/mapTypes";
import { getCityBuildingStyle } from "./cityArt";
import type { EmblemId } from "./cityEmblems";
import { getCityServiceId } from "./cityServices";
import { WORLD_ART_COLORS } from "./terrainArt";
import type { LayoutRect } from "./layout";

export type MinimapMarker = "exit" | "door" | "stairs" | "town" | "dungeon" | "boss" | "story";
export interface MinimapCell {
  readonly dx: number;
  readonly dy: number;
  readonly color: number;
  readonly explored: boolean;
  readonly marker?: MinimapMarker;
}
/** Somewhere worth finding: a shop, a home, a library or a temple. */
export interface MinimapPlace { readonly x: number; readonly y: number; readonly emblem: EmblemId }
/** Offsets in tiles from the player; places too far away wait on the rim, in their direction. */
export interface MinimapPin { readonly dx: number; readonly dy: number; readonly emblem: EmblemId; readonly rim: boolean }
export interface MinimapStreet {
  readonly places: readonly MinimapPlace[];
  /** Roof colors by "x,y", so buildings stand out from the ground. */
  readonly roofs: ReadonlyMap<string, number>;
}
export interface MinimapPlan {
  readonly pins: readonly MinimapPin[];
  readonly cells: readonly MinimapCell[];
  readonly description: string;
}

function describeOffset(dx: number, dy: number): string {
  return `${Math.abs(dx)} ${dx < 0 ? "west" : "east"}, ${Math.abs(dy)} ${dy < 0 ? "north" : "south"}`;
}

function terrainMarker(terrain: Terrain): MinimapMarker | undefined {
  if (terrain === Terrain.CityGate || terrain === Terrain.ArenaGate) return "door";
  if (terrain === Terrain.CityStairs || terrain === Terrain.MineCart || terrain === Terrain.Gondola) return "stairs";
  if (terrain === Terrain.CityExit || terrain === Terrain.DungeonExit) return "exit";
  if (terrain === Terrain.DungeonStairs) return "stairs";
  if (terrain === Terrain.Town) return "town";
  if (terrain === Terrain.Dungeon) return "dungeon";
  if (terrain === Terrain.Boss || terrain === Terrain.DungeonBoss) return "boss";
  return undefined;
}

const RADIUS = 5;
const RIM = 5.4;
/** Pins closer together than this would hide each other. */
const PIN_GAP = 1.6;
const RIM_STEP = 0.1;
/** From the true direction outwards, up to half a turn either way. */
const RIM_SLIDES = Array.from({ length: 61 }, (_value, index) => (index % 2 ? 1 : -1) * Math.ceil(index / 2));

/** What a street offers; only the front door of each building is marked. */
export function getMinimapStreet(chunk: Pick<CityChunk, "mapData" | "shops" | "buildings">, ground: Terrain, theme?: CityTheme): MinimapStreet {
  const roofs = new Map<string, number>();
  const places: MinimapPlace[] = chunk.shops.map((shop) => ({ x: shop.x, y: shop.y, emblem: getCityServiceId(shop) }));
  for (const building of chunk.buildings ?? []) {
    const { roof } = getCityBuildingStyle(ground, building, theme);
    for (let y = building.y; y < building.y + building.height; y++) {
      for (let x = building.x; x < building.x + building.width; x++) roofs.set(`${x},${y}`, roof);
    }
    if (building.kind === "shop") continue;
    const { x, y } = building.door ?? { x: building.x + (building.width >> 1), y: building.y + building.height - 1 };
    places.push({ x, y, emblem: building.kind === "library" ? "library" : "home" });
  }
  chunk.mapData.forEach((row, y) => row.forEach((terrain, x) => {
    if (terrain === Terrain.Temple) places.push({ x, y, emblem: "temple" });
  }));
  return { places, roofs };
}

function placePins(places: readonly MinimapPlace[], playerX: number, playerY: number, isExplored: (x: number, y: number) => boolean): MinimapPin[] {
  const pins: MinimapPin[] = [];
  const near = places.filter(({ x, y }) => isExplored(x, y) && (x !== playerX || y !== playerY))
    .map(({ x, y, emblem }) => ({ dx: x - playerX, dy: y - playerY, emblem, distance: Math.hypot(x - playerX, y - playerY) }))
    .sort((a, b) => a.distance - b.distance);
  const isFree = (x: number, y: number): boolean => pins.every(({ dx, dy }) => Math.hypot(dx - x, dy - y) >= PIN_GAP);
  for (const { dx, dy, emblem, distance } of near) {
    if (distance <= RADIUS) {
      if (emblem !== "home" || isFree(dx, dy)) pins.push({ dx, dy, emblem, rim: false });
      continue;
    }
    if (emblem === "home") continue;
    // Pins that share a direction slide apart along the rim, the nearest place keeping its spot.
    const angles = RIM_SLIDES.map((slide) => Math.atan2(dy, dx) + slide * RIM_STEP);
    const angle = angles.find((turn) => isFree(Math.cos(turn) * RIM, Math.sin(turn) * RIM)) ?? angles[0]!;
    pins.push({ dx: Math.cos(angle) * RIM, dy: Math.sin(angle) * RIM, emblem, rim: true });
  }
  return pins;
}

/** A north-up local window; fogged terrain and hidden markers never enter its output. */
export function createMinimapPlan(
  map: readonly (readonly Terrain[])[],
  playerX: number,
  playerY: number,
  isExplored: (x: number, y: number) => boolean,
  markers: ReadonlyMap<string, MinimapMarker | undefined> = new Map(),
  street?: MinimapStreet,
): MinimapPlan {
  const pins = placePins(street?.places ?? [], playerX, playerY, isExplored);
  const pinned = new Set(pins.filter(({ rim }) => !rim).map(({ dx, dy }) => `${playerX + dx},${playerY + dy}`));
  const cells: MinimapCell[] = [];
  const visibleMarkers: string[] = [];
  for (let dy = -RADIUS; dy <= RADIUS; dy++) {
    for (let dx = -RADIUS; dx <= RADIUS; dx++) {
      if (dx * dx + dy * dy > RADIUS * RADIUS) continue;
      const x = playerX + dx;
      const y = playerY + dy;
      const terrain = map[y]?.[x];
      if (terrain === undefined) continue;
      const explored = isExplored(x, y);
      const key = `${x},${y}`;
      const marker = explored && !pinned.has(key) ? markers.has(key) ? markers.get(key) : terrainMarker(terrain) : undefined;
      cells.push({ dx, dy, explored, color: explored ? street?.roofs.get(key) ?? WORLD_ART_COLORS[terrain] : 0x27353c, marker });
      if (marker) visibleMarkers.push(`${marker} ${describeOffset(dx, dy)}`);
    }
  }
  // Shops are listed by name elsewhere, so only the other buildings are read out here.
  for (const { dx, dy, emblem, rim } of pins) if (!rim && (emblem === "home" || emblem === "library" || emblem === "temple")) visibleMarkers.push(`${emblem} ${describeOffset(dx, dy)}`);
  return {
    cells, pins,
    description: `North-up exploration minimap. Tile ${playerX + 1}, ${playerY + 1}. `
      + (visibleMarkers.length ? `${visibleMarkers.join("; ")}. ` : "")
      + "Dark areas are unexplored. The white arrow is your position.",
  };
}

export function getMinimapBounds(viewport: LayoutRect, playerX: number, playerY: number): LayoutRect {
  const width = Math.min(120, Math.max(80, viewport.width * 0.24));
  const height = Math.min(124, Math.max(88, viewport.height * 0.24));
  const avoidHero = playerX >= 16 && playerY <= 4;
  return {
    x: avoidHero ? viewport.x + 8 : viewport.x + viewport.width - width - 8,
    y: viewport.y + 8, width, height,
  };
}
