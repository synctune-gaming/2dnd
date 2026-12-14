import type * as Phaser from "phaser";
import { shadePixelColor as shade } from "../systems/pixelArt";
import { Terrain, type CityBuildingData } from "../data/mapTypes";
import { getChimneyAnchor, getCityBuildingStyle, type CityBuildingStyle } from "../systems/cityArt";
import { TILE_SIZE } from "../config";
import type { SceneryPainter } from "./pixelScenery";

export interface BuildingArtBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly doorX: number;
}

export interface BuildingWindowRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Window panes shared by the painter and the night-glow overlay, so lit panes match the art. */
export function getBuildingWindowRects(bounds: BuildingArtBounds): readonly BuildingWindowRect[] {
  const eave = bounds.y + bounds.height - 38;
  return [bounds.x + 15, bounds.x + bounds.width - 23].map((x) => ({ x, y: eave + 6, width: 8, height: 7 }));
}

export function getBuildingLanternPoint(bounds: BuildingArtBounds): { x: number; y: number } {
  return { x: bounds.doorX + 12, y: bounds.y + bounds.height - 30 };
}

/** A shared pitched roof, shaded facade and lit windows, not an opaque rectangular lid. */
export function drawBuildingExterior(
  graphics: SceneryPainter, bounds: BuildingArtBounds, roof: number, enterable = true,
  part: "all" | "facade" | "roof" = "all", style?: CityBuildingStyle,
): void {
  const { x, y, width: w, height: h, doorX } = bounds;
  const fill = (color: number, points: readonly { x: number; y: number }[]): void => {
    graphics.fillStyle(color).beginPath().moveTo(points[0]!.x, points[0]!.y);
    for (const point of points.slice(1)) graphics.lineTo(point.x, point.y);
    graphics.closePath().fillPath();
  };
  const eave = y + h - 38;
  const peak = Math.max(0, y - 6);
  if (part !== "roof") {
    graphics.fillStyle(style?.outline ?? 0x726957).fillRect(x + 3, eave, w - 6, 38);
    graphics.fillStyle(style?.wall ?? 0xd0bf98).fillRect(x + 4, eave, w - 11, 34);
    graphics.fillStyle(style?.wallLight ?? 0xe5d3a5).fillRect(x + 5, eave + 2, 3, 31);
    graphics.fillStyle(style?.mortar ?? 0xa5906d);
    if (style?.logs) {
      for (let row = eave + 3; row < eave + 34; row += 4) graphics.fillRect(x + 4, row, w - 11, 1);
    } else {
      for (let row = 0; row < 6; row++) {
        for (let column = 0; column < Math.floor(w / 15); column++) {
          graphics.fillRect(x + 9 + column * 15 + row % 2 * 5, eave + 4 + row * 5, 8, 1);
        }
      }
    }
    if (style?.beams !== undefined && style.beams !== null) {
      graphics.fillStyle(style.beams);
      graphics.fillRect(x + 4, eave + 1, w - 11, 2).fillRect(x + 4, eave + 19, w - 11, 2);
      for (const post of [x + 4, x + w * 0.5 - 1, x + w - 9]) graphics.fillRect(post, eave + 1, 2, 33);
    }
  }
  if (part !== "facade") {
    if (style?.chimney) {
      const chimney = getChimneyAnchor(bounds);
      graphics.fillStyle(shade(style.outline, -10)).fillRect(chimney.x - 4, chimney.y, 9, Math.max(6, eave - chimney.y - 8));
      graphics.fillStyle(shade(style.wall, -24)).fillRect(chimney.x - 3, chimney.y + 1, 7, Math.max(5, eave - chimney.y - 9));
      graphics.fillStyle(shade(style.outline, -24)).fillRect(chimney.x - 5, chimney.y - 1, 11, 3);
    }
    fill(shade(roof, -39), [
      { x: x - 2, y: eave + 1 }, { x: x + 6, y: peak + 28 },
      { x: x + w * 0.5, y: peak }, { x: x + w - 5, y: peak + 28 },
      { x: x + w + 2, y: eave + 1 },
    ]);
    fill(roof, [
      { x, y: eave - 2 }, { x: x + 8, y: peak + 28 },
      { x: x + w * 0.5, y: peak + 2 }, { x: x + w - 8, y: peak + 28 },
      { x: x + w - 1, y: eave - 2 },
    ]);
    for (let row = peak + 6; row < eave - 2; row += 5) {
      const inset = row < peak + 28 ? Math.ceil((1 - (row - peak) / 28) * w / 2 + 8)
        : Math.max(3, Math.ceil((eave - row) * 0.15));
      graphics.fillStyle(shade(roof, -17)).fillRect(x + inset, row, w - inset * 2, 1);
      graphics.fillStyle(shade(roof, 22));
      for (let column = x + inset + ((row / 5) % 2) * 5; column < x + w - inset - 5; column += 10) {
        graphics.fillRect(column, row - 2, 6, 1);
      }
    }
    graphics.fillStyle(shade(roof, 35)).fillRect(x + w * 0.5 - 2, peak + 2, 4, Math.max(0, eave - peak - 6));
    if (style?.snow) {
      fill(0xf1f5f6, [
        { x: x + w * 0.5, y: peak + 1 }, { x: x + w * 0.5 + 16, y: peak + 12 }, { x: x + w * 0.5 + 9, y: peak + 13 },
        { x: x + w * 0.5, y: peak + 7 }, { x: x + w * 0.5 - 9, y: peak + 13 }, { x: x + w * 0.5 - 16, y: peak + 12 },
      ]);
      graphics.fillRect(x, eave - 3, w - 1, 2);
    }
  }
  if (part === "roof") return;
  graphics.fillStyle(0x504a3d).fillRect(doorX - 9, eave + 4, 18, 34);
  graphics.fillStyle(style?.door ?? 0xa07649).fillRect(doorX - 7, eave + 6, 14, 32);
  graphics.fillStyle(0xe5c98c).fillRect(doorX + 3, eave + 22, 2, 2);
  if (!enterable) {
    graphics.fillStyle(0x73624c).fillRect(doorX - 8, eave + 15, 16, 3);
    graphics.fillRect(doorX - 8, eave + 24, 16, 3);
  } else {
    graphics.fillStyle(0xdac99b).fillRect(doorX - 10, y + h - 3, 20, 3);
  }
  for (const pane of getBuildingWindowRects(bounds)) {
    const windowX = pane.x;
    graphics.fillStyle(0x77674f).fillRect(windowX - 2, eave + 5, 12, 10);
    graphics.fillStyle(0xc7be8b).fillRect(windowX, eave + 6, 8, 7);
    graphics.fillStyle(0x877453).fillRect(windowX + 3, eave + 6, 1, 7);
    graphics.fillRect(windowX, eave + 9, 8, 1);
    graphics.fillStyle(0x765741).fillRect(windowX - 2, eave + 15, 12, 3);
    graphics.fillStyle(0x5a784b).fillRect(windowX - 1, eave + 13, 10, 2);
    graphics.fillStyle(style?.flowers ?? 0xc69b81).fillRect(windowX + 1, eave + 12, 2, 2);
    if (style) graphics.fillRect(windowX + 5, eave + 12, 2, 2);
  }
  if (style && enterable) {
    const lantern = getBuildingLanternPoint(bounds);
    graphics.fillStyle(0x3b342b).fillRect(lantern.x - 1, lantern.y - 4, 2, 3);
    graphics.fillStyle(0x5c4a32).fillRect(lantern.x - 3, lantern.y - 1, 6, 7);
    graphics.fillStyle(0xe8c66a).fillRect(lantern.x - 2, lantern.y, 4, 5);
  }
}

