import { Terrain, type InteriorPropKind } from "../data/mapTypes";
import { buildSign } from "./citySigns";
import { ModelBuilder, type SolidModel } from "./modelBuilder";
import { artNoise, shadePixelColor as shade } from "./pixelArt";
import type { TerrainArtSpec } from "./terrainArt";
import { createWorldCityModel } from "./worldCityModels";

interface Recipe {
  /** Size in tiles of the ground the object covers. */
  readonly width: number;
  readonly height: number;
  readonly variant: number;
  readonly state: string;
}
type Paint = (model: ModelBuilder, recipe: Recipe) => unknown;

const OAK = 0x9a6d42;
const DARK_OAK = 0x6b4a30;
const PALE = 0xc59a62;
const IRON = 0x59616b;
const STEEL = 0xb9c6cc;
const BRASS = 0xd9ad55;
const STONE = 0xb1ae98;
const LINEN = 0xefe4c8;
const WATER = 0x3f8fb5;
const GOODS = [0xd6a04a, 0x9fc06a, 0xc4583e, 0xe7d39a, 0x7fa9c9] as const;
const BOOKS = [0x9a4b3f, 0x4d7f6b, 0xc0a24e, 0x5b6f9c, 0x8a5b8f, 0xb98254, 0x3f6f7f] as const;
const AWNINGS = [[0xc9483f, 0xf0e2c0], [0x3f7aa8, 0xf0e2c0], [0x5f9150, 0xf2e6c4], [0x8a5aa8, 0xf0dfb4]] as const;

const pick = <T>(items: readonly T[], seed: number): T => items[Math.abs(seed) % items.length]!;

function cabinet(m: ModelBuilder, width: number, height: number, depth: number): void {
  m.box(0, 0, -depth + 0.04, width, height, 0.08, DARK_OAK);
  for (const side of [-1, 1]) m.box(side * (width / 2 - 0.05), 0, -depth / 2, 0.1, height, depth, OAK);
  m.box(0, 0, -depth / 2, width, 0.12, depth, DARK_OAK).box(0, height - 0.04, -depth / 2, width + 0.08, 0.1, depth + 0.06, PALE);
}

function shelves(m: ModelBuilder, width: number, height: number, fill: (y: number, row: number) => void): void {
  cabinet(m, width, height, 0.5);
  for (let row = 0; row < 3; row++) {
    const y = 0.12 + row * (height - 0.16) / 3;
    if (row > 0) m.box(0, y - 0.05, -0.25, width - 0.16, 0.05, 0.44, PALE);
    fill(y, row);
  }
}

function sword(m: ModelBuilder, x: number, y: number, z: number, height: number, lean: number): void {
  m.box(x, y, z, 0.07, height, 0.03, STEEL, "metal", { lean }, 0.5);
  m.box(x - Math.sin(lean) * height * 0.2, y + height * 0.2, z + 0.01, 0.2, 0.04, 0.06, BRASS, "metal", { lean });
}

function barrel(m: ModelBuilder, x: number, z: number, size: number): void {
  const outline = [[0, 0], [0.3, 0], [0.36, 0.16], [0.39, 0.36], [0.36, 0.58], [0.3, 0.74], [0, 0.74]] as const;
  m.turn(x, 0, z, outline.map(([radius, y]) => [radius * size, y * size] as const), [OAK, OAK, shade(OAK, 10), shade(OAK, 10), OAK, PALE], "wood", 12);
  for (const y of [0.1, 0.55]) m.turn(x, y * size, z, [[0.355 * size, 0], [0.385 * size, 0.045 * size], [0.375 * size, 0.09 * size]], IRON, "metal", 12);
}

function sack(m: ModelBuilder, x: number, z: number, size: number, color: number): void {
  m.turn(x, 0, z, [[0, 0], [0.27, 0], [0.33, 0.14], [0.29, 0.32], [0.1, 0.46], [0.15, 0.56], [0, 0.54]].map(([radius, y]) => [radius! * size, y! * size] as const), color, "cloth", 10, {}, true);
  m.turn(x, 0.44 * size, z, [[0.11 * size, 0], [0.13 * size, 0.03 * size], [0.11 * size, 0.06 * size]], 0x63513b, "plain", 8);
}

function table(m: ModelBuilder, width: number): void {
  for (const x of [-1, 1]) for (const z of [-0.14, -0.72]) m.box(x * (width / 2 - 0.14), 0, z, 0.11, 0.5, 0.11, DARK_OAK);
  m.box(0, 0.38, -0.43, width - 0.3, 0.1, 0.56, DARK_OAK).box(0, 0.5, -0.43, width - 0.06, 0.08, 0.82, PALE);
}

function crate(m: ModelBuilder, x: number, y: number, z: number, size: number): void {
  m.box(x, y, z, size, size, size, 0xb18b58);
  const half = size / 2;
  for (const side of [-1, 1]) {
    for (const rim of [0, size - 0.09]) m.box(x, y + rim, z + side * half, size + 0.05, 0.09, 0.04, DARK_OAK).box(x + side * half, y + rim, z, 0.04, 0.09, size + 0.05, DARK_OAK);
    m.box(x + side * (half - 0.04), y, z + half + 0.005, 0.08, size, 0.03, DARK_OAK);
  }
  m.box(x - half + 0.06, y + 0.05, z + half, 0.07, size * 1.28, 0.03, PALE, "wood", { lean: -Math.PI / 4 });
}

function chest(m: ModelBuilder, open: boolean): void {
  const [width, depth, z] = [0.78, 0.5, -0.45];
  m.box(0, 0, z, width, 0.34, depth, 0x9e6538);
  for (const x of [-0.3, 0, 0.3]) m.box(x, 0, z, 0.08, 0.35, depth + 0.03, BRASS, "metal");
  m.box(0, 0.3, z, width + 0.04, 0.05, depth + 0.04, BRASS, "metal");
  const lid = [[0.27, 0], [0.25, 0.12], [0.15, 0.21], [0, 0.24]] as const;
  const [y, back, tip] = open ? [0.36, z - depth / 2, -1.25] : [0.35, z, 0];
  if (open) {
    m.box(0, 0.33, z, width - 0.1, 0.03, depth - 0.1, 0x2a1f18, "plain");
    for (let coin = 0; coin < 7; coin++) m.ball(-0.26 + coin * 0.085, 0.36, z + (coin % 3 - 1) * 0.1, 0.06, 0xf4cf5e, "metal", 0.6, 6);
    m.box(0, y, back, width, 0.16, depth, 0xbd8749, "wood", { tip }, 0.8);
  } else {
    m.box(0, y, back, width, lid[1][1], depth, 0xbd8749).box(0, y + lid[1][1], back, width, 0.09, depth, 0xbd8749, "wood", {}, 0.72);
    m.box(0, 0.28, z + depth / 2 + 0.02, 0.14, 0.17, 0.05, 0xf3d386, "metal");
  }
}

