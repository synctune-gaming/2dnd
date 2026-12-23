import type * as Phaser from "phaser";
import { shadePixelColor as shade } from "../systems/pixelArt";
import { Terrain, type CityBuildingData, type CityTheme } from "../data/mapTypes";
import { STOREY_HEIGHT, getChimneyAnchor, getCityBuildingStyle, type CityBuildingStyle } from "../systems/cityArt";
import { TILE_SIZE } from "../config";
import type { SceneryPainter } from "./pixelScenery";

export interface BuildingArtBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly doorX: number;
  /** Extra facade height above the footprint for upper storeys. */
  readonly rise?: number;
}

export interface BuildingWindowRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Window panes shared by the painter and the night-glow overlay, so lit panes match the art. */
export function getBuildingWindowRects(bounds: BuildingArtBounds): readonly BuildingWindowRect[] {
  const ground = bounds.y + bounds.height - 38;
  const pane = (x: number, y: number): BuildingWindowRect => ({ x: Math.round(x), y, width: 8, height: 7 });
  const panes = [bounds.x + 15, bounds.x + bounds.width - 23].map((x) => pane(x, ground + 6));
  const columns = Math.max(2, Math.floor(bounds.width / 28));
  for (let storey = 1; storey <= Math.round((bounds.rise ?? 0) / STOREY_HEIGHT); storey++) {
    for (let column = 0; column < columns; column++) {
      panes.push(pane(bounds.x + 15 + column * (bounds.width - 38) / (columns - 1), ground + 6 - storey * STOREY_HEIGHT));
    }
  }
  return panes;
}

export function getBuildingLanternPoint(bounds: BuildingArtBounds): { x: number; y: number } {
  return { x: bounds.doorX + 12, y: bounds.y + bounds.height - 30 };
}

type Fill = (color: number, points: readonly { x: number; y: number }[]) => void;

/** Flat, domed and earthen roofs; pitched ones share the gable painter below. */
function drawSpecialRoof(
  graphics: SceneryPainter, fill: Fill, bounds: BuildingArtBounds, roof: number, style: CityBuildingStyle, eave: number, peak: number,
): boolean {
  const { x, width: w } = bounds;
  switch (style.roofShape) {
    case "flat": case "dome": {
      const top = peak + 8;
      graphics.fillStyle(shade(style.wall, -38)).fillRect(x, top, w - 2, eave - top + 2);
      graphics.fillStyle(shade(style.wall, 10)).fillRect(x + 2, top + 2, w - 6, eave - top - 5);
      graphics.fillStyle(shade(style.wall, -14)).fillRect(x + 6, top + 6, w - 14, Math.max(2, eave - top - 12));
      graphics.fillStyle(style.wallLight);
      for (let crenel = x + 1; crenel < x + w - 8; crenel += 12) graphics.fillRect(crenel, eave - 6, 7, 6);
      graphics.fillStyle(roof).fillRect(x + 2, eave - 1, w - 6, 3);
      if (style.roofShape === "dome") {
        const radius = Math.min(w * 0.36, 34);
        const base = eave - 8;
        for (let row = 0; row < radius; row += 2) {
          const half = Math.sqrt(radius * radius - row * row);
          graphics.fillStyle(shade(roof, -34)).fillRect(x + w / 2 - half, base - row, half * 2, 2);
          graphics.fillStyle(shade(roof, Math.round(row / radius * 26))).fillRect(x + w / 2 - half + 2, base - row, Math.max(2, half * 1.5), 2);
        }
        graphics.fillStyle(0xe8d08a).fillRect(x + w / 2 - 1, base - radius - 7, 3, 8);
      } else {
        fill(roof, [{ x: x + w * 0.55, y: top + 4 }, { x: x + w - 8, y: top + 4 }, { x: x + w - 4, y: eave - 9 }, { x: x + w * 0.5, y: eave - 9 }]);
        graphics.fillStyle(shade(roof, 60));
        for (let band = 0; band < 3; band++) graphics.fillRect(x + w * 0.58 + band * 12, top + 4, 5, Math.max(2, eave - top - 13));
      }
      return true;
    }
    case "burrow": {
      const height = eave - peak + 8;
      for (let row = 0; row < height; row += 2) {
        const half = (w / 2 + 3) * Math.sqrt(Math.max(0, 1 - (row / height) ** 2));
        graphics.fillStyle(shade(roof, -44)).fillRect(x + w / 2 - half, eave + 4 - row, half * 2, 2);
        graphics.fillStyle(shade(roof, Math.round(row / height * 30) - 10)).fillRect(x + w / 2 - half + 3, eave + 4 - row, Math.max(2, half * 2 - 9), 2);
      }
      graphics.fillStyle(shade(roof, 46));
      for (let tuft = 0; tuft < 7; tuft++) graphics.fillRect(x + 12 + tuft * (w - 26) / 6, eave - 6 - (tuft * 7) % 17, 4, 2);
      graphics.fillStyle(style.flowers);
      for (let bloom = 0; bloom < 3; bloom++) graphics.fillRect(x + w * (0.25 + bloom * 0.24), eave - 13 - bloom % 2 * 9, 4, 3);
      return true;
    }
    default: return false;
  }
}

