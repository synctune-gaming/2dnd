import type { HeroFacing } from "./heroVisuals";
import type { AppearanceAccessory } from "./appearance";
import { type PixelPoint, shadePixelColor as shade } from "./pixelArt";
import { getSculptTone, type SculptSurface } from "./sculptArt";

const INK = 0x1c1a2b;

export interface HeadOptions {
  readonly facing: HeroFacing;
  readonly skinColor: number;
  readonly bodyColor: number;
  readonly hairColor: number;
  readonly hairStyle: number;
  readonly classId?: string;
  readonly eyeColor?: number;
  readonly facialHair?: number;
  readonly accessory?: AppearanceAccessory;
  readonly headwear?: boolean;
  readonly accent: number;
  readonly eyesShut: boolean;
  readonly hurt: boolean;
}

type Local = (x: number, y: number) => PixelPoint;

function drawEye(art: SculptSurface, x: number, y: number, width: number, iris: number, shut: boolean): void {
  if (shut) {
    art.rect(x, y + 3, width, 1, INK);
    return;
  }
  art.rect(x, y, width, 1, INK);
  art.rect(x, y + 1, width, 4, 0xfdf6ea);
  art.rect(x + width - 2 - (width > 3 ? 1 : 0), y + 1, 2, 4, iris);
  art.rect(x + width - 2 - (width > 3 ? 1 : 0), y + 1, 2, 2, getSculptTone(iris, -0.6));
  art.pixel(x + width - 2 - (width > 3 ? 1 : 0), y + 1, 0xffffff);
}

function drawFace(art: SculptSurface, c: PixelPoint, options: HeadOptions): void {
  const side = options.facing === "side";
  const { skinColor: skin, hairColor } = options;
  const iris = options.eyeColor ?? 0x4a5d86;
  const brow = getSculptTone(hairColor, -0.35);
  const shade1 = getSculptTone(skin, -0.38);
  const eyes = side ? [[c.x + 1, 4], [c.x + 8, 3]] as const : [[c.x - 7, 4], [c.x + 4, 4]] as const;
  for (const [x, width] of eyes) {
    drawEye(art, x, c.y, width, iris, options.eyesShut);
    art.rect(x, c.y - (options.hurt ? 1 : 2), width, 1, brow);
  }
  const nose = side ? c.x + 7 : c.x + 1;
  art.pixel(nose, c.y + 5, shade1);
  art.rect(nose - (side ? 2 : 2), c.y + 8, options.hurt ? 2 : 4, options.hurt ? 2 : 1, getSculptTone(0x9c4a44, -0.2));
  for (const x of side ? [c.x] : [c.x - 8, c.x + 6]) art.rect(x, c.y + 5, 2, 1, getSculptTone(0xe58c78, skin < 0x9a7a60 ? -0.4 : 0.1));
  if (options.facialHair === 2) {
    art.material = "fur";
    const m = side ? 5 : 0;
    art.polygon([{ x: c.x - 8 + m, y: c.y + 5 }, { x: c.x - 3 + m, y: c.y + 7 }, { x: c.x + 3 + m, y: c.y + 7 }, { x: c.x + 8 + (side ? 2 : 0), y: c.y + 5 },
      { x: c.x + 6 + m / 2, y: c.y + 13 }, { x: c.x + m, y: c.y + 17 }, { x: c.x - 6 + m / 2, y: c.y + 13 }], hairColor, INK);
    art.rect(nose - 2, c.y + 9, 4, 1, 0x7d3f3b);
  } else if (options.facialHair === 3) {
    art.limb(nose - 4, c.y + 8, nose - 1, c.y + 7, 0.8, 1.2, hairColor, INK);
    art.limb(nose + 1, c.y + 7, nose + 4, c.y + 8, 1.2, 0.8, hairColor, INK);
  } else if (options.facialHair === 1) {
    for (let i = 0; i < 9; i++) art.pixel(nose - 6 + i * 1.5, c.y + 9 + (i % 2) * 2, getSculptTone(hairColor, -0.1), 190);
  }
  art.material = "smooth";
  if (options.accessory === "spectacles") {
    for (const [x, width] of eyes) {
      art.rect(x - 1, c.y - 1, width + 2, 1, options.accent);
      art.rect(x - 1, c.y + 5, width + 2, 1, options.accent);
      art.rect(x - 1, c.y, 1, 5, options.accent);
      art.rect(x + width, c.y, 1, 5, options.accent);
    }
    art.rect(eyes[0][0] + 5, c.y + 1, eyes[1][0] - eyes[0][0] - 6, 1, options.accent);
  } else if (options.accessory === "earring") art.volume(side ? c.x - 6 : c.x + 11, c.y + 7, 1, 1.4, options.accent, INK);
}