function archway(m: ModelBuilder, stone: number, width: number): void {
  const side = width / 2 - 0.1;
  for (const x of [-side, side]) {
    m.box(x, 0, -0.55, 0.3, 0.14, 0.44, shade(stone, -18), "stone").box(x, 0.14, -0.55, 0.22, 1.36, 0.34, stone, "stone");
    m.box(x, 1.36, -0.55, 0.3, 0.14, 0.42, shade(stone, 14), "stone");
  }
  m.box(0, 1.5, -0.55, width + 0.24, 0.26, 0.4, shade(stone, 10), "stone").box(0, 1.46, -0.33, 0.22, 0.32, 0.08, 0xddc780, "metal");
  m.box(0, 0, -0.5, width - 0.2, 0.05, 0.5, shade(stone, -8), "stone");
}

function awning(m: ModelBuilder, width: number, depth: number, y: number, seed: number): void {
  const [stripe, cloth] = pick(AWNINGS, seed);
  const bands = Math.round(width * 6);
  for (let band = 0; band < bands; band++) {
    const x = -width / 2 + (band + 0.5) * width / bands;
    const color = band % 2 ? cloth : stripe;
    m.box(x, y, -depth / 2, width / bands, 0.05, depth, color, "cloth", { tip: 0.28 });
    m.box(x, y - 0.24, 0.02, width / bands, 0.15, 0.03, shade(color, -12), "cloth");
  }
}

function fence(m: ModelBuilder, edges: number, iron: boolean): void {
  const links = ([[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]] as const).filter((_link, side) => (edges & 1 << side) === 0);
  const joined = links.length ? links : [[-0.5, 0], [0.5, 0]] as const;
  const middle = -0.5;
  if (iron) {
    m.box(0, 0, middle, 0.22, 0.16, 0.22, 0x7f858a, "stone").post(0, 0.16, middle, 0.045, 0.72, 0x3a4048, "metal").cone(0, 0.88, middle, 0.07, 0.14, 0x3a4048, "metal", 6);
  } else m.box(0, 0, middle, 0.14, 0.62, 0.14, 0x7b6445).box(0, 0.62, middle, 0.18, 0.06, 0.18, 0xc4aa74);
  for (const [dx, dz] of joined) {
    const across = dx !== 0;
    const [x, z] = [dx / 2, middle + dz / 2];
    const rail = (y: number, height: number, thick: number, color: number, stone = false): void => {
      m.box(x, y, z, across ? 0.5 : thick, height, across ? thick : 0.5, color, stone ? "stone" : iron ? "metal" : "wood");
    };
    if (iron) {
      rail(0, 0.12, 0.2, 0x7f858a, true);
      rail(0.24, 0.05, 0.05, 0x3a4048);
      rail(0.66, 0.05, 0.05, 0x3a4048);
      for (const step of [0.35, 0.7]) m.post(dx * step, 0.1, middle + dz * step, 0.022, 0.68, 0x3a4048, "metal", {}, 0.022, 5).cone(dx * step, 0.78, middle + dz * step, 0.05, 0.11, 0x59616b, "metal", 5);
    } else {
      rail(0.2, 0.09, 0.07, 0xa18a60);
      rail(0.42, 0.09, 0.07, 0xb59c6e);
    }
  }
}

