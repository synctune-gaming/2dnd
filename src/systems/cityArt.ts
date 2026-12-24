import { Terrain } from "../data/mapTypes";
import type { CityBuildingData, CityTheme } from "../data/mapTypes";
import { artNoise, mixPixelColors, PixelSurface, shadePixelColor as shade } from "./pixelArt";

/** Street paving by biome; each material tiles seamlessly on the 32px grid. */
export type CityPathMaterial =
  | "cobble" | "moss" | "sandstone" | "frost" | "boardwalk" | "basalt"
  | "arenaStone" | "marble" | "setts" | "heartwood" | "gravel" | "flagstone" | "coralTile";

const THEME_PATHS: Readonly<Record<CityTheme, CityPathMaterial>> = {
  arena: "arenaStone", lagoon: "marble", gaslight: "setts", roots: "heartwood",
  mine: "gravel", necropolis: "flagstone", abyss: "coralTile",
};

export function getCityPathMaterial(biome: Terrain, theme?: CityTheme): CityPathMaterial {
  if (theme) return THEME_PATHS[theme];
  switch (biome) {
    case Terrain.Forest: case Terrain.DeepForest: return "moss";
    case Terrain.Sand: case Terrain.Canyon: return "sandstone";
    case Terrain.Tundra: return "frost";
    case Terrain.Swamp: return "boardwalk";
    case Terrain.Volcanic: return "basalt";
    default: return "cobble";
  }
}

const PATH_PALETTE: Readonly<Record<CityPathMaterial, { readonly stone: number; readonly mortar: number; readonly curb: number }>> = {
  cobble: { stone: 0xa59c88, mortar: 0x625b4e, curb: 0xc9bfa4 },
  moss: { stone: 0x8e9583, mortar: 0x4d5a40, curb: 0xaab09a },
  sandstone: { stone: 0xd6b886, mortar: 0x9f7f55, curb: 0xe8d2a5 },
  frost: { stone: 0xa7b3bb, mortar: 0x6c7881, curb: 0xdfe7ea },
  boardwalk: { stone: 0x7d6548, mortar: 0x3b3126, curb: 0x9a8160 },
  basalt: { stone: 0x5a524f, mortar: 0x2e2928, curb: 0x7a706a },
  arenaStone: { stone: 0xc79a63, mortar: 0x8a633c, curb: 0xe6c48b },
  marble: { stone: 0xe9e0d2, mortar: 0xb3a08c, curb: 0xf6efe2 },
  setts: { stone: 0x5c5f66, mortar: 0x34363b, curb: 0x8b8e94 },
  heartwood: { stone: 0x93704a, mortar: 0x4c3825, curb: 0xb08c5e },
  gravel: { stone: 0x7a7068, mortar: 0x4a433f, curb: 0x958a80 },
  flagstone: { stone: 0x8b9196, mortar: 0x4a5250, curb: 0xa9b0b2 },
  coralTile: { stone: 0xbfe0da, mortar: 0x5f9a9b, curb: 0xf0c2b4 },
};

function drawCobbles(art: PixelSurface, stone: number, variant: number): void {
  for (let row = 0; row < 4; row++) {
    const offset = row % 2 === 0 ? 0 : 4;
    for (let column = -1; column < 4; column++) {
      const x = column * 8 + offset;
      const y = row * 8;
      const color = shade(stone, (artNoise(column + 9, row, variant * 31 + 5) % 22) - 11);
      art.rect(x + 1, y + 1, 6, 6, color);
      art.rect(x + 2, y, 4, 1, color);
      art.rect(x + 2, y + 7, 4, 1, shade(color, -24));
      art.rect(x + 1, y + 6, 6, 1, shade(color, -16));
      art.rect(x + 2, y + 1, 3, 1, shade(color, 22));
      art.pixel(x + 1, y + 2, shade(color, 14));
    }
  }
}

