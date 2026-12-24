import type { MonsterPalette } from "../data/monsterFamilies";
import { artNoise, mixPixelColors, type PixelPoint, shadePixelColor as shade } from "./pixelArt";
import { getSculptTone, type SculptMaterial, type SculptSurface } from "./sculptArt";

const BONE = 0xe6dcc0;
const WOOD = 0x7d5c3c;
const STEEL = 0xb9c3d0;
const GOLD = 0xe0b75a;

/** Everything a body needs to know; creatures look left, towards the party. */
export interface CreaturePainter {
  readonly art: SculptSurface;
  readonly palette: MonsterPalette;
  readonly ink: number;
  /** Centre of the body and the line its feet stand on. */
  readonly x: number;
  readonly y: number;
  readonly blink: boolean;
  /** Zero at rest, half when winding up, one at full stretch. */
  readonly attack: number;
  readonly casting: boolean;
}

type Chain = readonly (readonly [x: number, y: number, radius: number])[];

function chain(p: CreaturePainter, points: Chain, color: number, outlined = true): void {
  // The outline goes down first for the whole chain, so joints melt into one limb.
  if (outlined) {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay, ar] = points[i - 1]!, [bx, by, br] = points[i]!;
      p.art.limb(ax, ay, bx, by, ar, br, p.ink, p.ink);
    }
  }
  for (let i = 1; i < points.length; i++) {
    const [ax, ay, ar] = points[i - 1]!, [bx, by, br] = points[i]!;
    p.art.limb(ax, ay, bx, by, ar, br, color, null);
  }
}

function within(art: SculptSurface, material: SculptMaterial, paint: () => void): void {
  const previous = art.material;
  art.material = material;
  paint();
  art.material = previous;
}

/** A slanted, lit eye with a heavy brow. `slant` is the side the brow drops to. */
function eye(p: CreaturePainter, x: number, y: number, slant: -1 | 0 | 1, glow = 0xffd75e, size = 1): void {
  const { art, ink } = p;
  if (p.blink) {
    art.rect(x - 1.5 * size, y + 0.5, 3 * size, 0.7, ink);
    return;
  }
  art.ellipse(x - 0.5, y - 0.2, 2.2 * size, 1.7 * size, ink);
  art.ellipse(x - 0.5, y, 1.6 * size, 1.1 * size, glow);
  art.ellipse(x - 0.7, y - 0.3, 0.8 * size, 0.6 * size, 0xfffbe0);
  art.rect(x - 0.8, y - 0.8 * size, 0.7, 1.6 * size, ink);
  art.limb(x - 2 * size, y - 1.6 - slant * 0.8, x + 1.4 * size, y - 1.6 + slant * 0.8, 0.5, 0.5, ink, null);
}

function teeth(art: SculptSurface, x: number, y: number, count: number, gap: number, down: 1 | -1, length = 1.6): void {
  for (let i = 0; i < count; i++) {
    const left = x + i * gap;
    const size = length * (i % 2 ? 0.7 : 1);
    art.polygon([{ x: left, y }, { x: left + gap * 0.85, y }, { x: left + gap * 0.42, y: y + down * size }], BONE);
  }
}

function claws(p: CreaturePainter, x: number, y: number, color: number, width = 4): void {
  p.art.volume(x, y - 1.6, width, 2.4, color, p.ink);
  for (const offset of [-0.75, -0.1, 0.55]) {
    p.art.polygon([{ x: x + offset * width - 0.6, y: y - 1.2 }, { x: x + offset * width + 1.2, y: y - 1.2 }, { x: x + offset * width - 0.3, y: y + 1.2 }], BONE, p.ink);
  }
}

function horn(p: CreaturePainter, x: number, y: number, direction: number, size = 1): void {
  within(p.art, "bone", () => chain(p, [[x, y, 1.6 * size], [x + direction * 3 * size, y - 3 * size, 1.2 * size], [x + direction * 3 * size, y - 7 * size, 0.4]], 0xd9c79c));
}

function spikes(p: CreaturePainter, points: readonly PixelPoint[], color: number, height: number, lean = 0): void {
  for (const { x, y } of points) p.art.polygon([{ x: x - 1.6, y }, { x: x + 1.8, y }, { x: x + lean, y: y - height }], color, p.ink);
}

function wing(p: CreaturePainter, side: -1 | 1, span: number, color: number): void {
  const { art, x, y, attack, ink } = p;
  const lift = attack * 5;
  const root = { x: x + side * 4, y: y - 21 }, wrist = { x: x + side * span * 0.55, y: y - 34 - lift };
  const tips = [{ x: x + side * span, y: y - 29 - lift }, { x: x + side * span * 0.98, y: y - 17 - lift * 0.5 }, { x: x + side * span * 0.66, y: y - 12 }];
  const dip = (a: PixelPoint, b: PixelPoint): PixelPoint => ({ x: (a.x + b.x) / 2 - side * 1.6, y: (a.y + b.y) / 2 - 1.8 });
  within(art, "cloth", () => art.polygon([root, wrist, tips[0]!, dip(tips[0]!, tips[1]!), tips[1]!, dip(tips[1]!, tips[2]!), tips[2]!, { x: root.x, y: root.y + 6 }], shade(color, 10), ink));
  for (const tip of tips) chain(p, [[wrist.x, wrist.y, 0.8], [tip.x, tip.y, 0.4]], shade(color, -26), false);
  chain(p, [[root.x, root.y, 1.5], [wrist.x, wrist.y, 1]], color);
  art.polygon([{ x: wrist.x - 1, y: wrist.y }, { x: wrist.x + 1, y: wrist.y }, { x: wrist.x + side, y: wrist.y - 4 }], BONE, ink);
}