const INTERIOR: Readonly<Record<Exclude<InteriorPropKind, "rug">, Paint>> = {
  bookshelf: (m, { width }) => shelves(m, width - 0.1, 1.72, (y, row) => {
    let x = -width / 2 + 0.17;
    for (let book = 0; x < width / 2 - 0.2; book++) {
      const seed = artNoise(book, row, 1613);
      const thick = 0.07 + seed % 4 * 0.02;
      const tall = 0.32 + (seed >>> 3) % 5 * 0.025;
      if (seed % 11 !== 0) m.box(x + thick / 2, y, -0.2, thick - 0.008, tall, 0.28, pick(BOOKS, seed >>> 5), "cloth").box(x + thick / 2, y + tall * 0.68, -0.055, thick - 0.006, 0.03, 0.01, 0xe8d08a, "plain");
      x += thick;
    }
  }),
  pantry: (m, { width, state }) => shelves(m, width - 0.1, 1.55, (y, row) => {
    for (let jar = 0; jar < (state === "searched" ? 2 : 5); jar++) {
      const x = -width / 2 + 0.3 + jar * (width - 0.6) / 4;
      const color = pick(GOODS, jar + row * 2);
      if ((jar + row) % 3 === 0) m.ball(x, y + 0.13, -0.2, 0.13, color, "leaf", 0.9);
      else m.post(x, y, -0.2, 0.11, 0.25, color, "plain").post(x, y + 0.25, -0.2, 0.09, 0.05, DARK_OAK);
    }
  }),
  rack: (m, { width }) => {
    const w = width - 0.16;
    m.box(0, 0, -0.24, w, 0.14, 0.44, DARK_OAK);
    for (const side of [-1, 1]) m.box(side * (w / 2 - 0.05), 0, -0.34, 0.12, 1.5, 0.14, OAK);
    for (const y of [0.55, 1.2]) m.box(0, y, -0.34, w, 0.09, 0.09, PALE);
    [-0.62, -0.3, 0.04].forEach((x, index) => sword(m, x * w / 1.84, 0.16, -0.2, 1.05 + index % 2 * 0.12, -0.05));
    m.turn(w * 0.31, 0.92, -0.24, [[0, 0], [0.27, 0], [0.25, 0.05], [0.08, 0.08], [0.07, 0.13], [0, 0.14]], [IRON, IRON, 0x8d3f3a, BRASS, BRASS], "metal", 12, { tip: Math.PI / 2 });
    m.box(w * 0.31, 0.14, -0.2, 0.06, 0.5, 0.05, DARK_OAK).box(w * 0.31, 0.5, -0.2, 0.26, 0.16, 0.06, STEEL, "metal", {}, 0.7);
  },
  counter: (m, { width }) => {
    m.box(0, 0, -0.44, width - 0.12, 0.62, 0.68, OAK).box(0, 0, -0.44, width - 0.04, 0.08, 0.76, DARK_OAK);
    for (let panel = 0; panel < width * 2; panel++) m.box(-width / 2 + 0.31 + panel * 0.46, 0.14, -0.1, 0.36, 0.4, 0.03, 0xb07f4e);
    m.box(0, 0.62, -0.44, width, 0.08, 0.86, PALE);
    m.box(-0.35, 0.7, -0.42, 0.42, 0.04, 0.3, LINEN, "plain", { spin: 0.2 }).box(-0.35, 0.74, -0.42, 0.02, 0.01, 0.3, DARK_OAK, "plain", { spin: 0.2 });
    for (let coin = 0; coin < 5; coin++) m.post(0.36 + coin % 3 * 0.12, 0.7, -0.4 + (coin >> 1) * 0.1, 0.055, 0.03 + coin % 3 * 0.03, 0xf2c94f, "metal");
    m.post(0.72 * width / 2, 0.7, -0.6, 0.09, 0.05, BRASS, "metal").ball(0.72 * width / 2, 0.77, -0.6, 0.07, BRASS, "metal", 0.8);
  },
  table: (m, { width }) => {
    table(m, width);
    m.post(-0.36, 0.58, -0.4, 0.17, 0.025, LINEN, "plain", {}, 0.19, 12).ball(-0.36, 0.64, -0.4, 0.11, 0xc08a4a, "leaf", 0.6);
    m.post(0.28, 0.58, -0.5, 0.07, 0.17, 0x668d83, "metal").post(0.02, 0.58, -0.26, 0.05, 0.04, BRASS, "metal").post(0.02, 0.62, -0.26, 0.028, 0.13, LINEN, "plain").flame(0.02, 0.79, -0.26, 0.4);
    m.box(0.62 * width / 2, 0.58, -0.36, 0.3, 0.02, 0.24, 0xe5d4a5, "plain", { spin: -0.3 });
  },
  book: (m, { width }) => {
    table(m, width);
    for (const side of [-1, 1]) m.box(side * 0.19, 0.61, -0.42, 0.36, 0.05, 0.44, 0xf0dfb6, "cloth", { lean: side * 0.1, tip: 0.16 });
    m.box(0, 0.575, -0.42, 0.82, 0.03, 0.5, 0x8a4038, "cloth", { tip: 0.16 });
    m.post(0.68 * width / 2, 0.58, -0.4, 0.05, 0.1, 0x33404c, "metal").box(0.68 * width / 2, 0.66, -0.4, 0.03, 0.26, 0.02, LINEN, "plain", { lean: -0.4 });
  },
  bed: (m, { width, height }) => {
    const [w, length] = [width - 0.3, height - 0.2];
    const middle = -length / 2 - 0.05;
    for (const x of [-1, 1]) for (const z of [-0.1, -length]) m.box(x * (w / 2 - 0.05), 0, z, 0.12, z < -1 ? 0.95 : 0.5, 0.12, DARK_OAK);
    m.box(0, 0.12, middle, w, 0.16, length, OAK).box(0, 0.2, -length, w - 0.1, 0.62, 0.08, PALE).box(0, 0.14, -0.1, w - 0.1, 0.28, 0.07, PALE);
    m.box(0, 0.28, middle, w - 0.12, 0.16, length - 0.16, LINEN, "cloth");
    m.box(0, 0.31, middle + length * 0.14, w - 0.04, 0.17, length * 0.66, 0x8f5f8b, "cloth").box(0, 0.32, middle - length * 0.17, w - 0.03, 0.18, 0.2, 0xe0c9dd, "cloth");
    for (const side of [-1, 1]) m.box(side * w * 0.23, 0.42, -length + 0.3, w * 0.4, 0.13, 0.32, 0xfdf6e2, "cloth", { tip: 0.18 }, 0.82);
  },
  hearth: (m, { width }) => {
    const w = width - 0.1;
    const brick = 0x9a8d7c;
    m.box(0, 0, -0.4, w + 0.06, 0.1, 0.96, 0xb5a78c, "stone");
    for (const side of [-1, 1]) m.box(side * (w / 2 - 0.2), 0.1, -0.5, 0.4, 0.86, 0.7, brick, "stone");
    m.box(0, 0.1, -0.8, w, 0.86, 0.12, 0x2b2622, "stone").box(0, 0.96, -0.5, w + 0.1, 0.1, 0.84, 0xc9b999, "stone");
    m.box(0, 1.06, -0.58, w * 0.72, 0.84, 0.56, brick, "stone", {}, 0.84).box(0, 0.8, -0.2, w - 0.6, 0.16, 0.1, shade(brick, 12), "stone");
    for (const [x, spin] of [[-0.12, 0.35], [0.14, -0.4]] as const) m.box(x, 0.12, -0.48, 0.7, 0.13, 0.13, 0x5d4029, "wood", { spin });
    m.flame(-0.12, 0.42, -0.4, 1.25).flame(0.14, 0.38, -0.36, 1);
    m.post(-w * 0.3, 1.06, -0.32, 0.07, 0.17, 0x668d83, "metal").box(w * 0.3, 1.06, -0.32, 0.2, 0.16, 0.05, BRASS, "metal", { tip: -0.15 });
  },
  plant: (m) => {
    m.turn(0, 0, -0.45, [[0, 0], [0.17, 0], [0.25, 0.26], [0.28, 0.26], [0.28, 0.33], [0, 0.32]], [0xb3683f, 0xb3683f, 0xc9794c, 0xc9794c, 0x4a3524], "plain", 10);
    for (let leaf = 0; leaf < 11; leaf++) {
      const spin = leaf * 2.4;
      const reach = 0.16 + leaf % 3 * 0.05;
      m.box(Math.sin(spin) * 0.06, 0.3, -0.45 + Math.cos(spin) * 0.06, 0.17, 0.42 + leaf % 4 * 0.07, 0.03, pick([0x5f9247, 0x79ab55, 0x4c7f43], leaf), "leaf", { spin, tip: 0.35 + reach * 2 }, 0.25);
    }
  },
  sack: (m, { state }) => sack(m, 0, -0.45, state === "searched" ? 0.8 : 1.05, state === "searched" ? 0x8d8066 : 0xc2a678),
  barrel: (m) => barrel(m, 0, -0.46, 1),
  chair: (m) => {
    for (const x of [-0.22, 0.22]) m.box(x, 0, -0.24, 0.08, 0.36, 0.08, DARK_OAK).box(x, 0, -0.66, 0.08, 0.96, 0.08, DARK_OAK);
    m.box(0, 0.36, -0.44, 0.58, 0.07, 0.54, PALE).box(0, 0.42, -0.43, 0.46, 0.05, 0.42, 0x9c4f47, "cloth");
    for (const y of [0.56, 0.78]) m.box(0, y, -0.67, 0.44, 0.12, 0.05, OAK);
  },
  candle: (m) => {
    m.turn(0, 0, -0.45, [[0, 0], [0.24, 0], [0.24, 0.05], [0.07, 0.1], [0.04, 0.5], [0.07, 0.56], [0.04, 0.62], [0.05, 0.94], [0.17, 1], [0.17, 1.04], [0, 1.04]], BRASS, "metal", 10);
    m.post(0, 1.04, -0.45, 0.055, 0.24, 0xf4ead0, "plain").flame(0, 1.38, -0.45, 0.75);
  },
  window: (m, { width }) => {
    m.box(0, 0.42, -0.03, width - 0.02, 1.24, 0.06, DARK_OAK).box(0, 0.5, 0, width - 0.18, 1.08, 0.03, 0xbfe3ea, "plain");
    m.box(0, 0.5, 0.02, 0.06, 1.08, 0.04, PALE).box(0, 1, 0.02, width - 0.18, 0.06, 0.04, PALE).box(0, 0.34, 0.06, width + 0.12, 0.08, 0.2, PALE);
    for (const side of [-1, 1]) m.box(side * width * 0.46, 0.4, 0.05, 0.2, 1.3, 0.06, 0xa2524a, "cloth", {}, 0.8);
  },
  painting: (m, { width, variant }) => {
    m.box(0, 0.74, -0.02, width - 0.5, 0.86, 0.06, 0xbd9244, "metal").box(0, 0.82, 0.02, width - 0.68, 0.7, 0.03, 0x86b4c4, "plain");
    const hills = variant % 2 ? [0xb9764c, 0x8c4f3f] : [0x6f9a6d, 0x44705a];
    m.box(-0.2, 0.82, 0.045, (width - 0.68) * 0.7, 0.36, 0.012, hills[0]!, "leaf", {}, 0.2).box(0.22, 0.82, 0.06, (width - 0.68) * 0.6, 0.46, 0.012, hills[1]!, "leaf", {}, 0.1);
    m.box(-0.38, 1.3, 0.045, 0.13, 0.13, 0.012, 0xf5dc98, "plain");
  },
};