function drawSlabs(art: PixelSurface, material: CityPathMaterial, stone: number, variant: number): void {
  for (let row = 0; row < 2; row++) {
    const offset = row === 0 ? 0 : 8;
    for (let column = -1; column < 2; column++) {
      const x = column * 16 + offset;
      const y = row * 16;
      const color = shade(stone, (artNoise(column + 3, row, variant * 13 + 7) % 18) - 9);
      art.rect(x + 1, y + 1, 14, 14, color);
      art.rect(x + 1, y + 1, 14, 1, shade(color, 20));
      art.rect(x + 1, y + 1, 1, 14, shade(color, 10));
      art.rect(x + 1, y + 14, 14, 1, shade(color, -20));
      for (let speck = 0; speck < 7; speck++) {
        const noise = artNoise(x + speck, y, variant + 41);
        art.pixel(x + 2 + noise % 12, y + 2 + (noise >>> 5) % 12, shade(color, noise % 2 ? 12 : -12));
      }
      if (material === "moss") {
        for (let tuft = 0; tuft < 5; tuft++) {
          const noise = artNoise(x, y + tuft, variant + 77);
          const along = 1 + noise % 14;
          art.pixel(noise % 3 === 0 ? x + 1 : x + along, noise % 3 === 0 ? y + along : y + 14, 0x6f8a4f);
          art.pixel(x + 1 + (noise >>> 4) % 13, y + 13, 0x5c7a45);
        }
      } else if (material === "frost") {
        for (let flake = 0; flake < 9; flake++) {
          const noise = artNoise(x + flake, y + 3, variant + 91);
          art.pixel(x + 2 + noise % 12, y + 2 + (noise >>> 6) % 12, 0xeef4f6);
        }
        art.rect(x + 1, y + 1, 6, 1, 0xf2f7f8);
      } else if (material === "sandstone" && artNoise(column, row, variant) % 3 === 0) {
        art.line(x + 4, y + 5, x + 8, y + 8, shade(color, -26));
        art.line(x + 8, y + 8, x + 7, y + 12, shade(color, -26));
      }
    }
  }
}

function drawBoardwalk(art: PixelSurface, plank: number, variant: number): void {
  for (let row = 0; row < 32; row += 8) {
    const color = shade(plank, (artNoise(row, variant, 23) % 16) - 8);
    art.rect(0, row, 32, 7, color);
    art.rect(0, row, 32, 1, shade(color, 18));
    art.rect(0, row + 6, 32, 1, shade(color, -20));
    const seam = (row * 3 + variant * 11) % 28 + 2;
    art.rect(seam, row, 1, 7, shade(color, -34));
    art.pixel(seam + 2, row + 2, 0x2f2a24);
    art.pixel(seam - 2, row + 4, 0x2f2a24);
    art.line(4 + (row + variant * 5) % 18, row + 3, 10 + (row + variant * 5) % 18, row + 3, shade(color, -10));
  }
}

function drawBasalt(art: PixelSurface, stone: number, variant: number): void {
  for (let row = 0; row < 4; row++) {
    for (let column = -1; column < 3; column++) {
      const x = column * 12 + (row % 2) * 6;
      const y = row * 8;
      const color = shade(stone, (artNoise(column + 2, row, variant * 7) % 14) - 7);
      art.polygon([{ x: x + 1, y: y + 2 }, { x: x + 4, y }, { x: x + 10, y }, { x: x + 11, y: y + 4 },
        { x: x + 9, y: y + 7 }, { x: x + 2, y: y + 7 }], color);
      art.line(x + 4, y + 1, x + 9, y + 1, shade(color, 18));
    }
  }
  const glow = variant === 1 ? 0xe58a3c : 0xc8642f;
  art.line(3 + variant * 4, 9, 9 + variant * 4, 16, glow);
  art.line(9 + variant * 4, 16, 7 + variant * 4, 24, shade(glow, -30));
}