export function paintSlime(p: CreaturePainter): void {
  const { art, palette: c, x, y, attack, ink } = p;
  const tall = 13 + attack * 5 - (p.blink ? 1 : 0), wide = 17 - attack * 2;
  art.volume(x, y - 1, wide + 3, 3, shade(c.primary, -16), ink);
  art.volume(x, y - tall * 0.62, wide, tall * 0.78, c.primary, ink);
  for (const [dx, dy, r] of [[-15, 0, 4], [14, 0, 4.5], [-5, 0.5, 5], [6, 0.4, 5]] as const) art.volume(x + dx, y + dy - 1.5, r, 2.4, c.primary, null);
  for (const [dx, dy, r] of [[9, -10, 1.6], [11, -5, 1], [4, -14, 1.2], [-12, -5, 1.1]] as const) {
    art.ellipse(x + dx, y + dy, r, r, getSculptTone(c.primary, 0.55));
    art.ellipse(x + dx + 0.3, y + dy + 0.3, r * 0.6, r * 0.6, getSculptTone(c.primary, 0.1));
  }
  eye(p, x - 8, y - tall * 0.78, 1, 0xfff3c0, 1.3);
  eye(p, x + 2, y - tall * 0.78, -1, 0xfff3c0, 1.3);
  const open = 2 + attack * 3;
  art.polygon([{ x: x - 11, y: y - 7 }, { x: x + 6, y: y - 7 }, { x: x + 3, y: y - 6 + open }, { x: x - 8, y: y - 6 + open }], getSculptTone(c.primary, -0.95), ink);
  teeth(art, x - 10, y - 7, 6, 2.6, 1, 2);
}

function weaponClub(p: CreaturePainter, hand: PixelPoint, angle: number, size: number): void {
  const tip = { x: hand.x + Math.cos(angle) * 15 * size, y: hand.y + Math.sin(angle) * 15 * size };
  within(p.art, "bark", () => {
    p.art.limb(hand.x - Math.cos(angle) * 3, hand.y - Math.sin(angle) * 3, tip.x, tip.y, 1.1 * size, 2.8 * size, WOOD, p.ink);
  });
  for (let i = 0; i < 4; i++) {
    const t = 0.6 + i * 0.13, side = i % 2 ? 1 : -1;
    const bx = hand.x + Math.cos(angle) * 15 * size * t, by = hand.y + Math.sin(angle) * 15 * size * t;
    p.art.limb(bx - Math.sin(angle) * 2 * side, by + Math.cos(angle) * 2 * side, bx - Math.sin(angle) * 4.4 * side * size, by + Math.cos(angle) * 4.4 * side * size, 0.9, 0.2, STEEL, p.ink);
  }
}

function weaponBlade(p: CreaturePainter, hand: PixelPoint, angle: number, length: number, color = STEEL): void {
  const at = (d: number, s: number): PixelPoint => ({ x: hand.x + Math.cos(angle) * d - Math.sin(angle) * s, y: hand.y + Math.sin(angle) * d + Math.cos(angle) * s });
  within(p.art, "metal", () => {
    p.art.polygon([at(1, -1.2), at(length * 0.7, -1.7), at(length, 0.6), at(length * 0.7, 1.4), at(1, 1.2)], color, p.ink);
    p.art.limb(at(1, -2.6).x, at(1, -2.6).y, at(1, 2.6).x, at(1, 2.6).y, 0.7, 0.7, GOLD, p.ink);
  });
}

function getArms(p: CreaturePainter, reach: number, shoulderY: number): { readonly lead: PixelPoint; readonly rear: PixelPoint; readonly angle: number } {
  const { x, attack, casting } = p;
  if (casting) return { lead: { x: x - reach - 3, y: shoulderY - 7 }, rear: { x: x + reach, y: shoulderY - 8 }, angle: -1.3 };
  if (attack === 1) return { lead: { x: Math.max(8, x - reach - 1), y: shoulderY + 6 }, rear: { x: x + reach, y: shoulderY + 6 }, angle: -2.55 };
  if (attack > 0) return { lead: { x: x - reach - 3, y: shoulderY - 5 }, rear: { x: x + reach, y: shoulderY + 5 }, angle: -1.2 };
  return { lead: { x: x - reach, y: shoulderY + 9 }, rear: { x: x + reach, y: shoulderY + 10 }, angle: -1.9 };
}

export function paintRaider(p: CreaturePainter, small: boolean): void {
  const { art, palette: c, x, y, ink } = p;
  const skin = c.primary, arms = getArms(p, small ? 10 : 12, y - 19);
  const hood = mixPixelColors(c.outline, 0x6b4a34, 0.6);
  within(art, "smooth", () => {
    chain(p, [[x + 8, y - 18, 2.6], [x + 12, y - 13, 2], [arms.rear.x, arms.rear.y, 1.7]], shade(skin, -18));
    for (const [side, tint] of [[1, -16], [-1, 0]] as const) {
      chain(p, [[x + side * 4, y - 10, 3], [x + side * 5.5, y - 5, 2.3], [x + side * 5, y - 2, 2]], shade(skin, tint));
      claws(p, x + side * 5 - 1.5, y, shade(skin, tint), 3.4);
    }
  });
  within(art, "bark", () => {
    art.polygon([{ x: x - 7, y: y - 21 }, { x: x + 8, y: y - 21 }, { x: x + 8, y: y - 8 }, { x: x + 4, y: y - 4 }, { x: x, y: y - 7 }, { x: x - 4, y: y - 4 }, { x: x - 7, y: y - 8 }], hood, ink);
    art.limb(x - 6, y - 19, x + 6, y - 10, 1, 1, 0xb98f5a, ink);
  });
  within(art, "metal", () => {
    art.limb(x - 7, y - 9.5, x + 7, y - 9.5, 1, 1, 0x5a4430, ink);
    art.volume(x - 0.5, y - 9.5, 1.5, 1.3, GOLD, ink);
    art.volume(x + 8, y - 20, 3.6, 3, 0x8b95a3, ink);
  });
  for (const side of [1, -1] as const) {
    art.polygon([{ x: x + side * 6, y: y - 31 }, { x: x + side * (small ? 19 : 14), y: y - (small ? 38 : 34) }, { x: x + side * 7, y: y - 25 }], shade(skin, side * -10), ink);
    art.polygon([{ x: x + side * 7, y: y - 30 }, { x: x + side * (small ? 15 : 11), y: y - (small ? 35 : 32.5) }, { x: x + side * 8, y: y - 27 }], getSculptTone(mixPixelColors(skin, 0xc4705c, 0.45), -0.1));
  }
  within(art, "smooth", () => {
    art.volume(x - 1, y - 28, 8.6, 7.4, skin, ink);
    art.volume(x - 4, y - 24, 6, 3.4, skin, null);
    art.volume(x - 6, y - 27, 2.4, 1.9, shade(skin, 12), ink);
  });
  eye(p, x - 5.5, y - 30, 1, 0xffd75e, 1.05);
  eye(p, x + 1.5, y - 30, -1, 0xffd75e, 1.05);
  art.rect(x - 8, y - 23.4, 9, 1, ink);
  teeth(art, x - 7.5, y - 22.8, 4, 2, small ? 1 : -1, 1.8);
  if (!small) within(art, "metal", () => art.polygon([{ x: x - 9, y: y - 32 }, { x: x - 1, y: y - 37 }, { x: x + 8, y: y - 32 }, { x: x + 7, y: y - 30.5 }, { x: x - 8, y: y - 30.5 }], 0x8b95a3, ink));
  weaponBlade(p, arms.lead, arms.angle, small ? 14 : 18);
  within(art, "smooth", () => {
    chain(p, [[x - 7, y - 18, 2.7], [(x - 7 + arms.lead.x) / 2 - 1.5, (y - 18 + arms.lead.y) / 2 + 1, 2.2], [arms.lead.x, arms.lead.y, 1.7]], skin);
    art.volume(arms.lead.x, arms.lead.y, 2, 2, shade(skin, 10), ink);
  });
}

