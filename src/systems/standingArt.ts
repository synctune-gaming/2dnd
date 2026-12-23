/** Upright scenery for the lit 3D world: drawn on clear ground, larger and denser than a map tile. */
import { artNoise, mixPixelColors as mix, PixelSurface, shadePixelColor as shade } from "./pixelArt";

export type TreeKind = "broadleaf" | "dark" | "pine" | "snowPine" | "dead" | "palm" | "autumn" | "cactus";

const FOLIAGE: Readonly<Record<TreeKind, number>> = {
  broadleaf: 0x4f8a3f, dark: 0x2f6b4a, pine: 0x35704f, snowPine: 0x56808a,
  dead: 0x5a5342, palm: 0x6f9a3f, autumn: 0xb9722f, cactus: 0x5f8f4c,
};

/** Cool shadow to warm light, so volume reads without outlines. */
export function lightRamp(color: number): readonly number[] {
  return [mix(color, 0x0b1a2b, 0.68), mix(color, 0x0f2438, 0.42), mix(color, 0x16303c, 0.16), mix(color, 0xf6e27a, 0.16), mix(color, 0xfff2a0, 0.4)];
}

function random(seed: number, index: number, salt = 0): number {
  return (artNoise(index, seed, salt * 7919 + 13) % 10007) / 10007;
}

function leafClump(art: PixelSurface, cx: number, cy: number, radius: number, ramp: readonly number[], lift: number, seed: number): void {
  const reach = Math.ceil(radius) + 1;
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const x = Math.round(cx + dx);
      const y = Math.round(cy + dy);
      const noise = artNoise(x >> 1, y, seed) % 100 / 100;
      const distance = Math.hypot(dx, dy * 1.18) / radius;
      if (distance > 0.82 + noise * 0.3) continue;
      const light = (-dx * 0.45 - dy * 0.95) / radius + lift + (noise - 0.5) * 0.75;
      art.pixel(x, y, ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(light * 1.7 + 2)))]!);
    }
  }
}

function trunk(art: PixelSurface, x: number, top: number, bottom: number, width: number, color: number, seed: number): void {
  const ramp = lightRamp(color);
  for (let y = top; y < bottom; y++) {
    const progress = (y - top) / (bottom - top);
    const flare = progress > 0.86 ? (progress - 0.86) * width * 4.2 : 0;
    const half = width * (0.36 + progress * 0.2) + flare;
    const sway = Math.sin(progress * 4 + seed) * width * 0.16;
    for (let dx = Math.floor(-half); dx <= half; dx++) {
      const bark = artNoise(Math.round(x + dx), y >> 3, seed) % 5 === 0 ? -1 : 0;
      const tone = dx < -half * 0.45 ? 3 : dx < half * 0.25 ? 2 : dx < half * 0.7 ? 1 : 0;
      art.pixel(x + sway + dx, y, ramp[Math.max(0, tone + bark)]!);
    }
  }
}

function broadleaf(art: PixelSurface, color: number, seed: number): void {
  const { width: w, height: h } = art;
  const ramp = lightRamp(color);
  const middle = w / 2;
  trunk(art, middle, Math.round(h * 0.42), h, Math.max(3, w * 0.09), 0x6d5138, seed);
  for (const side of [-1, 1]) {
    art.line(middle, h * 0.6, middle + side * w * 0.22, h * 0.42, 0x4a3627, Math.max(2, Math.round(w * 0.03)));
  }
  const clumps = Array.from({ length: 34 }, (_, index) => {
    const angle = random(seed, index) * Math.PI * 2;
    const spread = Math.sqrt(random(seed, index, 1));
    return { x: middle + Math.cos(angle) * spread * w * 0.35, y: h * 0.31 + Math.sin(angle) * spread * h * 0.21, r: w * (0.1 + random(seed, index, 2) * 0.07) };
  }).sort((a, b) => b.y - a.y);
  for (const [index, clump] of clumps.entries()) {
    leafClump(art, clump.x, clump.y, clump.r, ramp, (h * 0.31 - clump.y) / (h * 0.3), seed + index);
  }
}

