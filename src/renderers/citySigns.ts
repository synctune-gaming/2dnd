import type * as Phaser from "phaser";
import { TILE_SIZE } from "../config";
import type { CityChunk, CityData } from "../data/mapTypes";
import type { EmblemId } from "../systems/cityEmblems";
import { getCityServiceId } from "../systems/cityServices";
import { createSignArt, getSignKey, type SignMount } from "../systems/citySigns";
import { getCityGround } from "../systems/cityThemes";
import { createSmoothTexture } from "./pixelTexture";

/** Below the interface, above roofs and figures of the flat map. */
const SIGN_DEPTH = 14;

/** Hangs a carved sign on every explored shop and library of a street. */
export function renderCitySigns(
  scene: Phaser.Scene, city: CityData, chunk: CityChunk, isExplored: (x: number, y: number) => boolean,
): Phaser.GameObjects.Sprite[] {
  const ground = getCityGround(city);
  const buildings = chunk.buildings ?? [];
  const add = (emblem: EmblemId, mount: SignMount, x: number, y: number): Phaser.GameObjects.Sprite => {
    const key = getSignKey(emblem, mount, city, ground);
    createSmoothTexture(scene, key, createSignArt(key));
    // A stall's own sign stands on its awning, one tile behind the customer.
    const foot = mount === "stall" ? y : y + 1;
    return scene.add.sprite((x + 0.5) * TILE_SIZE, foot * TILE_SIZE, key).setOrigin(0.5, mount === "stall" ? 1.6 : 1.9)
      .setDepth(SIGN_DEPTH).setName("city-sign").setData({ signFoot: foot, signDoor: mount === "wall" ? { x, y } : undefined });
  };
  const signs = chunk.shops.filter(({ x, y }) => isExplored(x, y)).map((shop) => add(
    getCityServiceId(shop),
    shop.venue === "stall" ? "stall"
      : buildings.some((building) => shop.x >= building.x && shop.x < building.x + building.width && shop.y >= building.y && shop.y < building.y + building.height) ? "wall" : "post",
    shop.x, shop.y,
  ));
  for (const { kind, door } of buildings) if (kind === "library" && door && isExplored(door.x, door.y)) signs.push(add("library", "wall", door.x, door.y));
  return signs;
}