export function paintColossus(p: CreaturePainter): void {
  const { art, palette: c, x, y, ink } = p;
  const skin = c.primary, arms = getArms(p, 17, y - 23);
  chain(p, [[x + 12, y - 24, 5], [x + 17, y - 16, 4], [arms.rear.x + 1, arms.rear.y, 3.6]], shade(skin, -20));
  art.volume(arms.rear.x + 1, arms.rear.y + 1, 4, 3.6, shade(skin, -8), ink);
  for (const [side, tint] of [[1, -18], [-1, 0]] as const) {
    chain(p, [[x + side * 6, y - 11, 5], [x + side * 8, y - 4, 4]], shade(skin, tint));
    claws(p, x + side * 8 - 1, y, shade(skin, tint), 5.2);
  }
  art.volume(x + 1, y - 18, 13, 11.5, skin, ink);
  art.volume(x - 1, y - 13, 9, 7, shade(skin, 20), null);
  within(art, "smooth", () => {
    for (const side of [-1, 1]) art.line(x - 1 + side * 1.2, y - 22, x - 1 + side * 7, y - 20.5, getSculptTone(skin, -0.5));
    art.pixel(x - 1, y - 11, getSculptTone(skin, -0.6));
  });
  within(art, "fur", () => {
    art.polygon([{ x: x - 11, y: y - 10 }, { x: x + 12, y: y - 10 }, { x: x + 9, y: y - 3 }, { x: x + 4, y: y - 5 }, { x: x, y: y - 1 }, { x: x - 4, y: y - 5 }, { x: x - 9, y: y - 3 }], 0x6d4c33, ink);
    art.limb(x + 11, y - 27, x - 9, y - 12, 1.5, 1.5, 0x7a5537, ink);
  });
  within(art, "metal", () => {
    art.volume(x - 1, y - 9.5, 2.6, 2, c.detail, ink);
    art.volume(x + 12, y - 26, 5, 4, 0x767f8d, ink);
    spikes(p, [{ x: x + 10, y: y - 29 }, { x: x + 14.5, y: y - 28 }], STEEL, 5, 1);
  });
  horn(p, x - 7, y - 33, -1, 0.95);
  horn(p, x + 6, y - 33, 1, 0.95);
  art.volume(x - 1, y - 29, 8, 7, skin, ink);
  art.volume(x - 3, y - 25, 6.6, 3.8, shade(skin, 14), ink);
  eye(p, x - 5, y - 31, 1, 0xffb84a, 1.1);
  eye(p, x + 2.5, y - 31, -1, 0xffb84a, 1.1);
  art.rect(x - 8, y - 25, 10, p.attack ? 2.4 : 1.1, ink);
  for (const dx of [-7.5, 0]) art.polygon([{ x: x + dx, y: y - 24 }, { x: x + dx + 2, y: y - 24 }, { x: x + dx + 0.6, y: y - 28 }], BONE, ink);
  weaponClub(p, arms.lead, arms.angle, 1.1);
  chain(p, [[x - 11, y - 24, 5], [(x - 13 + arms.lead.x) / 2 - 2, (y - 24 + arms.lead.y) / 2 + 1, 4.2], [arms.lead.x, arms.lead.y, 3.4]], shade(skin, 6));
  art.volume(arms.lead.x, arms.lead.y, 3.8, 3.4, shade(skin, 14), ink);
}

export function paintSkeleton(p: CreaturePainter): void {
  const { art, x, y, palette: c, ink } = p;
  const bone = mixPixelColors(BONE, c.primary, 0.32), arms = getArms(p, 11, y - 21);
  const dark = getSculptTone(bone, -0.7);
  within(art, "cloth", () => art.polygon([{ x: x - 6, y: y - 25 }, { x: x + 9, y: y - 25 }, { x: x + 15, y: y - 5 }, { x: x + 11, y: y - 8 }, { x: x + 8, y: y - 3 }, { x: x + 4, y: y - 8 }, { x: x, y: y - 6 }], mixPixelColors(c.outline, 0x4a2b52, 0.55), ink));
  chain(p, [[x + 7, y - 22, 1.5], [x + 11, y - 17, 1], [arms.rear.x, arms.rear.y, 1]], shade(bone, -26));
  for (const [side, tint] of [[1, -24], [-1, 0]] as const) {
    chain(p, [[x + side * 3, y - 10, 1.7], [x + side * 5, y - 6, 1.1], [x + side * 4.5, y - 1.5, 1.3]], shade(bone, tint));
    art.limb(x + side * 4.5 - 3, y - 0.6, x + side * 4.5 + 1, y - 0.6, 1.1, 1.1, shade(bone, tint), ink);
  }
  art.limb(x, y - 23, x, y - 11, 1.2, 1.4, bone, ink);
  for (let row = 0; row < 4; row++) {
    const half = 6.6 - row * 0.9, top = y - 22 + row * 2.8;
    chain(p, [[x - half, top + 1.6, 0.8], [x - 1, top, 0.9], [x + half, top + 1.6, 0.8]], bone);
  }
  art.polygon([{ x: x - 5, y: y - 11 }, { x: x + 5, y: y - 11 }, { x: x + 3, y: y - 7 }, { x: x, y: y - 9 }, { x: x - 3, y: y - 7 }], bone, ink);
  art.volume(x - 1, y - 31, 7, 6.6, bone, ink);
  art.polygon([{ x: x - 6, y: y - 27 }, { x: x + 3, y: y - 27 }, { x: x + 2, y: y - 22.5 }, { x: x - 5, y: y - 22.5 }], bone, ink);
  for (const dx of [-4, 1.8]) {
    art.ellipse(x + dx, y - 30.5, 2, 2, ink);
    if (!p.blink) art.ellipse(x + dx - 0.2, y - 30.4, 0.9, 0.9, c.detail === c.primary ? 0xff7a4a : c.detail);
  }
  art.polygon([{ x: x - 2, y: y - 27.5 }, { x: x, y: y - 27.5 }, { x: x - 1, y: y - 29.4 }], dark);
  for (let i = 0; i < 4; i++) art.rect(x - 4.6 + i * 2, y - 25.4, 0.7, 2.6, dark);
  art.line(x + 1, y - 37, x + 3, y - 33.5, dark, 0.6);
  within(art, "metal", () => art.volume(x + 7, y - 23, 3, 2.4, 0x6f7885, ink));
  weaponBlade(p, arms.lead, arms.angle, 19, 0xc7ccc4);
  chain(p, [[x - 6, y - 21, 1.6], [(x - 6 + arms.lead.x) / 2 - 2, (y - 21 + arms.lead.y) / 2 + 1, 1.1], [arms.lead.x, arms.lead.y, 1.1]], bone);
  art.volume(arms.lead.x, arms.lead.y, 1.6, 1.5, bone, ink);
}