function pine(art: PixelSurface, color: number, seed: number, snow: boolean): void {
  const { width: w, height: h } = art;
  const ramp = lightRamp(color);
  trunk(art, w / 2, Math.round(h * 0.7), h, Math.max(3, w * 0.08), 0x5d4635, seed);
  const layers = 6;
  for (let layer = layers - 1; layer >= 0; layer--) {
    const top = h * (0.02 + layer * 0.125);
    const bottom = top + h * 0.25;
    const spread = w * (0.13 + layer * 0.062);
    for (let y = Math.floor(top); y < bottom; y++) {
      const progress = (y - top) / (bottom - top);
      const half = spread * progress + (artNoise(y >> 1, layer, seed) % 5) * w * 0.008;
      for (let dx = Math.floor(-half); dx <= half; dx++) {
        const noise = artNoise(Math.round(dx), y >> 1, seed + layer) % 100 / 100;
        if (progress > 0.86 && noise > 0.55) continue;
        const light = 1.5 - progress * 1.5 - dx / Math.max(1, half) * 0.8 + noise;
        const tone = ramp[Math.max(0, Math.min(4, Math.floor(light + 1)))]!;
        art.pixel(w / 2 + dx, y, snow && light > 1.35 ? noise > 0.3 ? 0xeaf4f8 : 0xb9d2de : tone);
      }
    }
  }
}

function bareBranch(art: PixelSurface, x: number, y: number, angle: number, length: number, thickness: number, seed: number): void {
  const endX = x + Math.cos(angle) * length;
  const endY = y + Math.sin(angle) * length;
  art.line(x, y, endX, endY, 0x3a332c, Math.max(1, Math.round(thickness)));
  art.line(x, y, endX, endY, 0x6f6452, Math.max(1, Math.round(thickness / 2)));
  if (length < 5 || thickness < 0.7) return;
  for (const side of [-1, 1]) {
    bareBranch(art, endX, endY, angle + side * (0.35 + random(seed, side + 2) * 0.4), length * 0.68, thickness * 0.62, seed + side * 3 + 7);
  }
}

function palm(art: PixelSurface, color: number, seed: number): void {
  const { width: w, height: h } = art;
  const ramp = lightRamp(color);
  const lean = (random(seed, 1) - 0.5) * w * 0.3;
  for (let y = Math.round(h * 0.28); y < h; y++) {
    const progress = 1 - (y - h * 0.28) / (h * 0.72);
    const x = w / 2 + lean * progress * progress;
    art.rect(x - w * 0.035, y, w * 0.08, 1, y % 5 === 0 ? 0x5a4129 : 0x9a7549);
    art.pixel(x - w * 0.035, y, 0xc79c66);
  }
  const headX = w / 2 + lean;
  for (let frond = 0; frond < 9; frond++) {
    const direction = -Math.PI + frond * Math.PI / 8;
    for (let step = 0; step < w * 0.46; step++) {
      const x = headX + Math.cos(direction) * step;
      const y = h * 0.28 + Math.sin(direction) * step * 0.55 + (step / w) ** 2 * h * 0.62;
      const width = Math.max(1, Math.round((1 - step / (w * 0.46)) * w * 0.07));
      art.rect(x, y, 2, width, ramp[(step + frond) % 3 === 0 ? 1 : direction < -Math.PI / 2 ? 3 : 2]!);
    }
  }
}