/** Paved street with a raised curb on every edge that meets open ground. */
export function drawCityPath(art: PixelSurface, material: CityPathMaterial, variant: number, edges: number): void {
  const palette = PATH_PALETTE[material];
  art.rect(0, 0, 32, 32, palette.mortar);
  if (material === "cobble" || material === "setts" || material === "gravel") drawCobbles(art, palette.stone, variant);
  else if (material === "boardwalk" || material === "heartwood") drawBoardwalk(art, palette.stone, variant);
  else if (material === "basalt") drawBasalt(art, palette.stone, variant);
  else drawSlabs(art, material, palette.stone, variant);
  const curb = palette.curb;
  const shadow = shade(palette.mortar, -12);
  if (edges & 1) { art.rect(0, 0, 32, 2, curb); art.rect(0, 2, 32, 1, shadow); }
  if (edges & 4) { art.rect(0, 30, 32, 2, shade(curb, -18)); art.rect(0, 29, 32, 1, shade(curb, 16)); }
  if (edges & 8) { art.rect(0, 0, 2, 32, curb); art.rect(2, 0, 1, 32, shadow); }
  if (edges & 2) { art.rect(30, 0, 2, 32, shade(curb, -18)); art.rect(29, 0, 1, 32, shadow); }
}

function drawCourtyardBricks(art: PixelSurface, brick: number, mortar: number, variant: number): void {
  art.rect(0, 0, 32, 32, mortar);
  for (let row = 0; row < 8; row++) {
    const offset = row % 2 === 0 ? 0 : 4;
    for (let column = -1; column < 4; column++) {
      const x = column * 8 + offset;
      const color = shade(brick, (artNoise(column + 5, row, variant * 19 + 3) % 20) - 10);
      art.rect(x, row * 4, 7, 3, color);
      art.rect(x, row * 4, 7, 1, shade(color, 14));
    }
  }
}

function drawPlankDeck(art: PixelSurface, plank: number, variant: number): void {
  for (let column = 0; column < 32; column += 8) {
    const color = shade(plank, (artNoise(column, variant, 61) % 14) - 7);
    art.rect(column, 0, 8, 32, color);
    art.rect(column, 0, 1, 32, shade(color, -30));
    art.rect(column + 1, 0, 1, 32, shade(color, 16));
    const seam = (column * 5 + variant * 9) % 26 + 3;
    art.rect(column + 1, seam, 7, 1, shade(color, -24));
    art.pixel(column + 4, seam + 2, 0x4c3c2c);
    art.pixel(column + 4, seam - 3, 0x4c3c2c);
  }
}

/** Walk-through yards outside buildings read as courtyards or porches, not loose floorboards. */
export function drawStreetDeck(art: PixelSurface, biome: Terrain, variant: number, edges: number): void {
  let trim: number;
  if (biome === Terrain.Sand || biome === Terrain.Canyon) {
    drawCourtyardBricks(art, 0xc98a5a, 0x9c6a45, variant);
    trim = 0x8a5f40;
  } else if (biome === Terrain.Grass || biome === Terrain.Forest || biome === Terrain.DeepForest) {
    drawCourtyardBricks(art, biome === Terrain.Grass ? 0xa9644a : 0x93684d, 0x6e5444, variant);
    trim = 0x5d473a;
  } else {
    const plank = biome === Terrain.Tundra ? 0x9a8f80 : 0x6d5a45;
    drawPlankDeck(art, plank, variant);
    trim = shade(plank, -42);
  }
  if (edges & 1) art.rect(0, 0, 32, 2, trim);
  if (edges & 4) { art.rect(0, 29, 32, 3, trim); art.rect(0, 28, 32, 1, shade(trim, 40)); }
  if (edges & 8) art.rect(0, 0, 2, 32, trim);
  if (edges & 2) art.rect(30, 0, 2, 32, trim);
  if (biome === Terrain.Tundra) {
    for (let flake = 0; flake < 10; flake++) {
      const noise = artNoise(flake, variant, 131);
      art.pixel(noise % 32, (noise >>> 5) % 32, 0xe7eef0);
    }
  }
}