export function getCityBuildingBounds(building: CityBuildingData): BuildingArtBounds {
  return {
    x: building.x * TILE_SIZE + 2, y: building.y * TILE_SIZE + 5,
    width: building.width * TILE_SIZE - 4, height: building.height * TILE_SIZE - 5,
    doorX: ((building.door?.x ?? building.x + 1) + 0.5) * TILE_SIZE,
  };
}

/** Separate facade/roof buffers bracket actor depth so a hero at the door stays visible. */
export function renderCityBuildings(
  scene: Phaser.Scene, buildings: readonly CityBuildingData[],
  explored: (x: number, y: number) => boolean, biome: Terrain = Terrain.Grass,
): Phaser.GameObjects.Graphics[] {
  if (buildings.length === 0) return [];
  const graphics = scene.add.graphics().setName("city-building-facades").setDepth(9);
  const roofs = scene.add.graphics().setName("city-building-roofs").setDepth(14);
  for (const building of buildings) {
    if (!explored(building.x, building.y)) continue;
    const bounds = getCityBuildingBounds(building);
    const style = getCityBuildingStyle(biome, building);
    drawBuildingExterior(graphics, bounds, style.roof, !!building.door, "facade", style);
    drawBuildingExterior(roofs, bounds, style.roof, !!building.door, "roof", style);
    if (building.door && building.kind !== "shop") {
      const x = building.x * TILE_SIZE + building.width * TILE_SIZE - 20;
      const y = (building.y + building.height) * TILE_SIZE - 26;
      graphics.fillStyle(0x423e32).fillRect(x - 2, y - 2, 14, 14);
      graphics.fillStyle(0xd8c693).fillRect(x, y, 10, 10);
      graphics.fillStyle(0x647b79).fillRect(x + 2, y + 2, 6, 6);
      if (building.kind === "library") graphics.fillStyle(0xe5dcc4).fillRect(x + 4, y + 1, 1, 8);
    }
  }
  return [graphics, roofs];
}