export function paintWolf(p: CreaturePainter): void {
  const { art, palette: c, x, y, attack, ink } = p;
  const fur = c.primary, back = shade(fur, -22), stretch = attack * 4;
  chain(p, [[x + 13, y - 15, 2], [x + 19, y - 18, 3], [x + 22, y - 24, 1]], c.secondary);
  for (const [hip, foot, tint] of [[10, 13 + stretch, -26], [-5, -5 - stretch, -26], [13, 10 + stretch, 0], [-9, -11 - stretch, 0]] as const) {
    const lift = attack && hip < 0 ? 3 * attack : 0;
    chain(p, [[x + hip, y - 12, 3.6], [x + hip + (hip > 0 ? 2.5 : -1), y - 6 - lift, 2], [x + foot, y - 1.6 - lift, 1.5]], shade(fur, tint));
    claws(p, x + foot - 1, y - lift, shade(fur, tint + 8), 2.8);
  }
  art.volume(x + 7, y - 14, 9, 6, fur, ink);
  art.volume(x - 3, y - 15, 10, 7.6, fur, ink);
  art.volume(x + 4, y - 14, 8, 5.4, fur, null);
  spikes(p, [-10, -6, -2, 2, 6, 10].map((dx) => ({ x: x + dx, y: y - 19 + Math.abs(dx) * 0.15 })), back, 4.5, 3);
  const hx = x - 13 - attack * 2, hy = y - 22 + attack * 2;
  art.volume(x - 9, y - 18, 7, 7.4, shade(fur, 10), ink);
  for (const [dx, tint] of [[4, -20], [-1, 0]] as const) art.polygon([{ x: hx + dx - 2, y: hy - 4 }, { x: hx + dx + 3, y: hy - 4 }, { x: hx + dx + 2.5, y: hy - 11 }], shade(fur, tint), ink);
  art.volume(hx, hy, 6, 5.4, fur, ink);
  const jaw = attack * 2.4;
  art.polygon([{ x: hx - 3, y: hy + 1.5 + jaw }, { x: hx - 10, y: hy + 3 + jaw }, { x: hx - 3, y: hy + 5 + jaw }], shade(fur, -10), ink);
  if (attack) art.polygon([{ x: hx - 2, y: hy + 1 }, { x: hx - 9, y: hy + 2 }, { x: hx - 3, y: hy + 3 + jaw }], 0x8e2f3a);
  art.polygon([{ x: hx - 1, y: hy - 3 }, { x: hx - 10, y: hy - 0.5 }, { x: hx - 10, y: hy + 2 }, { x: hx - 1, y: hy + 3 }], shade(fur, 16), ink);
  art.volume(hx - 9.6, hy - 0.2, 1.2, 1, 0x231c22, null);
  teeth(art, hx - 9, hy + 2, 4, 1.9, 1, 1.9);
  eye(p, hx - 1.6, hy - 1.6, 1, 0xffcf4a, 0.95);
}

export function paintDrake(p: CreaturePainter, winged: boolean): void {
  const { art, palette: c, x, y, attack, ink } = p;
  const hide = c.primary, belly = mixPixelColors(c.secondary, 0xf0d8a0, 0.35);
  if (winged) wing(p, 1, 22, shade(hide, -24));
  chain(p, [[x + 7, y - 7, 5], [x + 14, y - 3.5, 3.6], [x + 19, y - 4, 2.2], [x + 22, y - 9, 0.8]], shade(hide, -8));
  art.polygon([{ x: x + 20, y: y - 8 }, { x: x + 23.4, y: y - 9 }, { x: x + 22, y: y - 14 }], c.detail, ink);
  for (const [dx, tint] of [[6, -20], [-5, 0]] as const) {
    chain(p, [[x + dx, y - 9, 4.6], [x + dx + 2, y - 4.5, 3], [x + dx, y - 2, 2.4]], shade(hide, tint));
    claws(p, x + dx - 1.5, y, shade(hide, tint), 4.2);
  }
  art.volume(x + 1, y - 15, 10, 11, hide, ink);
  const hx = x - 7 - attack * 3, hy = y - 30 + attack * 3;
  chain(p, [[x, y - 21, 6], [x - 1, y - 27, 4.6], [hx + 4, hy, 4]], hide);
  within(art, "smooth", () => {
    art.volume(x - 3, y - 13, 5.6, 8.4, belly, null);
    for (let row = 0; row < 5; row++) art.line(x - 7.5 + row * 0.2, y - 18 + row * 2.6, x + 1.5, y - 17.6 + row * 2.6, getSculptTone(belly, -0.42), 0.6);
  });
  spikes(p, [[5, -29], [8, -25], [10, -20], [11, -15], [13, -9]].map(([dx, dy]) => ({ x: x + dx!, y: y + dy! })), c.detail, 4, 2.4);
  if (winged) wing(p, -1, 18, hide);
  chain(p, [[x - 6, y - 18, 2.6], [x - 11, y - 14 - attack * 3, 1.9], [x - 13 - attack * 3, y - 14 - attack * 4, 1.5]], shade(hide, 8));
  horn(p, hx + 4, hy - 3, 1, 0.9);
  art.volume(hx + 1, hy, 5.6, 4.8, hide, ink);
  horn(p, hx + 2, hy - 4, 1, 0.9);
  const jaw = 1 + attack * 3.4;
  art.polygon([{ x: hx + 1, y: hy + 2 }, { x: hx - 9, y: hy + 2 + jaw }, { x: hx - 7, y: hy + 4 + jaw }, { x: hx + 2, y: hy + 5 }], shade(hide, -14), ink);
  if (attack) art.polygon([{ x: hx, y: hy + 1 }, { x: hx - 8, y: hy + 1.5 }, { x: hx - 7, y: hy + 1.5 + jaw }, { x: hx + 1, y: hy + 3 }], mixPixelColors(c.detail, 0xff5a2e, 0.6));
  art.polygon([{ x: hx + 1, y: hy - 4 }, { x: hx - 5, y: hy - 2 }, { x: hx - 10, y: hy - 1.6 }, { x: hx - 10, y: hy + 1.8 }, { x: hx + 1, y: hy + 2.6 }], shade(hide, 12), ink);
  art.pixel(hx - 9, hy - 0.8, ink);
  teeth(art, hx - 9.4, hy + 1.8, 5, 1.8, 1, 1.7);
  eye(p, hx - 1, hy - 1.6, 1, 0xffe066, 1.05);
}

