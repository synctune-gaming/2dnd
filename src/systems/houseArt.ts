/** Wall and roof surfaces for buildings that stand in the 3D world. */
import type { CityBuildingStyle } from "./cityArt";
import { artNoise, mixPixelColors as mix, PixelSurface, shadePixelColor as shade } from "./pixelArt";

/** Texels per world unit, matching one map tile. */
export const HOUSE_TEXELS = 32;
export const HOUSE_STOREY = 42;

export interface HouseOpening { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

export interface HouseFacade {
  /** Pixel width and storeys of one wall. */
  readonly width: number;
  readonly floors: number;
  /** Door centre in pixels, or null for a wall without one. */
  readonly doorX: number | null;
  readonly enterable: boolean;
  readonly clock: boolean;
}

/** Panes shared by the wall painter and the lamp overlay, so light always fits its window. */
export function getHouseWindows({ width, floors, doorX }: HouseFacade): readonly HouseOpening[] {
  const panes: HouseOpening[] = [];
  const columns = Math.max(1, Math.floor((width - 10) / 27));
  for (let floor = 0; floor < floors; floor++) {
    const y = (floors - 1 - floor) * HOUSE_STOREY + 11;
    for (let column = 0; column < columns; column++) {
      const x = Math.round((column + 0.5) * width / columns) - 5;
      if (floor === 0 && doorX !== null && Math.abs(x + 5 - doorX) < 18) continue;
      panes.push({ x, y, width: 10, height: 14 });
    }
  }
  return panes;
}

export function createFacadeArt(facade: HouseFacade, style: CityBuildingStyle): PixelSurface {
  const { width, floors, doorX, enterable } = facade;
  const height = floors * HOUSE_STOREY;
  const art = new PixelSurface(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const noise = artNoise(x, y, 811) % 28;
      const lift = Math.round((1 - y / height) * 14 - 5);
      const seam = style.logs ? y % 6 === 5 : style.beams === null && (y % 7 === 6 || (x + (Math.floor(y / 7) % 2) * 7) % 14 === 0);
      const crown = style.logs ? (y % 6 < 2 ? 14 : 0) : 0;
      art.pixel(x, y, seam ? mix(style.wall, style.mortar, 0.7) : shade(style.wall, lift + crown + (noise < 3 ? -10 : noise === 5 ? 10 : 0)));
    }
  }
  if (style.beams !== null) {
    const beam = (x: number, y: number, w: number, h: number): void => {
      art.rect(x, y, w, h, style.beams!);
      art.rect(x, y, w, 1, shade(style.beams!, 26));
    };
    for (let floor = 0; floor < floors; floor++) {
      const top = floor * HOUSE_STOREY;
      beam(0, top, width, 3);
      for (let post = 0; post <= Math.floor(width / 27); post++) beam(Math.min(width - 3, post * 27), top, 3, HOUSE_STOREY);
      art.line(4, top + HOUSE_STOREY - 3, 15, top + 4, style.beams, 2);
      art.line(width - 6, top + HOUSE_STOREY - 3, width - 17, top + 4, style.beams, 2);
    }
  } else {
    for (let y = 0; y < height; y += 8) {
      art.rect(0, y, y % 16 ? 5 : 8, 7, style.wallLight);
      art.rect(width - (y % 16 ? 5 : 8), y, 8, 7, shade(style.wallLight, -16));
    }
    for (let floor = 1; floor < floors; floor++) {
      art.rect(0, floor * HOUSE_STOREY - 2, width, 3, style.wallLight);
      art.rect(0, floor * HOUSE_STOREY + 1, width, 1, style.outline);
    }
  }
  for (let x = 0; x < width; x += 9) {
    art.rect(x, height - 6, 8, 6, shade(style.mortar, artNoise(x, 3, 5) % 24 - 22));
    art.rect(x, height - 6, 8, 1, shade(style.mortar, 22));
  }
  for (const pane of getHouseWindows(facade)) {
    const shutter = mix(style.roof, 0x2a3a44, 0.25);
    art.rect(pane.x - 6, pane.y, 4, pane.height, shutter);
    art.rect(pane.x + pane.width + 2, pane.y, 4, pane.height, shutter);
    for (let slat = 2; slat < pane.height; slat += 3) {
      art.rect(pane.x - 6, pane.y + slat, 4, 1, shade(shutter, -24));
      art.rect(pane.x + pane.width + 2, pane.y + slat, 4, 1, shade(shutter, -24));
    }
    art.rect(pane.x - 2, pane.y - 2, pane.width + 4, pane.height + 4, shade(style.outline, 10));
    art.rect(pane.x, pane.y, pane.width, pane.height, 0x34505f);
    art.polygon([{ x: pane.x, y: pane.y }, { x: pane.x + 6, y: pane.y }, { x: pane.x, y: pane.y + 9 }], 0x86aebb);
    art.rect(pane.x + 4, pane.y, 1, pane.height, style.wallLight);
    art.rect(pane.x, pane.y + 6, pane.width, 1, style.wallLight);
    art.rect(pane.x - 3, pane.y + pane.height + 1, pane.width + 6, 3, 0x7a5638);
    for (let bloom = 0; bloom < 5; bloom++) {
      art.rect(pane.x - 2 + bloom * 3, pane.y + pane.height - 1 - bloom % 2, 2, 2, bloom % 2 ? style.flowers : 0x5f8f4a);
    }
  }
  if (doorX !== null) {
    art.rect(doorX - 10, height - 31, 20, 31, shade(style.outline, -6));
    art.ellipse(doorX, height - 31, 10, 5, shade(style.outline, -6));
    art.rect(doorX - 8, height - 29, 16, 29, style.door);
    art.ellipse(doorX, height - 29, 7, 4, style.door);
    for (let plank = -8; plank < 8; plank += 4) art.rect(doorX + plank, height - 29, 1, 29, shade(style.door, -26));
    art.rect(doorX - 8, height - 24, 16, 2, 0x3b3530);
    art.rect(doorX - 8, height - 9, 16, 2, 0x3b3530);
    art.rect(doorX + 4, height - 15, 2, 3, 0xf0cf83);
    if (!enterable) {
      art.line(doorX - 8, height - 26, doorX + 6, height - 6, 0x6b573f, 3);
      art.line(doorX + 6, height - 26, doorX - 8, height - 6, 0x6b573f, 3);
    }
  }
  if (facade.clock) {
    art.ellipse(width / 2, 13, 11, 11, style.outline);
    art.ellipse(width / 2, 13, 9, 9, 0xf4e6b8);
    art.rect(width / 2, 6, 1, 8, 0x2b2b30);
    art.rect(width / 2, 13, 6, 1, 0x2b2b30);
  }
  return art;
}