/** Small natural detail layered on open ground; deterministic and fully opaque. */
export function decorateGround(art: PixelSurface, ground: Terrain, variant: number, base: number): void {
  const seed = variant * 97 + ground * 13;
  if (ground === Terrain.Grass || ground === Terrain.Forest || ground === Terrain.DeepForest) {
    for (let tuft = 0; tuft < 5; tuft++) {
      const noise = artNoise(tuft, seed, 211);
      const x = 2 + noise % 27;
      const y = 4 + (noise >>> 6) % 25;
      art.pixel(x, y, shade(base, -26));
      art.pixel(x + 1, y - 1, shade(base, -18));
      art.pixel(x + 2, y, shade(base, -26));
      art.pixel(x + 1, y - 2, shade(base, 22));
    }
    if (variant === 2) {
      const noise = artNoise(seed, 5, 17);
      const x = 5 + noise % 20;
      const y = 6 + (noise >>> 7) % 18;
      art.pixel(x, y, 0xf1e6b2);
      art.pixel(x + 4, y + 3, 0xd9b6d8);
    }
  } else if (ground === Terrain.Sand || ground === Terrain.Canyon) {
    for (let ripple = 0; ripple < 2; ripple++) {
      const y = 8 + ripple * 13 + variant * 2;
      const start = (artNoise(ripple, seed, 3) % 10) + 2;
      for (let x = start; x < start + 12; x++) art.pixel(x, y + Math.round(Math.sin(x * 0.5) * 1.2), shade(base, 16));
    }
    const pebble = artNoise(seed, 9, 29);
    art.rect(4 + pebble % 22, 4 + (pebble >>> 5) % 22, 2, 1, shade(base, -38));
  } else if (ground === Terrain.Tundra) {
    for (let sparkle = 0; sparkle < 4; sparkle++) {
      const noise = artNoise(sparkle, seed, 59);
      art.pixel(1 + noise % 30, 1 + (noise >>> 5) % 30, 0xffffff);
    }
    const drift = artNoise(seed, 2, 71);
    art.ellipse(6 + drift % 18, 8 + (drift >>> 6) % 16, 5, 1, shade(base, 14));
  }
}

/** Roof silhouettes are the strongest shared cue between cities of one climate. */
export type CityRoofShape = "gable" | "steep" | "flat" | "dome" | "turf" | "thatch" | "burrow";

export interface CityBuildingStyle {
  readonly roofShape: CityRoofShape;
  readonly outline: number;
  readonly wall: number;
  readonly wallLight: number;
  readonly mortar: number;
  readonly roof: number;
  readonly door: number;
  readonly beams: number | null;
  readonly logs: boolean;
  readonly snow: boolean;
  readonly chimney: boolean;
  readonly flowers: number;
}

interface BiomeArchitecture {
  readonly roofShape: CityRoofShape;
  readonly wall: number;
  readonly mortar: number;
  readonly roofs: readonly number[];
  readonly beams: number | null;
  readonly logs: boolean;
  readonly snow: boolean;
  readonly flowers: readonly number[];
}

/** The building tradition of a town: its theme, or the climate around it. */
export type ArchitectureId = "temperate" | "woodland" | "desert" | "frost" | "marsh" | "ash" | CityTheme;