export function paintHydra(p: CreaturePainter, heads: 3 | 5): void {
  const { art, palette: c, x, y, attack, ink } = p;
  const hide = c.primary, belly = mixPixelColors(c.secondary, 0xe8d79a, 0.4);
  chain(p, [[x + 10, y - 7, 5], [x + 18, y - 5, 3], [x + 22, y - 11, 0.9]], shade(hide, -14));
  for (const [dx, tint] of [[12, -22], [-6, 0]] as const) {
    chain(p, [[x + dx, y - 8, 4.4], [x + dx - 1, y - 3, 3]], shade(hide, tint));
    claws(p, x + dx - 2, y, shade(hide, tint), 4.4);
  }
  art.volume(x + 3, y - 10, 14, 8, hide, ink);
  within(art, "smooth", () => art.volume(x - 3, y - 8, 7, 5, belly, null));
  const spread = heads === 5 ? [16, 8, -16, 0, -8] : [11, -11, 0];
  for (const [index, offset] of spread.entries()) {
    const snap = attack * (index % 2 ? 4 : 2);
    const hx = x + offset * 0.98 - 1 - snap, hy = y - 33 + Math.abs(offset) * 0.42 + (index % 2) * 2 + snap * 0.7;
    const tint = shade(hide, offset > 4 ? -16 : offset === 0 ? 10 : 0);
    chain(p, [[x + 2 + offset * 0.42, y - 13, 3.8], [x + offset * 0.62 + 3, y - 20, 3], [hx + 3.5, hy + 6, 2.7], [hx + 2, hy, 2.6]], tint);
    spikes(p, [{ x: hx + 4.6, y: hy + 1 }, { x: hx + 5.6, y: hy + 5 }], c.detail, 3, 2);
    const jaw = 0.8 + attack * 2.2;
    art.polygon([{ x: hx + 2, y: hy + 1 }, { x: hx - 5, y: hy + 1.6 + jaw }, { x: hx - 4, y: hy + 3 + jaw }, { x: hx + 2, y: hy + 3.6 }], shade(tint, -16), ink);
    art.volume(hx + 1.4, hy - 0.6, 3.4, 3, tint, ink);
    art.polygon([{ x: hx + 1, y: hy - 2.6 }, { x: hx - 6, y: hy - 1 }, { x: hx - 6, y: hy + 1.2 }, { x: hx + 1, y: hy + 1.8 }], shade(tint, 12), ink);
    teeth(art, hx - 5.6, hy + 1.2, 3, 1.8, 1, 1.5);
    eye(p, hx + 0.4, hy - 1.4, 1, 0xffd15a, 0.75);
  }
}

export function paintKraken(p: CreaturePainter): void {
  const { art, palette: c, x, y, attack, ink } = p;
  const lift = attack * 6;
  for (let i = 7; i >= 0; i--) {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
    const reach = 9 + row * 3.6, rise = 4 + row * 7 + lift;
    const points: Chain = [[x + side * 4, y - 11, 3.4], [x + side * (reach + 1), y - 3 - row * 1.5, 2.9],
      [x + side * (reach + 5 - row), y - rise * 0.62 - 3, 2.2], [x + side * (reach + 3 - row * 1.6), y - rise - 5, 1.5], [x + side * (reach - 1 - row), y - rise - 7, 0.7]];
    chain(p, points, shade(c.primary, row === 3 ? -26 : row * -6 + 8));
    for (let k = 1; k < 4; k++) art.ellipse(points[k]![0] - side * 1.1, points[k]![1] + 0.4, 0.9, 0.8, getSculptTone(c.secondary, 0.5));
  }
  art.volume(x, y - 26, 11, 13, c.primary, ink);
  art.volume(x, y - 15, 9.4, 7.6, c.primary, null);
  for (const [dx, dy, r] of [[-5, -33, 1.8], [2, -36, 1.4], [5, -30, 2], [-2, -28, 1.2]] as const) art.ellipse(x + dx, y + dy, r, r * 0.8, getSculptTone(c.primary, 0.42));
  eye(p, x - 6, y - 19, 1, 0xffdf6e, 1.7);
  eye(p, x + 6, y - 19, -1, 0xffdf6e, 1.7);
  const open = 2 + attack * 3;
  art.volume(x, y - 10, 4.4, open + 1, getSculptTone(c.primary, -0.9), ink);
  art.polygon([{ x: x - 3, y: y - 11 - open * 0.4 }, { x: x + 3, y: y - 11 - open * 0.4 }, { x: x, y: y - 9 }], 0xd9b36a, ink);
  art.polygon([{ x: x - 2.4, y: y - 9 + open * 0.8 }, { x: x + 2.4, y: y - 9 + open * 0.8 }, { x: x, y: y - 10 + open * 0.2 }], 0xb98d4d, ink);
}