function saguaro(art: PixelSurface, color: number): void {
  const { width: w, height: h } = art;
  const ramp = lightRamp(color);
  const column = (x: number, top: number, bottom: number, half: number): void => {
    for (let y = top; y < bottom; y++) {
      const round = y - top < half ? Math.sqrt(Math.max(0, half * half - (half - y + top) ** 2)) : half;
      for (let dx = -round; dx <= round; dx++) art.pixel(x + dx, y, ramp[dx < -half * 0.4 ? 3 : dx < half * 0.35 ? 2 : 1]!);
      if (y % 6 === 0) art.pixel(x, y, ramp[4]!);
    }
  };
  column(w * 0.24, h * 0.34, h * 0.62, w * 0.075);
  art.rect(w * 0.18, h * 0.58, w * 0.3, h * 0.06, ramp[1]!);
  column(w * 0.77, h * 0.24, h * 0.52, w * 0.075);
  art.rect(w * 0.52, h * 0.48, w * 0.3, h * 0.06, ramp[1]!);
  column(w * 0.5, h * 0.08, h, w * 0.12);
}

export function createTreeArt(kind: TreeKind, variant: number, width: number, height: number): PixelSurface {
  const art = new PixelSurface(width, height);
  const color = shade(FOLIAGE[kind], variant % 3 * 9 - 9);
  const seed = variant * 97 + kind.length * 31;
  switch (kind) {
    case "pine": pine(art, color, seed, false); break;
    case "snowPine": pine(art, color, seed, true); break;
    case "palm": palm(art, color, seed); break;
    case "cactus": saguaro(art, color); break;
    case "dead":
      trunk(art, width / 2, Math.round(height * 0.5), height, Math.max(3, width * 0.08), 0x5f5442, seed);
      for (let limb = 0; limb < 4; limb++) {
        bareBranch(art, width / 2, height * (0.52 + limb * 0.05), -Math.PI / 2 + (limb - 1.5) * 0.55, height * 0.17, Math.max(2, width * 0.05), seed + limb * 11);
      }
      break;
    default: broadleaf(art, color, seed);
  }
  return art;
}

export type TuftKind = "grass" | "flower" | "fern" | "pebble" | "snow" | "reed" | "ember" | "bone" | "dry";

export function createTuftArt(kind: TuftKind, variant: number): PixelSurface {
  const art = new PixelSurface(24, 20);
  const seed = variant * 53 + kind.length;
  if (kind === "pebble" || kind === "snow" || kind === "ember") {
    const color = kind === "snow" ? 0xdce9ef : kind === "ember" ? 0x57423c : 0x8d877a;
    for (let stone = 0; stone < 3; stone++) {
      art.volume(6 + stone * 6 + random(seed, stone) * 2, 17 - random(seed, stone, 1) * 2, 3 + random(seed, stone, 2) * 2, 2 + random(seed, stone, 3) * 2, color, mix(color, 0x101820, 0.6));
    }
    if (kind === "ember") art.rect(9, 14, 3, 1, 0xff8a3a);
    return art;
  }
  if (kind === "bone") {
    art.line(4, 17, 19, 14, 0xd8cfb4, 2);
    art.volume(8, 13, 4, 3, 0xe6dec5, 0x4b463b);
    art.pixel(7, 13, 0x2b2823);
    art.pixel(10, 13, 0x2b2823);
    return art;
  }
  const color = { grass: 0x6f9f45, flower: 0x5f9147, fern: 0x3f7d4c, reed: 0x8a9455, dry: 0xb79a5a }[kind];
  const ramp = lightRamp(color);
  for (let blade = 0; blade < 13; blade++) {
    const x = 3 + random(seed, blade) * 18;
    const height = 5 + random(seed, blade, 1) * (kind === "reed" ? 14 : 9);
    const lean = (x - 12) * 0.35;
    art.line(x, 19, x + lean, 19 - height, ramp[1 + blade % 4]!);
  }
  if (kind === "flower") {
    for (let bloom = 0; bloom < 4; bloom++) {
      const color = [0xf3d9ec, 0xf6d66b, 0xe98a93, 0xb7a2ea][(bloom + variant) % 4]!;
      art.rect(4 + bloom * 5, 6 + random(seed, bloom, 4) * 6, 3, 2, color);
      art.pixel(5 + bloom * 5, 5 + random(seed, bloom, 4) * 6, shade(color, 20));
    }
  }
  return art;
}

export type RidgeKind = "peaks" | "trees" | "dunes" | "mesa" | "spires";