const ARCHITECTURE: Readonly<Record<ArchitectureId, BiomeArchitecture>> = {
  temperate: { roofShape: "gable", wall: 0xe0d2ae, mortar: 0xb9a57f, roofs: [0xa4553f, 0x5b6f88, 0x9a6d50, 0x6f7f4b], beams: 0x6b4a33, logs: false, snow: false, flowers: [0xd65f6a, 0xe9c25b, 0xb27ac9] },
  woodland: { roofShape: "turf", wall: 0x9c7450, mortar: 0x6f4f35, roofs: [0x5f7a43, 0x7f5a3a, 0x4f6a52], beams: null, logs: true, snow: false, flowers: [0xe9c25b, 0xd7d0e8] },
  desert: { roofShape: "flat", wall: 0xdcbc8c, mortar: 0xb4935f, roofs: [0xc0663f, 0xb4513a, 0x4f8a8c], beams: null, logs: false, snow: false, flowers: [0xe2723f, 0xf0d56a] },
  frost: { roofShape: "steep", wall: 0xb4bcc1, mortar: 0x7e898f, roofs: [0x4d5a6c, 0x6b4f4a, 0x56667a], beams: 0x5c4c3e, logs: false, snow: true, flowers: [0x8fb4d6] },
  marsh: { roofShape: "thatch", wall: 0x857761, mortar: 0x5d523f, roofs: [0x9e8b55, 0x7d7046], beams: 0x463a2c, logs: false, snow: false, flowers: [0xc6d06a, 0x9ec7a3] },
  ash: { roofShape: "gable", wall: 0x6a605b, mortar: 0x433c39, roofs: [0x8c3f2f, 0x5f3a35, 0x3f3f47], beams: null, logs: false, snow: false, flowers: [0xe0743b] },
  arena: { roofShape: "flat", wall: 0xe0bd8a, mortar: 0xa97c4e, roofs: [0xa8432f, 0xb8612f, 0x8f3a3a], beams: null, logs: false, snow: false, flowers: [0xe2b33f, 0xc9483f] },
  lagoon: { roofShape: "gable", wall: 0xe8c3a6, mortar: 0xc08a6e, roofs: [0xb85f42, 0xc27350, 0xa84f45], beams: null, logs: false, snow: false, flowers: [0xe0568a, 0xf2d06a, 0xb27ac9] },
  gaslight: { roofShape: "steep", wall: 0x8a5a4c, mortar: 0x5a3a33, roofs: [0x3c424d, 0x47414a, 0x37474f], beams: null, logs: false, snow: false, flowers: [0x9f4a57, 0xd9cfa8] },
  roots: { roofShape: "burrow", wall: 0x8c6a47, mortar: 0x5b4229, roofs: [0x5e7f3f, 0x4f6f45, 0x7b7d3c], beams: null, logs: true, snow: false, flowers: [0xe88a7a, 0xf4e58a] },
  mine: { roofShape: "gable", wall: 0x776a60, mortar: 0x4b413b, roofs: [0x6a5140, 0x59606a, 0x7a4d38], beams: 0x4a3526, logs: false, snow: false, flowers: [0x74d3de] },
  necropolis: { roofShape: "steep", wall: 0x9aa0a5, mortar: 0x646b70, roofs: [0x4a4862, 0x3f5257, 0x57495c], beams: null, logs: false, snow: false, flowers: [0xe9e7f2, 0x9f7fc0] },
  abyss: { roofShape: "dome", wall: 0xcfe6e2, mortar: 0x84b2b1, roofs: [0x3f8f9c, 0x4f7fb0, 0xd08f86], beams: null, logs: false, snow: false, flowers: [0xf3a899, 0x9ff0e0] },
};

export function getArchitectureId(biome: Terrain, theme?: CityTheme): ArchitectureId {
  if (theme) return theme;
  switch (biome) {
    case Terrain.Forest: case Terrain.DeepForest: return "woodland";
    case Terrain.Sand: case Terrain.Canyon: return "desert";
    case Terrain.Tundra: return "frost";
    case Terrain.Swamp: return "marsh";
    case Terrain.Volcanic: return "ash";
    default: return "temperate";
  }
}

function hashId(id: string): number {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++) hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  return hash >>> 0;
}

