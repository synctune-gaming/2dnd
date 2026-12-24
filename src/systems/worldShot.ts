import { GAME_HEIGHT, TILE_SIZE } from "../config";
import { MAP_HEIGHT, MAP_WIDTH } from "../data/mapTypes";

export type PlaceKind = "world" | "city" | "room" | "dungeon";

/** How far the lens looks down, how far away it is, and how close to the map edge it may aim. */
export interface WorldShot {
  readonly pitch: number;
  readonly distance: number;
  readonly edgeX: number;
  readonly north: number;
  readonly south: number;
}

/** Vertical opening of the lens in degrees. */
export const WORLD_FOV = 30;
const HALF_FOV = WORLD_FOV * Math.PI / 360;
const ASPECT = MAP_WIDTH * TILE_SIZE / GAME_HEIGHT;

/** The edges keep the lens over the map, so walking to an exit never shows the land behind it. */
export const WORLD_SHOTS: Readonly<Record<PlaceKind, WorldShot>> = {
  world: { pitch: 0.56, distance: 19, edgeX: 6, north: 5.4, south: 6.5 },
  city: { pitch: 0.53, distance: 18.5, edgeX: 5.8, north: 5.4, south: 6.5 },
  room: { pitch: 0.78, distance: 18, edgeX: 6.6, north: 6.2, south: 5.2 },
  dungeon: { pitch: 0.8, distance: 19, edgeX: 6, north: 6.6, south: 5.4 },
};

export interface GroundPoint { readonly x: number; readonly z: number }

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Where the lens aims for a target in tiles; a smaller inset lets it closer to the edges. */
export function getWorldAim(shot: WorldShot, target: GroundPoint, inset = 1): GroundPoint {
  return {
    x: clamp(target.x, shot.edgeX * inset, MAP_WIDTH - shot.edgeX * inset),
    z: clamp(target.z, shot.north * inset, MAP_HEIGHT - shot.south * inset),
  };
}

/** The strip of ground on screen: nearest and farthest line, and half the width at any line. */
export function getGroundInView(shot: WorldShot, aim: GroundPoint): { readonly near: number; readonly far: number; halfWidth(z: number): number } {
  const height = Math.sin(shot.pitch) * shot.distance;
  const lens = aim.z + Math.cos(shot.pitch) * shot.distance;
  return {
    near: lens - height / Math.tan(shot.pitch + HALF_FOV),
    far: lens - height / Math.tan(shot.pitch - HALF_FOV),
    halfWidth: (z) => ((lens - z) * Math.cos(shot.pitch) + height * Math.sin(shot.pitch)) * Math.tan(HALF_FOV) * ASPECT,
  };
}

/** One step ahead of the lens, so land is already drawn when it scrolls in. */
const MARGIN = 1;

/** Every map tile the hero's view shows from a tile. */
export function getTilesInView(kind: PlaceKind, x: number, y: number): readonly { readonly x: number; readonly y: number }[] {
  const shot = WORLD_SHOTS[kind];
  const aim = getWorldAim(shot, { x: x + 0.5, z: y + 0.5 });
  const view = getGroundInView(shot, aim);
  const tiles: { x: number; y: number }[] = [];
  for (let row = Math.max(0, Math.floor(view.far - MARGIN)); row < MAP_HEIGHT && row <= view.near + MARGIN; row++) {
    const half = view.halfWidth(row) + MARGIN;
    for (let column = Math.max(0, Math.floor(aim.x - half)); column < MAP_WIDTH && column <= aim.x + half; column++) {
      tiles.push({ x: column, y: row });
    }
  }
  return tiles;
}