export function paintSpider(p: CreaturePainter): void {
  const { art, palette: c, x, y, attack, ink } = p;
  const legs = (side: -1 | 1, tint: number): void => {
    for (let i = 0; i < 4; i++) {
      const reach = side < 0 && i === 0 ? attack * 5 : 0;
      const knee = [x + side * (11 + i * 2.4), y - 24 + i * 4.4 - reach, 1.3] as const;
      chain(p, [[x + side * 3, y - 12 + i, 1.7], knee, [knee[0] + side * (4.5 - i * 0.6), y - (i === 0 ? 1 + reach * 1.6 : 0.4), 0.4]], shade(c.secondary, tint));
      art.volume(knee[0], knee[1], 1.5, 1.4, c.detail, ink);
    }
  };
  legs(1, -20);
  art.volume(x + 7, y - 17, 11, 9.4, c.primary, ink);
  within(art, "smooth", () => {
    for (let i = 0; i < 4; i++) art.polygon([{ x: x + 5 + i * 2.6 - 2, y: y - 23 + i * 3 }, { x: x + 5 + i * 2.6 + 2, y: y - 23 + i * 3 }, { x: x + 5 + i * 2.6, y: y - 20.4 + i * 3 }], c.detail);
  });
  art.volume(x - 5, y - 11, 7.4, 6, shade(c.primary, 10), ink);
  legs(-1, 4);
  for (const [dx, dy, r] of [[-9, -13, 1.5], [-5.5, -14, 1.5], [-11, -10.6, 0.9], [-7.6, -10.8, 1], [-4, -11.4, 0.9], [-8, -16, 0.8]] as const) {
    if (p.blink) art.rect(x + dx - r, y + dy, r * 2, 0.6, ink);
    else {
      art.ellipse(x + dx, y + dy, r + 0.5, r + 0.5, ink);
      art.ellipse(x + dx, y + dy, r, r, 0xff5b4a);
      art.pixel(x + dx - 0.5, y + dy - 0.6, 0xffe1c8);
    }
  }
  for (const dx of [-9.5, -5.5]) chain(p, [[x + dx, y - 7, 1.5], [x + dx - 0.6, y - 4 + attack, 1.1], [x + dx + 1, y - 1.4 + attack, 0.3]], BONE);
}

export function paintConstruct(p: CreaturePainter): void {
  const { art, palette: c, x, y, attack, casting, ink } = p;
  const rock = c.primary, glow = mixPixelColors(c.detail, 0x7ff4ff, 0.4);
  const block = (cx: number, cy: number, w: number, h: number, tint: number): void => art.polygon([
    { x: cx - w, y: cy - h + 1.5 }, { x: cx - w + 2, y: cy - h }, { x: cx + w - 1.5, y: cy - h }, { x: cx + w, y: cy - h + 2 },
    { x: cx + w - 0.6, y: cy + h - 1 }, { x: cx + w - 2, y: cy + h }, { x: cx - w + 1, y: cy + h }, { x: cx - w, y: cy + h - 2 }], shade(rock, tint), ink);
  const raise = casting ? 12 : attack * 9;
  block(x + 16, y - 21, 4.6, 5, -22);
  block(x + 17, y - 11 - (casting ? 12 : 0), 5, 5, -14);
  block(x + 7, y - 4, 4.8, 4.6, -20);
  block(x - 7, y - 4, 4.8, 4.6, 0);
  art.polygon([{ x: x - 12, y: y - 28 }, { x: x + 12, y: y - 28 }, { x: x + 14, y: y - 20 }, { x: x + 8, y: y - 8 }, { x: x - 8, y: y - 8 }, { x: x - 14, y: y - 20 }], rock, ink);
  block(x - 1, y - 33, 6, 5, 12);
  within(art, "smooth", () => {
    for (const [ax, ay, bx, by] of [[-1, -19, -8, -25], [-1, -19, 7, -24], [-1, -19, -5, -10], [-1, -19, 6, -11], [-8, -25, -10, -21]] as const) art.line(x + ax, y + ay, x + bx, y + by, getSculptTone(glow, -0.15), 0.8);
    art.volume(x - 1, y - 19, 4, 4.4, glow, ink);
    art.volume(x - 1, y - 19, 2, 2.2, getSculptTone(glow, 0.8), null);
    art.rect(x - 6, y - 35, 10, p.blink ? 0.8 : 2.6, ink);
    if (!p.blink) for (const dx of [-5, 0]) art.rect(x + dx, y - 34.6, 3, 1.6, getSculptTone(glow, 0.45));
  });
  for (let i = 0; i < 6; i++) art.volume(x - 10 + i * 4.2, y - 28 - artNoise(i, 2) % 2, 2, 0.9, 0x6f9a54, null);
  block(x - 17 - attack * 2, y - 21 - raise * 0.4, 4.8, 5.2, 8);
  block(x - 18 - attack * 3, y - 11 - raise, 5.4, 5.2, 16);
}

export function paintSpectre(p: CreaturePainter): void {
  const { art, palette: c, x, y, attack, casting, ink } = p;
  const cloth = c.primary, glow = mixPixelColors(c.detail, 0xa8fff0, 0.45);
  const claw = (side: -1 | 1, reach: number, rise: number): void => {
    chain(p, [[x + side * 7, y - 23, 3.6], [x + side * (10 + reach * 0.4), y - 18 - rise * 0.6, 2.8], [x + side * (12 + reach), y - 17 - rise, 1.6]], shade(cloth, side > 0 ? -16 : 8));
    for (const [dx, dy] of [[4.4, 1.6], [4.8, -0.8], [3.4, -3]] as const) art.limb(x + side * (12 + reach), y - 17 - rise, x + side * (12 + reach + dx), y - 17 - rise + dy, 0.8, 0.2, BONE, ink);
  };
  claw(1, 1, casting ? 13 : 2);
  const hem = [16, 11, 8, 4, 0, -4, -8, -12, -15].map((dx, i) => ({ x: x + dx, y: y - (i % 2 ? 6 : 0) + (i === 0 || i === 8 ? -3 : 0) }));
  art.polygon([{ x: x - 7, y: y - 28 }, { x: x + 7, y: y - 28 }, { x: x + 10, y: y - 18 }, ...hem, { x: x - 10, y: y - 18 }], cloth, ink);
  for (const [a, b] of [[-3, -8], [1, 1], [4, 9]] as const) art.line(x + a, y - 21, x + b, y - 6, getSculptTone(cloth, -0.6));
  art.polygon([{ x: x - 9, y: y - 22 }, { x: x - 9, y: y - 31 }, { x: x - 4, y: y - 37 }, { x: x + 4, y: y - 38.5 }, { x: x + 9, y: y - 32 }, { x: x + 9, y: y - 22 }, { x: x, y: y - 19 }], shade(cloth, 10), ink);
  within(art, "smooth", () => {
    art.ellipse(x - 1.5, y - 28.4, 6, 6.4, getSculptTone(cloth, -0.98));
    for (const dx of [-4, 1]) {
      if (p.blink) { art.rect(x + dx - 1, y - 29, 2.4, 0.7, glow); continue; }
      art.ellipse(x + dx, y - 29.2, 1.7, 1.3, glow);
      art.ellipse(x + dx, y - 29.2, 0.8, 0.7, 0xffffff);
    }
    art.rect(x - 3.4, y - 25, 3.6, 0.7 + attack * 1.6, getSculptTone(glow, -0.3));
    art.volume(x, y - 20.4, 1.6, 1.6, glow, ink);
  });
  claw(-1, 2 + attack * 3, casting ? 13 : 3 + attack * 5);
}