/** Biome culture as repeated rules (wall, roof, trim); per-building variety comes from its stable ID. */
export function getCityBuildingStyle(biome: Terrain, building: Pick<CityBuildingData, "id" | "kind">, theme?: CityTheme): CityBuildingStyle {
  const architecture = ARCHITECTURE[getArchitectureId(biome, theme)];
  const hash = hashId(building.id);
  const roof = building.kind === "library" ? 0x4f7f7a : architecture.roofs[hash % architecture.roofs.length]!;
  const wall = shade(architecture.wall, (hash >>> 8) % 12 - 6);
  return {
    roofShape: architecture.roofShape,
    outline: shade(architecture.mortar, -42),
    wall,
    wallLight: mixPixelColors(wall, 0xffffff, 0.22),
    mortar: architecture.mortar,
    roof,
    door: building.kind === "shop" ? 0x8a5a36 : shade(0xa07649, (hash >>> 4) % 20 - 10),
    beams: architecture.beams,
    logs: architecture.logs,
    snow: architecture.snow,
    chimney: building.kind !== "shop" || hash % 2 === 0,
    flowers: architecture.flowers[(hash >>> 12) % architecture.flowers.length]!,
  };
}

/** Extra facade height for every storey above the first. */
export const STOREY_HEIGHT = 24;

/** Chimney top in the same pixel space as the building facade, so smoke can rise from it. */
export function getChimneyAnchor(
  bounds: { readonly x: number; readonly y: number; readonly width: number; readonly rise?: number },
): { x: number; y: number } {
  return { x: Math.round(bounds.x + bounds.width * 0.74), y: Math.max(0, bounds.y - (bounds.rise ?? 0) - 6) + 10 };
}

/** Market pavilion spanning a block of tiles: striped canopy, scalloped valance and wares. */
export function createPavilionArt(widthTiles: number, heightTiles: number, seed: number): PixelSurface {
  const width = widthTiles * 32;
  const height = heightTiles * 32;
  const art = new PixelSurface(width, height);
  const palettes = [[0xc9483f, 0xf0e2c0], [0x3f7aa8, 0xf0e2c0], [0x5f9150, 0xf2e6c4], [0x8a5aa8, 0xf0dfb4]] as const;
  const [stripe, cloth] = palettes[seed % palettes.length]!;
  art.ellipse(width / 2, height - 4, width / 2 - 2, 4, 0x2f3a2a, 140);
  const canopyBottom = Math.round(height * 0.55);
  for (const post of [6, width - 9]) {
    art.rect(post, canopyBottom - 2, 3, height - canopyBottom - 4, 0x5b4330);
    art.rect(post, canopyBottom - 2, 1, height - canopyBottom - 4, 0x8b6a48);
  }
  art.rect(8, height - 18, width - 16, 10, 0x6e5238);
  art.rect(8, height - 18, width - 16, 2, 0x9c7a52);
  for (let item = 0; item < Math.floor((width - 20) / 7); item++) {
    const colors = [0xd6a04a, 0x9fc06a, 0xc4583e, 0xe7d39a];
    art.volume(13 + item * 7, height - 21, 3, 2, colors[(item + seed) % colors.length]!);
  }
  art.polygon([{ x: 1, y: canopyBottom }, { x: width / 2, y: 4 }, { x: width - 1, y: canopyBottom }], shade(stripe, -34));
  art.polygon([{ x: 3, y: canopyBottom - 2 }, { x: width / 2, y: 6 }, { x: width - 3, y: canopyBottom - 2 }], cloth);
  const stripes = Math.max(4, widthTiles * 3);
  for (let index = 0; index < stripes; index += 2) {
    const left = 3 + (width - 6) * index / stripes;
    const right = 3 + (width - 6) * (index + 1) / stripes;
    art.polygon([{ x: width / 2, y: 6 }, { x: left, y: canopyBottom - 2 }, { x: right, y: canopyBottom - 2 }], stripe);
  }
  for (let x = 2; x < width - 2; x += 6) {
    art.ellipse(x + 3, canopyBottom, 3, 3, (x / 6) % 2 === 0 ? stripe : cloth);
  }
  art.line(width / 2, 0, width / 2, 6, 0x5b4330);
  art.rect(width / 2, 0, 6, 3, stripe);
  return art;
}