function fountain(m: ModelBuilder, size: number): void {
  const z = -size / 2;
  const radius = size * 0.44;
  m.turn(0, 0, z, [[0, 0], [radius + 0.05, 0], [radius + 0.05, 0.08], [radius - 0.02, 0.1], [radius - 0.02, 0.32], [radius + 0.04, 0.36], [radius + 0.04, 0.44], [radius - 0.12, 0.44], [radius - 0.12, 0.3]], [STONE, STONE, STONE, shade(STONE, -12), shade(STONE, 14), shade(STONE, 14), shade(STONE, 22), shade(STONE, -30)], "stone", 16);
  m.turn(0, 0.34, z, [[radius - 0.1, 0], [0, 0.01]], WATER, "cloth", 16);
  const rise = size * 0.52;
  m.turn(0, 0.2, z, [[size * 0.13, 0], [size * 0.08, 0.14], [size * 0.07, rise], [size * 0.24, rise + 0.14], [size * 0.25, rise + 0.2], [size * 0.2, rise + 0.2]], shade(STONE, 8), "stone", 12);
  m.turn(0, 0.2 + rise + 0.16, z, [[size * 0.21, 0], [0, 0.02]], 0x74c3dc, "cloth", 12);
  m.turn(0, 0.3 + rise, z, [[0.07, 0], [0.045, size * 0.18], [0.11, size * 0.26], [0, size * 0.3]], 0xc9f0f7, "plain", 8, {}, true);
  for (let drop = 0; drop < 8; drop++) {
    const spin = drop / 8 * Math.PI * 2;
    m.box(Math.sin(spin) * size * 0.25, 0.34, z + Math.cos(spin) * size * 0.25, 0.05, rise + 0.04, 0.03, 0xb5e6f0, "plain", { spin }, 0.5);
  }
}