/** A shared pitched roof, shaded facade and lit windows, not an opaque rectangular lid. */
export function drawBuildingExterior(
  graphics: SceneryPainter, bounds: BuildingArtBounds, roof: number, enterable = true,
  part: "all" | "facade" | "roof" = "all", style?: CityBuildingStyle,
): void {
  const { x, y, width: w, height: h, doorX } = bounds;
  const rise = bounds.rise ?? 0;
  const fill: Fill = (color, points) => {
    graphics.fillStyle(color).beginPath().moveTo(points[0]!.x, points[0]!.y);
    for (const point of points.slice(1)) graphics.lineTo(point.x, point.y);
    graphics.closePath().fillPath();
  };
  const ground = y + h - 38;
  const eave = ground - rise;
  const peak = Math.max(0, y - rise - (style?.roofShape === "steep" ? 18 : 6));
  if (part !== "roof") {
    graphics.fillStyle(style?.outline ?? 0x726957).fillRect(x + 3, eave, w - 6, 38 + rise);
    graphics.fillStyle(style?.wall ?? 0xd0bf98).fillRect(x + 4, eave, w - 11, 34 + rise);
    graphics.fillStyle(style?.wallLight ?? 0xe5d3a5).fillRect(x + 5, eave + 2, 3, 31 + rise);
    graphics.fillStyle(style?.mortar ?? 0xa5906d);
    if (style?.logs) {
      for (let row = eave + 3; row < ground + 34; row += 4) graphics.fillRect(x + 4, row, w - 11, 1);
    } else {
      for (let row = 0; row < 6 + rise / 5; row++) {
        for (let column = 0; column < Math.floor(w / 15); column++) {
          const left = x + 9 + column * 15 + row % 2 * 5;
          graphics.fillRect(left, eave + 4 + row * 5, Math.min(8, x + w - 8 - left), 1);
        }
      }
    }
    if (style?.beams !== undefined && style.beams !== null) {
      graphics.fillStyle(style.beams);
      for (let course = eave; course <= ground; course += STOREY_HEIGHT) graphics.fillRect(x + 4, course + 1, w - 11, 2);
      graphics.fillRect(x + 4, ground + 19, w - 11, 2);
      for (const post of [x + 4, x + w * 0.5 - 1, x + w - 9]) graphics.fillRect(post, eave + 1, 2, 33 + rise);
    }
    if (style && rise > 0) {
      for (let course = eave + STOREY_HEIGHT; course <= ground; course += STOREY_HEIGHT) {
        graphics.fillStyle(style.wallLight).fillRect(x + 2, course - 2, w - 7, 2);
        graphics.fillStyle(style.outline).fillRect(x + 2, course, w - 7, 1);
      }
    }
  }
  if (part !== "facade") {
    if (style?.chimney) {
      const chimney = getChimneyAnchor(bounds);
      graphics.fillStyle(shade(style.outline, -10)).fillRect(chimney.x - 4, chimney.y, 9, Math.max(6, eave - chimney.y - 8));
      graphics.fillStyle(shade(style.wall, -24)).fillRect(chimney.x - 3, chimney.y + 1, 7, Math.max(5, eave - chimney.y - 9));
      graphics.fillStyle(shade(style.outline, -24)).fillRect(chimney.x - 5, chimney.y - 1, 11, 3);
    }
    if (!style || !drawSpecialRoof(graphics, fill, bounds, roof, style, eave, peak)) {
      drawPitchedRoof(graphics, fill, { x, width: w, eave, peak }, roof, style);
    }
  }
  if (part === "roof") return;
  graphics.fillStyle(0x504a3d).fillRect(doorX - 9, ground + 4, 18, 34);
  graphics.fillStyle(style?.door ?? 0xa07649).fillRect(doorX - 7, ground + 6, 14, 32);
  graphics.fillStyle(0xe5c98c).fillRect(doorX + 3, ground + 22, 2, 2);
  if (!enterable) {
    graphics.fillStyle(0x73624c).fillRect(doorX - 8, ground + 15, 16, 3);
    graphics.fillRect(doorX - 8, ground + 24, 16, 3);
  } else {
    graphics.fillStyle(0xdac99b).fillRect(doorX - 10, y + h - 3, 20, 3);
  }
  for (const pane of getBuildingWindowRects(bounds)) {
    const windowX = pane.x;
    const top = pane.y - 6;
    graphics.fillStyle(0x77674f).fillRect(windowX - 2, top + 5, 12, 10);
    graphics.fillStyle(0xc7be8b).fillRect(windowX, top + 6, 8, 7);
    graphics.fillStyle(0x877453).fillRect(windowX + 3, top + 6, 1, 7);
    graphics.fillRect(windowX, top + 9, 8, 1);
    graphics.fillStyle(0x765741).fillRect(windowX - 2, top + 15, 12, 3);
    graphics.fillStyle(0x5a784b).fillRect(windowX - 1, top + 13, 10, 2);
    graphics.fillStyle(style?.flowers ?? 0xc69b81).fillRect(windowX + 1, top + 12, 2, 2);
    if (style) graphics.fillRect(windowX + 5, top + 12, 2, 2);
  }
  if (style && enterable) {
    const lantern = getBuildingLanternPoint(bounds);
    graphics.fillStyle(0x3b342b).fillRect(lantern.x - 1, lantern.y - 4, 2, 3);
    graphics.fillStyle(0x5c4a32).fillRect(lantern.x - 3, lantern.y - 1, 6, 7);
    graphics.fillStyle(0xe8c66a).fillRect(lantern.x - 2, lantern.y, 4, 5);
  }
}