/** A shrine rises above its single blocked tile; the extra height is presentation only. */
export function createShrineArt(): PixelSurface {
  const art = new PixelSurface(32, 48);
  art.ellipse(16, 45, 14, 3, 0x2f3a2a, 150);
  art.rect(3, 38, 26, 7, 0x7c7a70);
  art.rect(3, 38, 26, 2, 0xb8b4a0);
  art.rect(6, 20, 20, 19, 0xd8ceb0);
  art.rect(6, 20, 3, 19, 0xece4c8);
  art.rect(23, 20, 3, 19, 0xa69c82);
  art.rect(13, 27, 6, 12, 0x3e3a34);
  art.ellipse(16, 27, 3, 3, 0x3e3a34);
  art.pixel(16, 32, 0xf4d77d);
  art.polygon([{ x: 1, y: 22 }, { x: 16, y: 6 }, { x: 31, y: 22 }], 0x2f4d63);
  art.polygon([{ x: 4, y: 20 }, { x: 16, y: 8 }, { x: 28, y: 20 }], 0x4d7890);
  art.line(9, 17, 16, 10, 0x7ea8bf);
  art.volume(16, 5, 3, 3, 0xe2c67d, 0x6b5a2c);
  art.rect(15, 0, 2, 3, 0xe2c67d);
  return art;
}

/** Windmill tower; the sails are a separate texture so they can turn. */
export function createWindmillTowerArt(): PixelSurface {
  const art = new PixelSurface(32, 56);
  art.ellipse(16, 53, 13, 3, 0x2f3a2a, 150);
  art.polygon([{ x: 8, y: 52 }, { x: 11, y: 16 }, { x: 21, y: 16 }, { x: 24, y: 52 }], 0xd9ccaa);
  art.polygon([{ x: 8, y: 52 }, { x: 11, y: 16 }, { x: 13, y: 16 }, { x: 11, y: 52 }], 0xece2c4);
  art.polygon([{ x: 21, y: 16 }, { x: 24, y: 52 }, { x: 21, y: 52 }, { x: 19, y: 16 }], 0xa89a7c);
  art.rect(13, 41, 6, 11, 0x5b4330);
  art.rect(14, 26, 4, 5, 0x5b7580);
  art.polygon([{ x: 7, y: 18 }, { x: 16, y: 6 }, { x: 25, y: 18 }], 0x8c4c36);
  art.line(16, 7, 16, 17, 0xb46a4c);
  return art;
}

export function createWindmillSailsArt(): PixelSurface {
  const art = new PixelSurface(44, 44);
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    const ex = 22 + dx * 20;
    const ey = 22 + dy * 20;
    const perpX = -dy;
    const perpY = dx;
    for (let step = 6; step <= 20; step++) {
      const ax = 22 + dx * step;
      const ay = 22 + dy * step;
      art.line(ax, ay, ax + perpX * 6, ay + perpY * 6, step % 4 === 0 ? 0xbdb092 : 0xeee4c8);
    }
    art.line(22, 22, ex, ey, 0x5b4330, 2);
  }
  art.volume(22, 22, 2, 2, 0x6b4f37);
  return art;
}

/** Roadside signpost at a junction; drawn beside the road so the hero never hides it. */
export function createSignpostArt(): PixelSurface {
  const art = new PixelSurface(16, 22);
  art.ellipse(8, 20, 5, 1, 0x2f3a2a, 140);
  art.rect(7, 6, 2, 15, 0x5b4330);
  art.rect(7, 6, 1, 15, 0x8b6a48);
  art.polygon([{ x: 1, y: 3 }, { x: 12, y: 3 }, { x: 15, y: 5 }, { x: 12, y: 7 }, { x: 1, y: 7 }], 0xc49a62);
  art.polygon([{ x: 14, y: 9 }, { x: 4, y: 9 }, { x: 1, y: 11 }, { x: 4, y: 13 }, { x: 14, y: 13 }], 0xb08552);
  art.line(3, 5, 10, 5, 0x6e5238);
  art.line(5, 11, 12, 11, 0x6e5238);
  return art;
}