/** Far silhouette, lit along its crest and fading downwards into haze. */
export function createRidgeArt(kind: RidgeKind, color: number, haze: number, seed: number): PixelSurface {
  const art = new PixelSurface(512, 128);
  const wave = (x: number, period: number, salt: number): number => {
    const at = x / 512 * period;
    const from = random(seed, Math.floor(at) % period, salt);
    const to = random(seed, (Math.floor(at) + 1) % period, salt);
    const blend = kind === "peaks" || kind === "spires" ? at % 1 : (1 - Math.cos((at % 1) * Math.PI)) / 2;
    return from + (to - from) * blend;
  };
  let previous = 0;
  for (let x = 0; x < 512; x++) {
    let top = kind === "dunes" ? 78 - wave(x, 6, 1) * 38
      : kind === "mesa" ? (wave(x, 9, 2) > 0.45 ? 34 + (artNoise(x >> 4, seed) % 5) : 88 - wave(x, 16, 3) * 16)
        : 92 - wave(x, 9, 1) * 58 - wave(x, 26, 2) * 20 - wave(x, 70, 3) * 7;
    if (kind === "trees") {
      const cell = Math.floor(x / 14);
      const bump = Math.abs(x % 14 - 7) / 7;
      top = 66 - random(seed, cell, 5) * 34 + bump * bump * 20 + (artNoise(x >> 1, seed) % 5) + wave(x, 7, 6) * 14;
    }
    const slope = previous - top;
    previous = top;
    for (let y = Math.max(0, Math.round(top)); y < 128; y++) {
      const below = y - top;
      const texture = (artNoise(x >> 1, y >> 1, seed) % 100) / 100;
      const lit = (slope > 0 ? 0.16 : -0.08) + (below < 3 ? 0.18 : 0) + (texture - 0.5) * 0.12;
      const base = lit > 0 ? mix(color, 0xffffff, lit) : mix(color, 0x0a1420, -lit);
      art.pixel(x, y, mix(base, haze, Math.min(0.92, below / 92)));
    }
  }
  return art;
}

/** Strata for cliffs, cave mouths and rock spires. */
export function createRockFaceArt(color: number, seed: number, size = 64, snowLine = 0): PixelSurface {
  const art = new PixelSurface(size, size);
  const ramp = lightRamp(color);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const bend = Math.sin((x + seed) * Math.PI * 2 / size) * 2;
      const band = Math.floor((y + bend) / 9);
      const crack = artNoise((x + band * 11) % size >> 3, band, seed) % 4 === 0 && (x + band * 11) % 8 < 1;
      const edge = (y + bend) % 9;
      const noise = artNoise(x, y, seed) % 10;
      const tone = crack ? 0 : edge < 1.4 ? 3 : edge > 7.6 ? 1 : noise === 0 ? 3 : noise < 3 ? 1 : 2;
      art.pixel(x, y, ramp[tone]!);
    }
  }
  for (let x = 0; x < size; x++) {
    const edge = snowLine * size + artNoise(x >> 2, seed, 5) % 9 - 4;
    for (let y = 0; snowLine > 0 && y < edge; y++) art.pixel(x, y, shade(0xeef5fa, -(artNoise(x, y, seed) % 18)));
  }
  return art;
}

/** Broken-edged strip of bare earth; the clear parts let the ground beneath show through. */
export function createTrackArt(color: number, seed: number): PixelSurface {
  const art = new PixelSurface(512, 128);
  for (let x = 0; x < 512; x++) {
    const top = 18 + Math.sin(x / 512 * Math.PI * 4 + seed) * 7 + artNoise(x >> 2, seed) % 7 + artNoise(x, seed) % 4;
    const bottom = 110 + Math.sin(x / 512 * Math.PI * 6 + seed) * 6 - artNoise(x >> 2, seed, 5) % 7 - artNoise(x, seed, 6) % 4;
    for (let y = Math.round(top); y < bottom; y++) {
      const noise = artNoise(x, y, seed) % 24;
      const rim = Math.min(y - top, bottom - y);
      const tone = noise < 2 ? -20 : noise < 4 ? 16 : noise === 5 ? 28 : 0;
      art.pixel(x, y, shade(color, tone - (rim < 4 ? 18 : 0)));
    }
    if (artNoise(x, seed, 9) % 11 === 0) art.ellipse(x, 30 + artNoise(x, seed, 10) % 66, 2, 1, shade(color, 34));
  }
  return art;
}