function drawPitchedRoof(
  graphics: SceneryPainter, fill: Fill,
  { x, width: w, eave, peak }: { readonly x: number; readonly width: number; readonly eave: number; readonly peak: number },
  roof: number, style?: CityBuildingStyle,
): void {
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
  if (style?.roofShape === "turf") {
    for (let tuft = 0; tuft < 9; tuft++) {
      graphics.fillStyle(tuft % 2 ? 0x7f9b4d : 0x5b7a3d).fillRect(x + 10 + tuft * (w - 24) / 8, eave - 7 - (tuft * 5) % 13, 6, 3);
    }
  } else if (style?.roofShape === "thatch") {
    graphics.fillStyle(shade(roof, -30));
    for (let straw = x + 1; straw < x + w - 3; straw += 4) graphics.fillRect(straw, eave - 5, 2, 7 + straw % 3);
    graphics.fillStyle(shade(roof, 30)).fillRect(x + w * 0.5 - 9, peak + 3, 18, 4);
  }
}

export function getCityBuildingBounds(building: CityBuildingData): BuildingArtBounds {
  const rise = ((building.floors ?? 1) - 1) * STOREY_HEIGHT;
  return {
    x: building.x * TILE_SIZE + 2, y: building.y * TILE_SIZE + 5,
    width: building.width * TILE_SIZE - 4, height: building.height * TILE_SIZE - 5,
    doorX: ((building.door?.x ?? building.x + 1) + 0.5) * TILE_SIZE,
    ...(rise > 0 ? { rise } : {}),
  };
}

