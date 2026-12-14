import type * as Phaser from "phaser";
import { Terrain } from "../data/mapTypes";
import { TILE_SIZE } from "../config";
import { createPavilionArt, createShrineArt, createWindmillSailsArt, createWindmillTowerArt } from "../systems/cityArt";
import { CITY_LANDMARK_TERRAINS } from "../systems/citySurface";
import { artNoise } from "../systems/pixelArt";
import { createPixelTexture } from "./pixelTexture";

export interface CityLandmarkGroup {
  readonly terrain: Terrain;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Connected landmark tiles form one landmark, rather than repeated miniature props. */
export function getCityLandmarkGroups(map: readonly (readonly Terrain[])[]): CityLandmarkGroup[] {
  const groups: CityLandmarkGroup[] = [];
  const visited = new Set<string>();
  for (let y = 0; y < map.length; y++) {
    for (let x = 0; x < map[y]!.length; x++) {
      const terrain = map[y]![x]!;
      if (!CITY_LANDMARK_TERRAINS.includes(terrain) || visited.has(`${x},${y}`)) continue;
      const tiles: Array<{ x: number; y: number }> = [];
      const queue = [{ x, y }];
      while (queue.length) {
        const tile = queue.pop()!;
        const key = `${tile.x},${tile.y}`;
        if (visited.has(key) || map[tile.y]?.[tile.x] !== terrain) continue;
        visited.add(key);
        tiles.push(tile);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) queue.push({ x: tile.x + dx!, y: tile.y + dy! });
      }
      const left = Math.min(...tiles.map((tile) => tile.x));
      const top = Math.min(...tiles.map((tile) => tile.y));
      groups.push({
        terrain, left, top,
        width: Math.max(...tiles.map((tile) => tile.x)) - left + 1,
        height: Math.max(...tiles.map((tile) => tile.y)) - top + 1,
      });
    }
  }
  return groups;
}

function ensureTexture(scene: Phaser.Scene, key: string, create: () => Parameters<typeof createPixelTexture>[2]): string {
  if (!scene.textures.exists(key)) createPixelTexture(scene, key, create());
  return key;
}

/** Landmarks keep their exact blocked tiles; taller art only rises above them. */
export function renderCityLandmarks(
  scene: Phaser.Scene, map: Terrain[][], explored: (x: number, y: number) => boolean,
  animate: (sprite: Phaser.GameObjects.Sprite) => void = () => undefined,
): Phaser.GameObjects.Sprite[] {
  const sprites: Phaser.GameObjects.Sprite[] = [];
  for (const group of getCityLandmarkGroups(map)) {
    let allExplored = true;
    for (let y = group.top; y < group.top + group.height; y++) {
      for (let x = group.left; x < group.left + group.width; x++) {
        if (map[y]![x] === group.terrain && !explored(x, y)) allExplored = false;
      }
    }
    if (!allExplored) continue;
    const centerX = (group.left + group.width / 2) * TILE_SIZE;
    const bottom = (group.top + group.height) * TILE_SIZE;
    if (group.terrain === Terrain.Fountain) {
      sprites.push(scene.add.sprite(centerX, (group.top + group.height / 2) * TILE_SIZE, "prop_fountain")
        .setDisplaySize(group.width * TILE_SIZE, group.height * TILE_SIZE).setDepth(6));
    } else if (group.terrain === Terrain.Casino) {
      const seed = artNoise(group.left, group.top, 401);
      const key = ensureTexture(scene, `city_pavilion_${group.width}x${group.height}_${seed % 4}`,
        () => createPavilionArt(group.width, group.height, seed));
      sprites.push(scene.add.sprite(centerX, bottom, key).setOrigin(0.5, 1).setDepth(7).setName("city-pavilion"));
    } else if (group.terrain === Terrain.Temple) {
      for (let x = group.left; x < group.left + group.width; x++) {
        sprites.push(scene.add.sprite((x + 0.5) * TILE_SIZE, bottom, ensureTexture(scene, "city_shrine", createShrineArt))
          .setOrigin(0.5, 1).setDepth(7).setName("city-shrine"));
      }
    } else {
      for (let x = group.left; x < group.left + group.width; x++) {
        const towerX = (x + 0.5) * TILE_SIZE;
        sprites.push(scene.add.sprite(towerX, bottom, ensureTexture(scene, "city_windmill", createWindmillTowerArt))
          .setOrigin(0.5, 1).setDepth(7).setName("city-windmill"));
        const sails = scene.add.sprite(towerX, bottom - 38, ensureTexture(scene, "city_windmill_sails", createWindmillSailsArt))
          .setDepth(7.5).setName("city-windmill-sails");
        sprites.push(sails);
        animate(sails);
      }
    }
  }
  return sprites;
}