/** Large natural floor with soft patches, so a repeated plane does not read as tiles. */
export function createFieldArt(color: number, seed: number, accent = shade(color, 22)): PixelSurface {
  const size = 256;
  const art = new PixelSurface(size, size);
  const patch = (x: number, y: number, cell: number, salt: number): number => {
    const cells = size / cell;
    const gx = x / cell;
    const gy = y / cell;
    const corner = (cx: number, cy: number): number => (artNoise(((cx % cells) + cells) % cells, ((cy % cells) + cells) % cells, seed + salt) % 1000) / 1000;
    const ease = (value: number): number => value * value * (3 - 2 * value);
    const fx = ease(gx % 1);
    const fy = ease(gy % 1);
    const [ix, iy] = [Math.floor(gx), Math.floor(gy)];
    return (corner(ix, iy) * (1 - fx) + corner(ix + 1, iy) * fx) * (1 - fy) + (corner(ix, iy + 1) * (1 - fx) + corner(ix + 1, iy + 1) * fx) * fy;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tone = patch(x, y, 64, 1) * 0.55 + patch(x, y, 16, 2) * 0.3 + (artNoise(x, y, seed) % 100) / 100 * 0.15;
      const step = Math.round((tone - 0.5) * 9);
      art.pixel(x, y, artNoise(x, y >> 1, seed + 3) % 61 === 0 ? accent : shade(color, step * 7));
    }
  }
  return art;
}

export function createBushArt(kind: TreeKind, variant: number): PixelSurface {
  const art = new PixelSurface(64, 40);
  const ramp = lightRamp(FOLIAGE[kind]);
  for (let index = 0; index < 12; index++) {
    const y = 30 - random(variant, index, 1) * 18;
    leafClump(art, 9 + random(variant, index) * 46, y, 7 + random(variant, index, 2) * 5, ramp, (22 - y) / 26, variant * 19 + index);
  }
  return art;
}

/** Fitted stone paving, four slabs across, with chipped joints. */
export function createSlabArt(color: number, seed: number): PixelSurface {
  const art = new PixelSurface(128, 128);
  art.rect(0, 0, 128, 128, shade(color, -46));
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const x = column * 32 + (row % 2) * 16;
      const tone = artNoise(column, row, seed) % 26 - 13;
      for (let y = 1; y < 31; y++) {
        for (let dx = 1; dx < 31; dx++) {
          const noise = artNoise(x + dx, row * 32 + y, seed) % 30;
          const rim = y < 3 || dx < 3 ? 16 : y > 28 || dx > 28 ? -18 : 0;
          art.pixel((x + dx) % 128, row * 32 + y, shade(color, tone + rim + (noise < 3 ? -12 : noise === 4 ? 12 : 0)));
        }
      }
      const crack = artNoise(row, column, seed + 7);
      if (crack % 3 === 0) art.line((x + 8 + crack % 12) % 120, row * 32 + 4, (x + 14) % 120, row * 32 + 20, shade(color, -36));
    }
  }
  return art;
}

export function createBrickArt(color: number): PixelSurface {
  const art = new PixelSurface(64, 64);
  art.rect(0, 0, 64, 64, shade(color, -52));
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 2; column++) {
      const x = column * 32 + (row % 2) * 16;
      const tone = artNoise(column, row, 19) % 22 - 11;
      for (let y = 1; y < 15; y++) {
        for (let dx = 1; dx < 31; dx++) {
          const noise = artNoise(x + dx, row * 16 + y, 23) % 22;
          const rim = y < 3 ? 22 : y > 12 ? -20 : dx < 2 ? 12 : dx > 29 ? -14 : 0;
          art.pixel((x + dx) % 64, row * 16 + y, shade(color, tone + rim + (noise < 2 ? -13 : noise === 3 ? 10 : 0)));
        }
      }
    }
  }
  return art;
}