/** Long locks fall behind the shoulders, so they are painted before the head. */
function drawBackHair(art: SculptSurface, at: Local, options: HeadOptions): void {
  const { hairStyle: style, hairColor: hair } = options;
  const dark = shade(hair, -18);
  const side = options.facing === "side", back = options.facing === "back";
  art.material = "fur";
  if (style === 3) {
    art.polygon([at(-12, -5), at(side ? 4 : 12, -5), at(side ? 2 : 13, 14), at(side ? -2 : 9, 20), at(-8, 21), at(-14, 13)], dark, INK);
  } else if (style === 6) {
    const root = side ? at(-10, -4) : at(9, -8), tip = side ? at(-18, 18) : at(16, 14);
    art.limb(root.x, root.y, (root.x + tip.x) / 2 + (side ? -2 : 3), (root.y + tip.y) / 2, 3.6, 4.2, dark, INK);
    art.limb((root.x + tip.x) / 2 + (side ? -2 : 3), (root.y + tip.y) / 2, tip.x, tip.y, 4, 1, dark, INK);
  } else if (style === 2 && !back) art.polygon([at(-12, -4), at(side ? 0 : 12, -4), at(side ? -2 : 12, 9), at(-12, 9)], dark, INK);
  art.material = "smooth";
}

function drawHair(art: SculptSurface, at: Local, options: HeadOptions): void {
  const { hairStyle: style, hairColor: hair, facing } = options;
  if (style === 0) return;
  const side = facing === "side", back = facing === "back";
  art.material = "fur";
  if (style === 7) {
    for (let i = 0; i < 6; i++) {
      const root = at(-8 + i * 3, -9 + Math.abs(i - 2.5)), tip = at(-12 + i * 4 - (side ? 3 : 0), -20 + Math.abs(i - 2.5) * 1.6);
      art.limb(root.x, root.y, tip.x, tip.y, 2.6, 0.7, shade(hair, i % 2 ? 14 : 0), INK);
    }
  } else if (style === 8) {
    art.polygon([at(-11, 0), at(-11, -7), at(-6, -12), at(5, -13), at(11, -7), at(11, -2), at(8, -5), at(-7, -5)], shade(hair, 6), INK);
  } else if (style === 4) {
    for (const [x, y] of [[-10, 3], [10, 2], [-11, -3], [11, -4], [-8, -9], [8, -9], [-3, -12], [3, -12], [-5, -6], [1, -7], [6, -5]] as const) {
      if (side && x > 9 && y > -4) continue;
      const p = at(x, y);
      art.volume(p.x, p.y, 3.4, 3.2, hair, shade(hair, -70) || INK);
    }
  } else {
    const nape = back ? 11 : style === 1 ? 2 : style === 5 ? 4 : 5;
    const crown = [at(-12, nape), at(-13, -4), at(-9, -11), at(-2, -15), at(6, -13), at(11, -8), at(side ? 13 : 13, -3)];
    // Uneven fringe tips keep the face framed instead of capped.
    const fringe = back ? [at(12, nape), at(6, nape + 2), at(0, nape), at(-6, nape + 2)]
      : side ? [at(11, 0), at(9, -4), at(6, 1), at(3, -4), at(-1, 1), at(-3, -3), at(-5, 6), at(-8, nape + 3)]
        : [at(12, nape), at(10, -2), at(7, 1), at(4, -4), at(0, 0), at(-3, -4), at(-7, 1), at(-9, -2)];
    art.polygon([...crown, ...fringe], hair, INK);
    for (const [x, y, dx] of [[-7, -9, -2], [-1, -12, -1], [5, -10, 2]] as const) {
      const a = at(x, y), b = at(x + dx, y + 5);
      art.line(a.x, a.y, b.x, b.y, getSculptTone(hair, 0.55));
    }
    if (style === 5) {
      for (const x of side ? [-9] : [-12, 12]) for (let i = 0; i < 5; i++) {
        const knot = at(x + (i % 2) * 0.8, 6 + i * 4);
        art.volume(knot.x, knot.y, 2.8 - i * 0.2, 2.4, shade(hair, i % 2 ? 12 : -8), INK);
        if (i === 4) art.rect(knot.x - 2, knot.y + 1, 4, 2, options.accent);
      }
    }
    if (style === 6) {
      const tie = side ? at(-10, -5) : at(9, -9);
      art.volume(tie.x, tie.y, 2.2, 1.8, options.accent, INK);
    }
  }
  art.material = "smooth";
}