const TERRAINS: Partial<Record<Terrain, Paint>> = {
  [Terrain.Well]: (m) => {
    m.turn(0, 0, -0.5, [[0, 0], [0.42, 0], [0.4, 0.36], [0.45, 0.36], [0.45, 0.46], [0.29, 0.46], [0.29, 0.26]], [STONE, STONE, shade(STONE, 14), shade(STONE, 14), shade(STONE, 22), shade(STONE, -46)], "stone", 12);
    m.turn(0, 0.28, -0.5, [[0.3, 0], [0, 0.01]], WATER, "cloth", 12);
    for (const x of [-0.38, 0.38]) m.box(x, 0.3, -0.5, 0.09, 0.86, 0.09, DARK_OAK);
    m.post(0.4, 0.94, -0.5, 0.045, 0.8, OAK, "wood", { lean: Math.PI / 2 }).box(0, 0.6, -0.5, 0.025, 0.36, 0.025, 0xe0c98e, "plain").post(0, 0.46, -0.5, 0.09, 0.16, OAK, "wood", {}, 0.12);
    m.roof(0, 1.12, -0.5, 1.08, 0.36, 0.86, 0xab6540, 0x7b4a33);
  },
  [Terrain.Fountain]: (m, { width }) => fountain(m, width),
  [Terrain.Crate]: (m, { variant }) => {
    crate(m, variant % 3 === 2 ? -0.12 : 0, 0, -0.46, 0.66);
    if (variant % 3 === 1) crate(m, 0.08, 0.68, -0.5, 0.4);
  },
  [Terrain.Barrel]: (m) => barrel(m, 0, -0.48, 1.08),
  [Terrain.Chest]: (m, { state }) => chest(m, state === "open"),
  [Terrain.MinorTreasure]: (m) => {
    sack(m, 0, -0.42, 0.7, 0xa9854e);
    for (const [x, z] of [[0.24, -0.2], [0.31, -0.32], [-0.24, -0.22]] as const) m.post(x, 0, z, 0.065, 0.03, 0xf4cf5e, "metal");
  },
  [Terrain.Temple]: (m, { width }) => shrine(m, width),
  [Terrain.Casino]: (m, { width, height, variant }) => pavilion(m, width, height, variant),
  [Terrain.Mill]: (m) => windmill(m),
  [Terrain.House]: (m) => {
    m.box(0, 0, -0.5, 0.8, 0.62, 0.62, 0xd2c5a1, "plain").roof(0, 0.62, -0.5, 0.96, 0.42, 0.84, 0xb07449, 0xd2c5a1);
    m.box(0, 0, -0.18, 0.22, 0.4, 0.03, DARK_OAK);
  },
  [Terrain.Statue]: (m) => {
    m.box(0, 0, -0.5, 0.82, 0.16, 0.7, 0x8c8f82, "stone").box(0, 0.16, -0.5, 0.64, 0.2, 0.54, 0xc1bd9e, "stone");
    m.turn(0, 0.36, -0.5, [[0, 0], [0.22, 0], [0.17, 0.3], [0.13, 0.5], [0.21, 0.64], [0.08, 0.74], [0.06, 0.8]], shade(STONE, 8), "stone", 10);
    m.ball(0, 1.24, -0.5, 0.13, shade(STONE, 16), "stone", 1.15);
    for (const side of [-1, 1]) m.box(side * 0.2, 0.62, -0.42, 0.1, 0.4, 0.1, STONE, "stone", { tip: 0.5 });
    m.box(0, 0.4, -0.24, 0.06, 0.66, 0.04, shade(STONE, -16), "stone").box(0, 0.88, -0.24, 0.24, 0.05, 0.05, shade(STONE, -16), "stone");
  },
  [Terrain.Fence]: (m, { state, variant }) => fence(m, variant, state === "iron"),
  [Terrain.Geyser]: (m) => {
    m.turn(0, 0, -0.5, [[0.46, 0], [0.34, 0.14], [0.2, 0.3], [0.13, 0.3], [0.1, 0.16]], [0x8f9183, 0x8f9183, 0xb6b7a5, 0x4f8fa2], "stone", 11);
    m.turn(0, 0.2, -0.5, [[0.1, 0], [0.06, 0.4], [0.16, 0.7], [0, 0.82]], 0xe6f4f5, "plain", 8, {}, true);
  },
  [Terrain.Mushroom]: (m, { variant }) => {
    const cap = pick([0xb4525a, 0xa0678f, 0xc58a4a], variant);
    for (const [x, z, size, lean] of [[-0.2, -0.62, 1, 0.06], [0.24, -0.34, 0.72, -0.1], [0.02, -0.2, 0.42, 0]] as const) {
      m.post(x, 0, z, 0.08 * size, 0.42 * size, 0xe9dcb8, "plain", { lean }, 0.06 * size);
      m.turn(x - lean * 0.4, 0.38 * size, z, [[0, 0.02], [0.32, 0], [0.29, 0.13], [0.16, 0.25], [0, 0.29]].map(([radius, y]) => [radius! * size, y! * size] as const), [0xd9c7a0, cap, cap, cap], "plain", 11);
      for (let dot = 0; dot < 4; dot++) m.ball(x + Math.sin(dot * 1.7) * 0.2 * size, (0.38 + 0.18) * size, z + Math.cos(dot * 1.7) * 0.2 * size, 0.045 * size, 0xf6e9c9, "plain", 0.7, 6);
    }
  },
  [Terrain.MineCart]: (m) => {
    m.box(0, 0.2, -0.5, 0.56, 0.44, 0.44, 0x7a5a42, "wood", {}, 1.4).box(0, 0.62, -0.5, 0.84, 0.06, 0.68, STEEL, "metal").box(0, 0.655, -0.5, 0.72, 0.03, 0.56, 0x2b2422, "plain");
    for (let ore = 0; ore < 6; ore++) m.ball(-0.24 + ore % 3 * 0.24, 0.69, -0.62 + (ore >> 1) % 2 * 0.24, 0.12, pick([0x8d8a86, 0xc79a4a, 0x6f8fa3], ore), "stone", 0.8, 6);
    for (const x of [-0.24, 0.24]) for (const z of [-0.2, -0.74]) m.post(x, 0.14, z, 0.14, 0.06, 0x35363a, "metal", { tip: Math.PI / 2 }, 0.14, 10);
  },
  [Terrain.Gondola]: (m) => {
    const hull = 0x2a2b33;
    m.box(0, 0.02, -0.5, 0.86, 0.24, 0.42, hull, "wood", {}, 1.22).box(0, 0.24, -0.5, 0.94, 0.03, 0.4, 0x7a5136).box(-0.1, 0.27, -0.5, 0.3, 0.14, 0.34, 0xa8433d, "cloth");
    for (const side of [-1, 1]) m.box(side * 0.56, 0.18, -0.5, 0.12, 0.4, 0.1, hull, "wood", { lean: side * -0.5 }, 0.5);
    for (const z of [-0.26, -0.74]) m.box(0, 0.26, z, 1, 0.04, 0.05, BRASS, "metal");
    m.post(0.3, 0.1, -0.3, 0.022, 1.15, 0xc49a62, "wood", { lean: -0.2 });
  },
  [Terrain.MarketStall]: (m, { variant }) => {
    for (const x of [-0.45, 0.45]) m.post(x, 0, -0.12, 0.035, 1.2, DARK_OAK).post(x, 0, -0.86, 0.035, 1.42, DARK_OAK);
    m.box(0, 0, -0.46, 0.92, 0.46, 0.54, 0x7d5b3c).box(0, 0.46, -0.42, 1, 0.05, 0.66, PALE);
    for (let item = 0; item < 10; item++) m.ball(-0.38 + item % 5 * 0.19, 0.57, item < 5 ? -0.24 : -0.48, 0.085, pick(GOODS, item % 5 + variant), "leaf", 0.9, 6);
    awning(m, 1.1, 0.96, 1.26, variant);
  },
  [Terrain.Gravestone]: (m, { variant }) => {
    const stone = shade(0xa3a9ac, variant * -9);
    m.box(0, 0, -0.5, 0.74, 0.12, 0.36, 0x6f7a63, "stone");
    if (variant % 3 === 1) m.box(0, 0.12, -0.5, 0.17, 0.92, 0.15, stone, "stone").box(0, 0.62, -0.5, 0.56, 0.16, 0.15, stone, "stone");
    else {
      m.box(0, 0.12, -0.5, 0.58, 0.56, 0.18, stone, "stone").post(0, 0.68, -0.41, 0.29, 0.18, stone, "stone", { tip: -Math.PI / 2 }, 0.29, 16);
      for (const y of [0.42, 0.52, 0.62]) m.box(0, y, -0.4, 0.34, 0.025, 0.02, 0x5d6467, "plain");
    }
    m.ball(-0.24, 0.16, -0.22, 0.07, 0xd9cfe8, "leaf").ball(-0.13, 0.14, -0.18, 0.055, 0xf4d77d, "leaf");
  },
  [Terrain.Coral]: (m, { variant }) => {
    const color = pick([0xe88f86, 0xe8b56b, 0xb98fd8], variant);
    m.ball(0, 0.02, -0.5, 0.3, 0x7f8d86, "stone", 0.5);
    for (const [lean, tip, tall] of [[0, 0, 1.15], [0.5, 0.1, 0.8], [-0.5, -0.1, 0.9], [0.28, -0.4, 0.75], [-0.25, 0.42, 0.62]] as const) {
      m.post(0, 0.06, -0.5, 0.075, tall, color, "leaf", { lean, tip }, 0.045);
      m.ball(-Math.sin(lean) * tall, Math.cos(lean) * Math.cos(tip) * tall, -0.5 + Math.sin(tip) * tall, 0.11, shade(color, 26), "leaf");
    }
  },
  [Terrain.GasLamp]: (m) => {
    m.turn(0, 0, -0.5, [[0, 0], [0.18, 0], [0.18, 0.1], [0.08, 0.2], [0.05, 0.3], [0.04, 1.16], [0.14, 1.26], [0, 1.26]], 0x39404a, "metal", 8).box(0, 1.06, -0.5, 0.42, 0.04, 0.04, 0x39404a, "metal");
    m.box(0, 1.27, -0.5, 0.17, 0.3, 0.17, 0xffe9a8, "plain", {}, 1.4);
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(x * 0.105, 1.26, -0.5 + z * 0.105, 0.03, 0.32, 0.03, 0x2f343b, "metal");
    m.cone(0, 1.58, -0.5, 0.2, 0.2, 0x39404a, "metal", 8).ball(0, 1.8, -0.5, 0.035, BRASS, "metal").flame(0, 1.42, -0.38, 0.5);
  },
  [Terrain.Crystal]: (m, { variant }) => {
    const color = pick([0x74d3de, 0xa98be8, 0x86e0a8], variant);
    m.ball(0, 0, -0.5, 0.38, 0x6c6a74, "stone", 0.35);
    for (const [x, z, radius, tall, lean] of [[0, -0.52, 0.18, 1.3, 0.04], [-0.24, -0.42, 0.12, 0.76, 0.32], [0.26, -0.46, 0.13, 0.9, -0.3], [0.06, -0.24, 0.09, 0.5, -0.1]] as const) {
      m.turn(x, 0, z, [[radius * 0.8, 0], [radius, tall * 0.7], [0, tall]], [color, shade(color, 46)], "plain", 6, { lean });
    }
  },
  [Terrain.Brazier]: (m) => {
    for (let leg = 0; leg < 3; leg++) m.box(Math.sin(leg * 2.1) * 0.24, 0, -0.5 + Math.cos(leg * 2.1) * 0.24, 0.06, 0.62, 0.06, 0x3f3a38, "metal", { spin: leg * 2.1, tip: -0.2 });
    m.turn(0, 0.5, -0.5, [[0, 0], [0.16, 0], [0.34, 0.2], [0.36, 0.26], [0.28, 0.26], [0, 0.2]], [IRON, IRON, 0x7a5a42, 0x7a5a42, 0xe0632b], "metal", 12);
    m.flame(0, 1.02, -0.46, 1.5);
  },
  [Terrain.CityExit]: (m) => archway(m, 0xc6b898, 1.1),
  [Terrain.CityGate]: (m) => archway(m, 0xc6b898, 1.1),
  [Terrain.DungeonExit]: (m) => archway(m, 0x8f9699, 1.1),
  [Terrain.ArenaGate]: (m) => {
    archway(m, 0xcfa26a, 1.24);
    for (let bar = -2; bar <= 2; bar++) m.box(bar * 0.17, 0.95, -0.55, 0.05, 0.56, 0.05, 0x8f959b, "metal");
    m.box(0, 1.1, -0.55, 0.86, 0.05, 0.06, 0x8f959b, "metal");
  },
};