/** One repeat of roof covering; rows run along the eave. */
export function createRoofArt(style: Pick<CityBuildingStyle, "roof" | "roofShape" | "snow" | "flowers">): PixelSurface {
  const size = 64;
  const art = new PixelSurface(size, size);
  const { roof, roofShape } = style;
  if (roofShape === "turf" || roofShape === "burrow" || roofShape === "thatch") {
    const thatch = roofShape === "thatch";
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const strand = artNoise(x, thatch ? y >> 3 : y >> 1, 907) % 40;
        art.pixel(x, y, shade(roof, strand - 22 + (thatch && y % 16 < 2 ? -20 : 0)));
        if (!thatch && artNoise(x >> 1, y >> 1, 911) % 97 === 0) art.pixel(x, y, style.flowers);
      }
    }
    return art;
  }
  for (let row = 0; row < 8; row++) {
    for (let column = 0; column < 8; column++) {
      const left = column * 8 + (row % 2) * 4;
      const tone = artNoise(column, row, 919) % 26 - 12;
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const curve = x === 0 ? -26 : x < 3 ? 14 : x > 6 ? -14 : 4;
          const lip = y === 7 ? -34 : y === 6 ? 16 : y === 0 ? -14 : 0;
          const snowy = style.snow && artNoise(left + x >> 2, row * 8 + y >> 1, 923) % 9 < 6 && y < 6;
          art.pixel((left + x) % size, row * 8 + y, snowy ? shade(0xe9f2f6, -(y % 3) * 5) : shade(roof, tone + curve + lip));
        }
      }
    }
  }
  return art;
}