export function createWaterArt(color = 0x2f7fa6): PixelSurface {
  const art = new PixelSurface(128, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const wave = Math.sin((x + Math.sin(y * Math.PI / 32) * 9) * Math.PI / 32) + Math.sin((y * 3 + x) * Math.PI / 64);
      const glint = Math.sin((y + Math.sin(x * Math.PI / 32) * 4) * Math.PI / 8) > 0.93 && artNoise(x >> 3, y >> 2, 5) % 3 === 0;
      art.pixel(x, y, glint ? 0xd6f3f2 : shade(color, Math.round(wave * 2.4) * 6));
    }
  }
  return art;
}

export function createFlameArt(): PixelSurface {
  const art = new PixelSurface(20, 32);
  art.polygon([{ x: 3, y: 30 }, { x: 4, y: 17 }, { x: 8, y: 19 }, { x: 11, y: 2 }, { x: 14, y: 15 }, { x: 17, y: 18 }, { x: 17, y: 30 }], 0xff8a35);
  art.polygon([{ x: 6, y: 31 }, { x: 8, y: 20 }, { x: 11, y: 11 }, { x: 14, y: 22 }, { x: 14, y: 31 }], 0xffd873);
  art.ellipse(10, 27, 3, 4, 0xfffbe0);
  return art;
}

/** Coarse on purpose: it is magnified with smoothing to look out of focus. */
export function createFramingArt(kind: "leaves" | "rock", color: number): PixelSurface {
  const art = new PixelSurface(56, 40);
  if (kind === "rock") {
    art.ellipse(28, 30, 22, 14, color);
    art.ellipse(14, 34, 12, 9, shade(color, -6));
    art.ellipse(24, 24, 11, 6, shade(color, 9));
    return art;
  }
  for (let leaf = 0; leaf < 17; leaf++) {
    const angle = -Math.PI * (0.02 + leaf / 17 * 0.96);
    const length = 17 + random(5, leaf) * 13;
    const tone = shade(color, leaf % 3 * 9 - 4);
    for (let step = 4; step < length; step++) {
      const width = Math.sin(step / length * Math.PI) * 3.4;
      art.ellipse(28 + Math.cos(angle) * step, 32 + Math.sin(angle) * step, width, width * 0.8, tone);
    }
  }
  return art;
}

/** Stone doorway with a bright passage beyond. */
export function createArchwayArt(stone: number, glow: number): PixelSurface {
  const art = new PixelSurface(96, 120);
  const inside = (x: number, y: number, grow: number): boolean => {
    const half = 26 + grow;
    const dx = Math.abs(x - 48);
    return dx <= half && (y >= 44 || Math.hypot(dx, (44 - y) * 0.92) <= half);
  };
  for (let y = 0; y < 120; y++) {
    for (let x = 0; x < 96; x++) {
      if (inside(x, y, 0)) {
        const depth = Math.min(1, Math.hypot((x - 48) / 34, (y - 82) / 62));
        const step = Math.round(depth * 7) / 7;
        art.pixel(x, y, mix(mix(glow, 0xffffff, 0.35), shade(stone, -60), step));
      } else if (inside(x, y, 13)) {
        const angle = y >= 44 ? Math.floor(y / 13) : 20 + Math.floor(Math.atan2(44 - y, x - 48) * 4.2);
        const joint = y >= 44 ? y % 13 < 1 : false;
        art.pixel(x, y, joint ? shade(stone, -44) : shade(stone, (artNoise(angle, x < 48 ? 1 : 2, 7) % 26) + 2 - (inside(x, y, 2) ? 26 : 0)));
      }
    }
  }
  return art;
}