function shrine(m: ModelBuilder, width: number): void {
  const w = width * 0.94;
  m.box(0, 0, -0.5, w, 0.12, 0.9, 0x98958a, "stone").box(0, 0.12, -0.5, w * 0.88, 0.1, 0.78, 0xb8b4a0, "stone").box(0, 0.22, -0.58, w * 0.62, 0.62, 0.5, 0xe0d6b8, "stone");
  for (const side of [-1, 1]) m.post(side * w * 0.36, 0.22, -0.2, 0.06, 0.62, 0xf0e8cd, "stone");
  m.box(0, 0.22, -0.32, 0.24, 0.42, 0.03, 0x3e3a34, "plain").box(0, 0.84, -0.5, w * 0.92, 0.07, 0.82, 0xf0e8cd, "stone").roof(0, 0.91, -0.5, w, 0.42, 0.9, 0x4d7890, 0xe0d6b8);
  m.ball(0, 1.42, -0.5, 0.1, 0xe2c67d, "metal").cone(0, 1.5, -0.5, 0.03, 0.16, 0xe2c67d, "metal", 6);
}

function pavilion(m: ModelBuilder, width: number, height: number, seed: number): void {
  const z = -height / 2;
  const [stripe, cloth] = pick(AWNINGS, seed);
  const radius = Math.min(width, height) * 0.5;
  for (const x of [-1, 1]) for (const depth of [-0.14, -height + 0.14]) m.post(x * (width / 2 - 0.14), 0, depth, 0.05, 0.98, DARK_OAK);
  m.box(0, 0, z + 0.2, width * 0.66, 0.46, height * 0.36, 0x7d5b3c).box(0, 0.46, z + 0.2, width * 0.74, 0.06, height * 0.44, PALE);
  for (let item = 0; item < width * 3; item++) m.ball(-width * 0.3 + item * 0.22, 0.58, z + 0.3, 0.08, pick(GOODS, item + seed), "leaf", 1, 6);
  const sides = 16;
  const [middle, reach] = [1.62 + radius * 0.4, 1.12];
  for (let side = 0; side < sides; side++) {
    const point = (turn: number, y: number): readonly [number, number, number] => [Math.sin(turn) * radius * reach * width / Math.min(width, height), y, z + Math.cos(turn) * radius * reach];
    const [from, to] = [side / sides * Math.PI * 2, (side + 1) / sides * Math.PI * 2];
    const color = side % 2 ? cloth : stripe;
    m.face([point(from, 1.04), point(to, 1.04), [0, middle, z]], color, "cloth");
    m.face([point(from, 0.88), point(to, 0.88), point(to, 1.04), point(from, 1.04)], shade(color, -14), "cloth");
  }
  m.post(0, middle - 0.05, z, 0.025, 0.36, DARK_OAK).box(0.13, middle + 0.16, z, 0.24, 0.13, 0.02, stripe, "cloth");
}