function drawHeadwear(art: SculptSurface, at: Local, options: HeadOptions): void {
  if (options.headwear === false) return;
  const { classId, bodyColor: body, accent } = options;
  const back = options.facing === "back";
  art.material = "cloth";
  if (classId === "wizard") {
    art.polygon([at(-9, -7), at(-6, -14), at(-1, -21), at(6, -20), at(3, -17), at(8, -12), at(10, -7)], body, INK);
    art.limb(at(-16, -6).x, at(-16, -6).y, at(16, -6).x, at(16, -6).y, 1.8, 1.8, shade(body, 18), INK);
    art.limb(at(-9, -9).x, at(-9, -9).y, at(9, -9).x, at(9, -9).y, 1.3, 1.3, accent, null);
    art.pixel(at(0, -14).x, at(0, -14).y, 0xfff3b0);
    art.pixel(at(4, -12).x, at(4, -12).y, 0xfff3b0);
  } else if (classId === "warlock" || classId === "rogue") {
    art.polygon([at(-13, 10), at(-14, -4), at(-9, -13), at(0, -18), at(9, -13), at(14, -4), at(13, 9), at(11, 6), at(10, -4), at(6, -8),
      at(-6, -8), at(-10, -4), at(-11, 6)], shade(body, -4), INK);
    if (back) art.volume(at(0, -1).x, at(0, -1).y, 12, 12, body, INK);
    if (classId === "warlock") for (const s of [-1, 1]) {
      art.limb(at(s * 8, -12).x, at(s * 8, -12).y, at(s * 13, -19).x, at(s * 13, -19).y, 1.8, 0.6, 0xd9c79c, INK);
    }
  } else if (classId === "ranger" || classId === "bard") {
    art.polygon([at(-12, -6), at(-9, -13), at(1, -16), at(10, -12), at(13, -6)], shade(body, 8), INK);
    art.limb(at(-14, -6).x, at(-14, -6).y, at(15, -7).x, at(15, -7).y, 1.4, 1.1, shade(body, -14), INK);
    art.material = "fur";
    art.limb(at(6, -11).x, at(6, -11).y, at(15, -20).x, at(15, -20).y, 1.8, 0.6, classId === "bard" ? 0xf3d27a : 0xd9e3d0, INK);
  } else if (classId === "monk") {
    art.limb(at(-12, -5).x, at(-12, -5).y, at(12, -5).x, at(12, -5).y, 1.5, 1.5, accent, INK);
    art.limb(at(-12, -4).x, at(-12, -4).y, at(-18, 4).x, at(-18, 4).y, 1.4, 0.8, accent, INK);
  } else if (classId === "paladin" || classId === "knight") {
    art.material = "metal";
    art.limb(at(-12, -6).x, at(-12, -6).y, at(12, -6).x, at(12, -6).y, 1.5, 1.5, 0xc4ccd8, INK);
    if (!back) art.volume(at(options.facing === "side" ? 5 : 0, -7).x, at(0, -7).y, 1.8, 2, accent, INK);
  } else if (classId === "druid") {
    for (const s of [-1, 1]) {
      art.limb(at(s * 8, -11).x, at(s * 8, -11).y, at(s * 13, -19).x, at(s * 13, -19).y, 1.4, 0.8, 0x9b7a52, INK);
      art.limb(at(s * 11, -15).x, at(s * 11, -15).y, at(s * 16, -16).x, at(s * 16, -16).y, 1, 0.6, 0x9b7a52, INK);
    }
    for (let i = 0; i < 5; i++) art.volume(at(-8 + i * 4, -8 - (i % 2)).x, at(0, -8 - (i % 2)).y, 1.9, 1.5, i % 2 ? 0x6fae4d : 0x4f8a3f, INK);
  } else if (classId === "sorcerer" || classId === "cleric") {
    art.limb(at(-11, -6).x, at(-11, -6).y, at(11, -6).x, at(11, -6).y, 1, 1, accent, INK);
    if (!back) art.volume(at(options.facing === "side" ? 6 : 0, -7).x, at(0, -7).y, 1.5, 1.8, classId === "cleric" ? 0xfff0b0 : 0xff7a5c, INK);
  }
  art.material = "smooth";
}

export function drawHead(art: SculptSurface, center: PixelPoint, options: HeadOptions): void {
  const at: Local = (x, y) => ({ x: center.x + x, y: center.y + y });
  const side = options.facing === "side", back = options.facing === "back";
  if (!back) drawBackHair(art, at, options);
  const { skinColor: skin } = options;
  art.material = "skin";
  for (const s of side ? [-1] : [-1, 1]) art.volume(center.x + s * (side ? 3 : 11), center.y + 3, 2, 2.8, shade(skin, -8), INK);
  art.volume(center.x, center.y - 1, 10.6, 10.4, skin, INK);
  art.polygon([at(-9, 3), at(9 + (side ? 2 : 0), 3), at(7 + (side ? 2 : 0), 9), at(side ? 4 : 2, 12), at(side ? 0 : -2, 12), at(-7, 8)], skin, INK);
  art.volume(center.x, center.y, 9.8, 9.6, skin, null);
  if (side) art.volume(center.x - 5, center.y + 3, 2, 2.6, shade(skin, -10), getSculptTone(skin, -0.5));
  art.material = "smooth";
  if (!back) drawFace(art, center, options);
  drawHair(art, at, options);
  if (back) drawBackHair(art, at, options);
  drawHeadwear(art, at, options);
}
