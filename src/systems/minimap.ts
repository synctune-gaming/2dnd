import { Terrain } from "../data/mapTypes";
import { WORLD_ART_COLORS } from "./terrainArt";
import type { LayoutRect } from "./layout";

export type MinimapMarker = "exit" | "door" | "stairs" | "town" | "dungeon" | "boss" | "story";
export interface MinimapCell {
  readonly column: number;
  readonly row: number;
  readonly color: number;
  readonly explored: boolean;
  readonly marker?: MinimapMarker;
}
export interface MinimapPlan {
  readonly cells: readonly MinimapCell[];
  readonly hero: { readonly column: number; readonly row: number };
  readonly description: string;
}

/** Tiles along each side of the window. */
export const MINIMAP_TILES = 11;
const REACH = (MINIMAP_TILES - 1) / 2;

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

/** Follows the hero but stops at the map's edge, so the window is always full. */
function windowStart(center: number, length: number): number {
  return Math.max(0, Math.min(center - REACH, length - MINIMAP_TILES));
}

/** A north-up local window; fogged terrain and hidden markers never enter its output. */
export function createMinimapPlan(
  map: readonly (readonly Terrain[])[],
  playerX: number,
  playerY: number,
  isExplored: (x: number, y: number) => boolean,
  markers: ReadonlyMap<string, MinimapMarker | undefined> = new Map(),
): MinimapPlan {
  const left = windowStart(playerX, map[0]?.length ?? 0);
  const top = windowStart(playerY, map.length);
  const cells: MinimapCell[] = [];
  const visibleMarkers: string[] = [];
  for (let row = 0; row < MINIMAP_TILES; row++) {
    for (let column = 0; column < MINIMAP_TILES; column++) {
      const x = left + column;
      const y = top + row;
      const terrain = map[y]?.[x];
      if (terrain === undefined) continue;
      const explored = isExplored(x, y);
      const key = `${x},${y}`;
      const marker = explored ? markers.has(key) ? markers.get(key) : terrainMarker(terrain) : undefined;
      cells.push({ column, row, explored, color: explored ? WORLD_ART_COLORS[terrain] : 0x27353c, marker });
      if (marker) visibleMarkers.push(`${marker} ${describeOffset(x - playerX, y - playerY)}`);
    }
  }
  return {
    cells, hero: { column: playerX - left, row: playerY - top },
    description: `North-up exploration minimap. Tile ${playerX + 1}, ${playerY + 1}. `
      + (visibleMarkers.length ? `${visibleMarkers.join("; ")}. ` : "")
      + "Dark areas are unexplored. The white arrow is your position.",
  };
}

export function getMinimapBounds(viewport: LayoutRect, playerX: number, playerY: number): LayoutRect {
  const size = Math.min(120, Math.max(80, Math.min(viewport.width, viewport.height) * 0.24));
  const avoidHero = playerX >= 16 && playerY <= 4;
  return {
    x: avoidHero ? viewport.x + 8 : viewport.x + viewport.width - size - 8,
    y: viewport.y + 8, width: size, height: size,
  };
}