/** Soft shadow falling south-east; every solid thing in a district is lit from the same sky. */
function drawCastShadow(graphics: SceneryPainter, building: CityBuildingData): void {
  const right = (building.x + building.width) * TILE_SIZE - 5;
  const bottom = (building.y + building.height) * TILE_SIZE;
  const reach = 10 + ((building.floors ?? 1) - 1) * 6;
  graphics.fillStyle(0x10161c, 0.24);
  for (let step = 0; step < reach; step += 2) {
    graphics.fillRect(right + step, building.y * TILE_SIZE + 14 + step, 2, building.height * TILE_SIZE - 14);
  }
  graphics.fillRect(building.x * TILE_SIZE + 8, bottom - 1, building.width * TILE_SIZE - 14, 5);
}

function drawBuildingPlaque(graphics: SceneryPainter, building: CityBuildingData): void {
  if (!building.door || building.kind === "shop") return;
  const x = building.x * TILE_SIZE + building.width * TILE_SIZE - 20;
  const y = (building.y + building.height) * TILE_SIZE - 26;
  graphics.fillStyle(0x423e32).fillRect(x - 2, y - 2, 14, 14);
  graphics.fillStyle(0xd8c693).fillRect(x, y, 10, 10);
  graphics.fillStyle(0x647b79).fillRect(x + 2, y + 2, 6, 6);
  if (building.kind === "library") graphics.fillStyle(0xe5dcc4).fillRect(x + 4, y + 1, 1, 8);
}

/** Separate facade/roof buffers bracket actor depth so a hero at the door stays visible. */
export function renderCityBuildings(
  scene: Phaser.Scene, buildings: readonly CityBuildingData[],
  explored: (x: number, y: number) => boolean, biome: Terrain = Terrain.Grass, theme?: CityTheme,
): Phaser.GameObjects.Graphics[] {
  if (buildings.length === 0) return [];
  const graphics = scene.add.graphics().setName("city-building-facades").setDepth(9);
  const roofs = scene.add.graphics().setName("city-building-roofs").setDepth(14);
  for (const building of buildings) {
    if (!explored(building.x, building.y)) continue;
    drawCastShadow(graphics, building);
    if ((building.floors ?? 1) > 1) continue;
    const bounds = getCityBuildingBounds(building);
    const style = getCityBuildingStyle(biome, building, theme);
    drawBuildingExterior(graphics, bounds, style.roof, !!building.door, "facade", style);
    drawBuildingExterior(roofs, bounds, style.roof, !!building.door, "roof", style);
    drawBuildingPlaque(graphics, building);
  }
  return [graphics, roofs];
}

export interface TallBuildingLayer {
  readonly building: CityBuildingData;
  readonly graphics: Phaser.GameObjects.Graphics;
}

/** Multi-storey buildings own their art, so the part above the footprint can hide and then reveal the hero. */
export function renderTallBuildings(
  scene: Phaser.Scene, buildings: readonly CityBuildingData[],
  explored: (x: number, y: number) => boolean, biome: Terrain, theme?: CityTheme,
): TallBuildingLayer[] {
  return buildings.filter((building) => (building.floors ?? 1) > 1 && explored(building.x, building.y)).map((building) => {
    const graphics = scene.add.graphics().setName(`city-tall-${building.id}`);
    const style = getCityBuildingStyle(biome, building, theme);
    drawBuildingExterior(graphics, getCityBuildingBounds(building), style.roof, !!building.door, "all", style);
    if ((building.floors ?? 1) >= 4) drawTowerClock(graphics, building, style);
    drawBuildingPlaque(graphics, building);
    return { building, graphics };
  });
}

/** The tallest buildings carry a face, so a tower reads as a landmark from across the district. */
function drawTowerClock(graphics: SceneryPainter, building: CityBuildingData, style: CityBuildingStyle): void {
  const { x, y, width, rise = 0, height } = getCityBuildingBounds(building);
  const centerX = x + width / 2 - 2;
  const centerY = y + height - 38 - rise + 13;
  for (const [radius, color] of [[11, style.outline], [9, 0xf4e6b8]] as const) {
    graphics.fillStyle(color);
    for (let row = -radius; row <= radius; row++) {
      const half = Math.round(Math.sqrt(radius * radius - row * row));
      graphics.fillRect(centerX - half, centerY + row, half * 2 + 1, 1);
    }
  }
  graphics.fillStyle(0x2b2b30).fillRect(centerX, centerY - 7, 1, 8).fillRect(centerX, centerY, 6, 1);
}