function windmill(m: ModelBuilder): void {
  m.turn(0, 0, -0.5, [[0, 0], [0.42, 0], [0.42, 0.1], [0.36, 0.12], [0.24, 1.3], [0, 1.3]], [0x9d9684, 0x9d9684, 0x9d9684, 0xe0d5b4, 0xe0d5b4], "stone", 12).cone(0, 1.3, -0.5, 0.34, 0.44, 0x9c5038, "wood", 12);
  m.box(0, 0.1, -0.15, 0.22, 0.4, 0.06, DARK_OAK).box(0, 0.76, -0.22, 0.16, 0.2, 0.05, 0x5b7580, "plain");
}

const FACING = [Math.PI, Math.PI / 2, 0, -Math.PI / 2] as const;

const PUZZLES: Readonly<Record<string, Paint>> = {
  statue: (m, recipe) => {
    TERRAINS[Terrain.Statue]!(m, recipe);
    const spin = FACING[recipe.variant % 4]!;
    const color = recipe.state === "on" ? 0xffd36b : 0x7fd0e8;
    m.cone(Math.sin(spin) * 0.3, 0.42, -0.5 + Math.cos(spin) * 0.3, 0.13, 0.34, color, "plain", 4, { spin, tip: Math.PI / 2 });
  },
  lever: (m, { state }) => {
    const on = state === "on";
    m.box(0, 0, -0.45, 0.62, 0.34, 0.46, 0xa8a294, "stone", {}, 0.86).box(0, 0.33, -0.45, 0.34, 0.03, 0.1, 0x3a3733, "plain");
    m.post(0, 0.3, -0.45, 0.045, 0.56, DARK_OAK, "wood", { lean: on ? -0.55 : 0.55 }).ball(on ? 0.3 : -0.3, 0.8, -0.45, 0.1, on ? 0xffd36b : 0x7fa8b8, "metal");
  },
  stone: (m, { state }) => {
    m.box(0, 0, -0.5, 0.62, 0.86, 0.36, 0xa8a294, "stone", {}, 0.8);
    for (const [y, wide] of [[0.62, 0.3], [0.46, 0.34], [0.3, 0.22]] as const) m.box(0, y, -0.33, wide, 0.05, 0.05, state === "on" ? 0xffd36b : 0x6fb4cc, "plain");
  },
  bell: (m, { state }) => {
    const bronze = state === "on" ? 0xffd36b : 0xb98a3a;
    for (const x of [-0.36, 0.36]) m.box(x, 0, -0.5, 0.1, 1.1, 0.12, DARK_OAK).box(x, 0, -0.5, 0.16, 0.08, 0.5, DARK_OAK);
    m.box(0, 1.08, -0.5, 0.92, 0.1, 0.14, OAK).turn(0, 0.42, -0.5, [[0.3, 0], [0.29, 0.07], [0.2, 0.18], [0.16, 0.42], [0.07, 0.54], [0, 0.56]], bronze, "metal", 12).ball(0, 0.4, -0.5, 0.07, 0x4a3524, "metal").post(0, 0.96, -0.5, 0.03, 0.14, IRON, "metal");
  },
  tablet: (m) => {
    m.box(0, 0, -0.5, 0.5, 0.42, 0.36, 0x8f897b, "stone", {}, 0.8).box(0, 0.4, -0.44, 0.74, 0.62, 0.09, 0xd8cfb4, "stone", { tip: -0.5 });
    for (let line = 0; line < 4; line++) m.box(0, 0.86 - line * 0.11, -0.6 + line * 0.06, 0.52 - line % 2 * 0.12, 0.035, 0.05, 0x6b5a40, "plain", { tip: -0.5 });
  },
  seal: (m) => {
    for (let bar = -2; bar <= 2; bar++) m.post(bar * 0.21, 0, -0.5, 0.05, 1.25, 0x7d8790, "metal").cone(bar * 0.21, 1.25, -0.5, 0.07, 0.14, 0x9ea8b0, "metal", 6);
    for (const y of [0.28, 0.92]) m.box(0, y, -0.5, 1, 0.1, 0.13, 0x4c5560, "metal");
    m.turn(0, 0.65, -0.4, [[0, 0], [0.16, 0], [0.14, 0.06], [0, 0.08]], 0xffd36b, "metal", 10, { tip: Math.PI / 2 });
  },
};