export function paintElemental(p: CreaturePainter): void {
  const { art, palette: c, x, y, attack, casting, ink } = p;
  const core = mixPixelColors(c.detail, 0xffffff, 0.35);
  const tongue = (cx: number, base: number, w: number, h: number, bend: number, tint: number): void => art.polygon([
    { x: cx - w, y: base }, { x: cx - w * 0.9 + bend * 0.3, y: base - h * 0.45 }, { x: cx + bend, y: base - h }, { x: cx + w * 0.7 + bend * 0.2, y: base - h * 0.5 }, { x: cx + w, y: base }], tint, ink);
  tongue(x - 9, y - 1, 4, 15, -4, shade(c.primary, -24));
  tongue(x + 10, y - 1, 4.4, 17, 4, shade(c.primary, -30));
  for (const side of [1, -1] as const) {
    const rise = casting ? 14 : side < 0 ? 3 + attack * 8 : 2;
    chain(p, [[x + side * 7, y - 20, 3.6], [x + side * 14, y - 15 - rise * 0.5, 2.8], [x + side * (16 + (side < 0 ? attack * 3 : 0)), y - 14 - rise, 3.4]], side > 0 ? shade(c.primary, -14) : c.primary);
    tongue(x + side * (16 + (side < 0 ? attack * 3 : 0)), y - 14 - rise, 2.4, 6, side, c.secondary);
  }
  art.polygon([{ x: x - 9, y: y - 25 }, { x: x + 9, y: y - 25 }, { x: x + 10, y: y - 15 }, { x: x + 6, y: y - 6 }, { x: x + 9, y }, { x: x - 8, y }, { x: x - 5, y: y - 6 }, { x: x - 10, y: y - 15 }], c.primary, ink);
  within(art, "smooth", () => {
    art.volume(x - 1, y - 16, 5, 7, mixPixelColors(c.primary, core, 0.55), null);
    art.volume(x - 1, y - 16, 2.6, 4, core, null);
  });
  for (const [dx, h, b] of [[-6, 9, -3], [5, 10, 3], [0, 13, 0.6]] as const) tongue(x + dx, y - 29, 3.8, h, b, dx === 0 ? c.secondary : shade(c.primary, 12));
  art.volume(x, y - 28, 7, 6, c.secondary, ink);
  eye(p, x - 4, y - 29, 1, core, 1.15);
  eye(p, x + 2.6, y - 29, -1, core, 1.15);
  art.rect(x - 4.4, y - 25, 6, 0.9 + attack * 1.6, ink);
}

export function paintFey(p: CreaturePainter): void {
  const { art, palette: c, x, y, attack, casting, ink } = p;
  const flap = attack * 4, skin = mixPixelColors(c.secondary, 0xf0cfae, 0.5);
  for (const side of [1, -1] as const) {
    const tint = side > 0 ? -14 : 8;
    art.polygon([{ x: x + side * 2, y: y - 22 }, { x: x + side * 10, y: y - 36 - flap }, { x: x + side * 19, y: y - 38 - flap }, { x: x + side * 21, y: y - 29 - flap }, { x: x + side * 14, y: y - 20 }], shade(c.secondary, tint), ink);
    art.polygon([{ x: x + side * 2, y: y - 20 }, { x: x + side * 14, y: y - 19 }, { x: x + side * 17, y: y - 11 + flap }, { x: x + side * 11, y: y - 7 + flap }, { x: x + side * 5, y: y - 13 }], shade(c.primary, tint + 26), ink);
    within(art, "smooth", () => {
      for (const [dx, dy, r] of [[16, -33, 2], [11, -28, 1.4], [13, -13, 1.6]] as const) art.volume(x + side * dx, y + dy - (dy < -20 ? flap : -flap), r, r, c.detail, ink);
      chain(p, [[x + side * 3, y - 21, 0.6], [x + side * 17, y - 35 - flap, 0.3]], getSculptTone(c.secondary, 0.7), false);
    });
  }
  for (const side of [1, -1]) chain(p, [[x + side * 1.6, y - 13, 1.8], [x + side * 2.6, y - 7, 1.2], [x + side * 2 - 1, y - 0.6, 0.6]], skin);
  within(art, "cloth", () => art.polygon([{ x: x - 3.6, y: y - 23 }, { x: x + 3.6, y: y - 23 }, { x: x + 3, y: y - 16 }, { x: x + 6.4, y: y - 8 }, { x: x + 3, y: y - 10 }, { x: x, y: y - 7 }, { x: x - 3, y: y - 10 }, { x: x - 6.4, y: y - 8 }, { x: x - 3, y: y - 16 }], c.primary, ink));
  const hand = casting ? { x: x - 9, y: y - 31 } : { x: x - 9 - attack * 3, y: y - 17 - attack * 6 };
  chain(p, [[x + 3, y - 21, 1.4], [x + 7, y - 17, 1.1], [x + 8, y - (casting ? 29 : 13), 0.9]], shade(skin, -12));
  chain(p, [[x - 3, y - 21, 1.5], [x - 6.4, y - 18, 1.1], [hand.x, hand.y, 1]], skin);
  art.volume(x, y - 29, 5.6, 5.4, skin, ink);
  within(art, "fur", () => art.polygon([{ x: x - 6, y: y - 28 }, { x: x - 5, y: y - 34 }, { x: x, y: y - 37 }, { x: x + 6, y: y - 34 }, { x: x + 8, y: y - 26 }, { x: x + 6, y: y - 22 }, { x: x + 4, y: y - 31 }, { x: x - 2, y: y - 32 }], shade(c.primary, -26), ink));
  for (const side of [-1, 1]) art.polygon([{ x: x + side * 5, y: y - 30 }, { x: x + side * 11, y: y - 33 }, { x: x + side * 5, y: y - 27 }], skin, ink);
  eye(p, x - 3, y - 28.6, 1, c.detail, 0.95);
  eye(p, x + 2, y - 28.6, -1, c.detail, 0.95);
  art.rect(x - 2, y - 25.4, 2.4, 0.6, 0x8b3f4a);
  art.volume(hand.x, hand.y, 1.8, 1.8, getSculptTone(c.detail, 0.5), ink);
}