const OBJECTS: Readonly<Record<string, Paint>> = {
  prop_signpost: (m) => {
    m.post(0, 0, -0.1, 0.05, 0.98, DARK_OAK).box(-0.04, 0.68, -0.05, 0.62, 0.17, 0.06, 0xc49a62, "wood", { lean: 0.05 }).box(0.06, 0.42, -0.05, 0.56, 0.16, 0.06, 0xb08552, "wood", { lean: -0.06 });
    m.cone(0.27, 0.77, -0.05, 0.12, 0.16, 0xc49a62, "wood", 4, { lean: -Math.PI / 2 }).cone(-0.22, 0.51, -0.05, 0.12, 0.16, 0xb08552, "wood", 4, { lean: Math.PI / 2 });
  },
  city_windmill: (m) => windmill(m),
  // Turns around its own middle, so it is built around the origin.
  city_windmill_sails: (m) => {
    for (let sail = 0; sail < 4; sail++) {
      const lean = sail * Math.PI / 2;
      m.box(0, 0, 0, 0.05, 0.68, 0.05, DARK_OAK, "wood", { lean }).box(Math.cos(lean) * 0.1, Math.sin(lean) * 0.1, 0.02, 0.18, 0.64, 0.02, 0xeee4c8, "cloth", { lean });
    }
    m.post(0, 0, -0.14, 0.07, 0.24, DARK_OAK, "wood", { tip: Math.PI / 2 });
  },
  city_shrine: (m) => shrine(m, 1),
  tile_quest_barrier: (m) => {
    for (const x of [-0.36, 0.36]) m.box(x, 0, -0.4, 0.13, 0.9, 0.13, 0xc4a16a).cone(x, 0.9, -0.4, 0.1, 0.14, 0xc4a16a, "wood", 4);
    m.box(0, 0.26, -0.32, 0.96, 0.15, 0.07, 0x86613f, "wood", { lean: 0.1 }).box(0, 0.58, -0.32, 0.96, 0.15, 0.07, 0x86613f, "wood", { lean: -0.08 });
  },
  venue_archery: (m) => {
    for (const x of [-0.22, 0.22]) m.box(x, 0, -0.4, 0.08, 0.95, 0.08, OAK, "wood", { tip: -0.16 });
    m.box(0, 0.1, -0.68, 0.07, 0.8, 0.07, DARK_OAK, "wood", { tip: 0.25 });
    [[0.42, 0x6d4c3a], [0.38, LINEN], [0.28, 0xb53b37], [0.18, LINEN], [0.08, 0xe0a83a]].forEach(([radius, color], ring) => m.post(0, 0.68, -0.42 + ring * 0.012, radius!, 0.08, color!, "cloth", { tip: Math.PI / 2 }, radius!, 16));
    m.post(0.1, 0.78, -0.3, 0.014, 0.4, PALE, "wood", { tip: Math.PI / 2 - 0.1 });
  },
  venue_crownAndBones: (m) => {
    m.box(0, 0.38, -0.34, 0.92, 0.07, 0.5, PALE).box(0, 0.45, -0.34, 0.78, 0.01, 0.38, 0x3f7458, "cloth");
    for (const x of [-0.36, 0.36]) for (const z of [-0.16, -0.52]) m.box(x, 0, z, 0.08, 0.38, 0.08, DARK_OAK);
    for (const [x, spin] of [[-0.12, 0.3], [0.14, -0.5]] as const) m.box(x, 0.46, -0.3, 0.12, 0.12, 0.12, 0xfff0c0, "plain", { spin });
  },
  venue_regatta: (m) => {
    m.post(-0.36, 0, -0.4, 0.035, 1.25, PALE).ball(-0.36, 1.28, -0.4, 0.06, BRASS, "metal");
    for (let row = 0; row < 3; row++) for (let column = 0; column < 5; column++) m.box(-0.25 + column * 0.15, 0.74 + row * 0.15, -0.4, 0.15, 0.15, 0.03, (row + column) % 2 ? 0x24405f : LINEN, "cloth");
  },
};

function boat(m: ModelBuilder, sail: number): void {
  const hull = 0x8a5f3a;
  m.box(0, 0.02, -0.42, 0.86, 0.3, 0.42, hull, "wood", {}, 1.24).box(0, 0.3, -0.42, 1.08, 0.05, 0.54, 0xd5b67a);
  for (const side of [-1, 1]) m.box(side * 0.52, 0.14, -0.42, 0.14, 0.42, 0.16, hull, "wood", { lean: side * -0.5 }, 0.6);
  m.post(-0.3, 0.3, -0.56, 0.035, 1.35, DARK_OAK).box(-0.3, 1.6, -0.56, 0.2, 0.12, 0.02, 0xc9483f, "cloth");
  m.face([[-0.27, 0.55, -0.56], [0.46, 0.6, -0.5], [-0.27, 1.55, -0.56]], sail, "cloth").face([[0.46, 0.6, -0.5], [-0.27, 0.55, -0.56], [-0.27, 1.55, -0.56]], shade(sail, -16), "cloth");
}

/** Which object a painted texture stands for; null for ground, figures and anything alive. */
export function getPropModelKey(texture: string, widthTiles: number, heightTiles: number): string | null {
  const size = `${Math.max(1, Math.round(widthTiles))}x${Math.max(1, Math.round(heightTiles))}`;
  const interior = /^interior-([a-z]+)(-searched)?$/.exec(texture);
  if (interior) return interior[1]! in INTERIOR ? `interior|${interior[1]}|${interior[2] ? "searched" : ""}|0|${size}` : null;
  const puzzle = /^puzzle_([a-z]+)_(on|off)_(\d)$/.exec(texture);
  if (puzzle) return puzzle[1]! in PUZZLES ? `puzzle|${puzzle[1]}|${puzzle[2]}|${puzzle[3]}|1x1` : null;
  const street = /^city_prop_(\d+)_(\d)$/.exec(texture);
  if (street) return `terrain|${street[1]}||${street[2]}|1x1`;
  const pavilionArt = /^city_pavilion_(\d+)x(\d+)_(\d)$/.exec(texture);
  if (pavilionArt) return `terrain|${Terrain.Casino}||${pavilionArt[3]}|${pavilionArt[1]}x${pavilionArt[2]}`;
  const city = /^world-city-(?!ground-)(.+)$/.exec(texture);
  if (city) return `city|${city[1]}||0|1x1`;
  if (texture.startsWith("sign_")) return `sign|${texture}||0|1x1`;
  const vessel = /^boat_([a-z]+)/i.exec(texture);
  if (vessel) return `boat|${vessel[1]}||0|1x1`;
  if (texture === "prop_fountain") return `terrain|${Terrain.Fountain}||0|${size}`;
  if (texture.startsWith("tile_chest_open")) return `terrain|${Terrain.Chest}|open|0|1x1`;
  if (texture.startsWith("tile_quest_barrier")) return "object|tile_quest_barrier||0|1x1";
  if (texture === `tile_${Terrain.MinorTreasure}`) return `terrain|${Terrain.MinorTreasure}||0|1x1`;
  if (texture in OBJECTS) return `object|${texture}||0|1x1`;
  return null;
}

/** The object a painted map tile carries; null where the tile is only ground. */
export function getTerrainModelKey({ terrain, edges, variant, theme }: Pick<TerrainArtSpec, "terrain" | "edges" | "variant" | "theme">): string | null {
  if (!(terrain in TERRAINS)) return null;
  return terrain === Terrain.Fence ? `terrain|${terrain}|${theme === "necropolis" ? "iron" : ""}|${edges}|1x1` : `terrain|${terrain}||${variant}|1x1`;
}

export function createPropModel(key: string): SolidModel {
  const [family = "", id = "", state = "", variant = "0", size = "1x1"] = key.split("|");
  if (family === "city") return createWorldCityModel(id);
  const [width = 1, height = 1] = size.split("x").map(Number);
  const paint: Paint | undefined = family === "sign" ? (model) => buildSign(model, id) : family === "boat" ? (model) => boat(model, id === "stormcutter" ? 0x8db9cc : 0xeee1b5) : family === "interior" ? INTERIOR[id as keyof typeof INTERIOR] : family === "puzzle" ? PUZZLES[id]
    : family === "terrain" ? TERRAINS[Number(id) as Terrain] : OBJECTS[id];
  if (!paint) throw new Error(`[props] No model for ${key}.`);
  const model = new ModelBuilder();
  paint(model, { state, variant: Number(variant), width, height });
  return model.build();
}