export function paintFlora(p: CreaturePainter): void {
  const { art, palette: c, x, y, attack, casting, ink } = p;
  const bark = mixPixelColors(c.primary, WOOD, 0.55), leaf = c.secondary;
  for (const [dx, tint] of [[16, -24], [-15, -6], [9, -12], [-8, 0], [1, 6]] as const) chain(p, [[x + dx * 0.3, y - 8, 3.4], [x + dx * 0.75, y - 3, 2.4], [x + dx, y - 0.4, 0.9]], shade(bark, tint));
  art.polygon([{ x: x - 7, y: y - 28 }, { x: x + 8, y: y - 28 }, { x: x + 7, y: y - 16 }, { x: x + 10, y: y - 5 }, { x: x - 9, y: y - 5 }, { x: x - 7, y: y - 16 }], bark, ink);
  const arm = (side: -1 | 1, rise: number): void => {
    const hand = { x: x + side * (17 + (side < 0 ? attack * 3 : 0)), y: y - 15 - rise };
    chain(p, [[x + side * 7, y - 14, 3], [x + side * 13, y - 15 - rise * 0.4, 2.2], [hand.x, hand.y, 1.7]], shade(bark, side > 0 ? -16 : 8));
    for (const [dx, dy] of [[3, 3.6], [4.6, 0.6], [3, -3]] as const) art.limb(hand.x, hand.y, hand.x + side * dx, hand.y + dy, 1, 0.2, shade(bark, 14), ink);
  };
  arm(1, casting ? 15 : 0);
  within(art, "fur", () => {
    for (const [dx, dy, r, tint] of [[-14, -30, 5, -18], [14, -31, 5.4, -26], [-7, -35, 6, -6], [8, -36, 5.6, -10], [0, -34, 7, 6], [-3, -37, 4, 18]] as const) art.volume(x + dx, Math.max(6, y + dy), r, r * 0.86, shade(leaf, tint), ink);
  });
  within(art, "smooth", () => {
    for (let i = 0; i < 7; i++) art.volume(x - 14 + i * 4.7, y - 30 - artNoise(i, 4) % 6, 1.1, 1.1, i % 2 ? c.detail : 0xe98a7a, ink);
  });
  eye(p, x - 4, y - 21, 1, 0xffc94f, 1.25);
  eye(p, x + 3.4, y - 21, -1, 0xffc94f, 1.25);
  const open = 1.6 + attack * 2.4;
  art.polygon([{ x: x - 5, y: y - 15 }, { x: x - 2, y: y - 16 }, { x: x + 1, y: y - 15 }, { x: x + 5, y: y - 16 }, { x: x + 3, y: y - 14 + open }, { x: x - 3, y: y - 14 + open }], ink);
  arm(-1, casting ? 15 : attack * 9);
}

export function paintMimic(p: CreaturePainter): void {
  const { art, palette: c, x, y, attack, ink } = p;
  const wood = mixPixelColors(c.primary, WOOD, 0.35), gape = 5 + attack * 6;
  const lid = y - 16 - gape;
  art.polygon([{ x: x - 15, y: y - 15 }, { x: x + 16, y: y - 15 }, { x: x + 16, y: lid + 2 }, { x: x - 15, y: lid + 2 }], 0x3a1220, ink);
  within(art, "smooth", () => {
    for (const dx of [-7, 7]) { art.volume(x + dx, lid + 5, 2.6, 2.6, 0xfff0c2, ink); if (!p.blink) art.volume(x + dx - 0.8, lid + 5, 1, 1.8, 0xb3282d, null); }
    chain(p, [[x + 2, y - 13, 3.4], [x - 6, y - 10, 3.2], [x - 11 - attack * 5, y - 5, 2.6], [x - 14 - attack * 6, y - 3 - attack * 3, 1]], 0xc6506a);
  });
  art.polygon([{ x: x - 16, y: y - 14 }, { x: x + 17, y: y - 14 }, { x: x + 16, y }, { x: x - 15, y }], wood, ink);
  for (let row = 1; row < 3; row++) art.line(x - 14, y - 14 + row * 4.6, x + 15, y - 14 + row * 4.6, getSculptTone(wood, -0.6), 0.6);
  art.polygon([{ x: x - 16, y: lid + 3 }, { x: x - 15, y: lid - 3 }, { x: x - 11, y: lid - 7 }, { x: x + 12, y: lid - 7 }, { x: x + 16, y: lid - 3 }, { x: x + 17, y: lid + 3 }], shade(wood, 12), ink);
  within(art, "metal", () => {
    for (const dx of [-11, 11]) {
      art.polygon([{ x: x + dx - 1.4, y: y - 14 }, { x: x + dx + 1.8, y: y - 14 }, { x: x + dx + 1.8, y }, { x: x + dx - 1.4, y }], GOLD, ink);
      art.polygon([{ x: x + dx - 1.4, y: lid - 7 }, { x: x + dx + 1.8, y: lid - 7 }, { x: x + dx + 1.8, y: lid + 3 }, { x: x + dx - 1.4, y: lid + 3 }], GOLD, ink);
    }
    art.limb(x - 15, y - 13.6, x + 16, y - 13.6, 1, 1, GOLD, ink);
    art.limb(x - 15, lid + 2.4, x + 16, lid + 2.4, 1, 1, GOLD, ink);
    art.volume(x, y - 9, 2.4, 2.8, 0xf2d27a, ink);
    art.rect(x - 0.4, y - 10, 1, 2.4, ink);
  });
  teeth(art, x - 14, lid + 3.4, 10, 3, 1, 3.6);
  teeth(art, x - 14, y - 14.4, 10, 3, -1, 3);
  for (const dx of [-12, 12]) claws(p, x + dx, y + 1, shade(wood, -14), 3.4);
}

export function paintCrown(p: CreaturePainter, x: number, y: number): void {
  const { art, palette: c, ink } = p;
  within(art, "metal", () => {
    art.polygon([{ x: x - 6, y }, { x: x - 7, y: y - 6 }, { x: x - 3.4, y: y - 3 }, { x, y: y - 7.5 }, { x: x + 3.4, y: y - 3 }, { x: x + 7, y: y - 6 }, { x: x + 6, y }], GOLD, ink);
    for (const dx of [-3.6, 0, 3.6]) art.volume(x + dx, y - 1.4, 0.9, 0.9, dx === 0 ? 0xe04a5a : mixPixelColors(c.detail, 0x5ad2ff, 0.5), ink);
  });
}
