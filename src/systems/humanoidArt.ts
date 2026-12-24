import type { HeroFacing, HeroPose, HeroVisualDescriptor } from "./heroVisuals";
import type { WeaponSpriteType } from "../data/items";
import type { PlayerClass } from "./classes";
import { drawHead } from "./humanoidHead";
import { drawHeldShield, drawHeldWeapon } from "./humanoidGear";
import { type PixelPoint, type PixelSurface, shadePixelColor as shade } from "./pixelArt";
import { getSculptTone, layDown, SculptSurface } from "./sculptArt";
import type { AppearanceAccessory, BodyBuild } from "./appearance";

/** Real pixels per figure; the density keeps its place on the map at 32 by 40. */
export const CHARACTER_ART_WIDTH = 64;
export const CHARACTER_ART_HEIGHT = 80;
export const CHARACTER_ART_DENSITY = 2;
export type CharacterArtPose = HeroPose | "ready" | "strike" | "cast" | "hurt" | "fallen" | "blink";

export interface HumanoidArtOptions {
  readonly bodyColor: number;
  readonly skinColor: number;
  readonly legColor: number;
  readonly hairColor: number;
  readonly hairStyle: number;
  readonly clothingStyle: PlayerClass["clothingStyle"];
  readonly classId?: string;
  readonly weapon?: WeaponSpriteType;
  readonly shield?: boolean;
  readonly facing?: HeroFacing;
  readonly pose?: CharacterArtPose;
  readonly broad?: boolean;
  readonly bodyBuild?: BodyBuild;
  readonly eyeColor?: number;
  readonly facialHair?: number;
  readonly accentColor?: number;
  readonly accessory?: AppearanceAccessory;
  readonly headwear?: boolean;
}

interface HeldGear { readonly family: string; readonly primary: number; readonly accent: number }
interface Outfit {
  readonly main?: HeldGear;
  readonly off?: HeldGear;
  readonly shield?: HeldGear;
  readonly cloak?: HeldGear;
  readonly armor?: HeldGear;
}

const INK = 0x1c1a2b;

/** Joints of one pose. The far hand is on the left of the picture, the near one holds the weapon. */
interface Rig {
  readonly lean: number;
  readonly drop: number;
  readonly farFoot: PixelPoint;
  readonly nearFoot: PixelPoint;
  readonly farHand: PixelPoint;
  readonly nearHand: PixelPoint;
  readonly weaponAngle: number;
  readonly eyesShut: boolean;
}

const FLOOR = 75;

function getRig(pose: CharacterArtPose, side: boolean): Rig {
  const rest: Rig = {
    lean: 0, drop: 0, farFoot: { x: 25, y: FLOOR }, nearFoot: { x: side ? 38 : 39, y: FLOOR },
    farHand: { x: side ? 21 : 17, y: 53 }, nearHand: { x: side ? 45 : 47, y: 52 }, weaponAngle: -1.15, eyesShut: false,
  };
  switch (pose) {
    case "standard": return rest;
    case "blink": return { ...rest, drop: 1, eyesShut: true };
    case "strideLeft": return side
      ? { ...rest, drop: 1, farFoot: { x: 21, y: FLOOR - 3 }, nearFoot: { x: 43, y: FLOOR }, farHand: { x: 29, y: 53 }, nearHand: { x: 40, y: 52 } }
      : { ...rest, farFoot: { x: 25, y: FLOOR - 5 }, farHand: { x: 18, y: 50 }, nearHand: { x: 46, y: 55 } };
    case "strideRight": return side
      ? { ...rest, drop: 1, farFoot: { x: 40, y: FLOOR }, nearFoot: { x: 25, y: FLOOR - 3 }, farHand: { x: 17, y: 51 }, nearHand: { x: 48, y: 51 } }
      : { ...rest, nearFoot: { x: 39, y: FLOOR - 5 }, farHand: { x: 18, y: 55 }, nearHand: { x: 46, y: 50 } };
    case "mounted": return { ...rest, farFoot: { x: 21, y: 68 }, nearFoot: { x: 43, y: 68 } };
    case "ready": return {
      ...rest, lean: -2, drop: 3, farFoot: { x: 20, y: FLOOR }, nearFoot: { x: 42, y: FLOOR },
      farHand: { x: 22, y: 47 }, nearHand: { x: 45, y: 43 }, weaponAngle: -1.75,
    };
    case "strike": return {
      ...rest, lean: 4, drop: 4, farFoot: { x: 17, y: FLOOR }, nearFoot: { x: 46, y: FLOOR },
      farHand: { x: 18, y: 49 }, nearHand: { x: 45, y: 47 }, weaponAngle: -0.42,
    };
    case "cast": return {
      ...rest, lean: 0, drop: -1, farHand: { x: 14, y: 30 }, nearHand: { x: 50, y: 30 }, weaponAngle: -1.45,
    };
    case "hurt":
    case "fallen": return {
      ...rest, lean: -4, drop: 3, farFoot: { x: 22, y: FLOOR }, nearFoot: { x: 41, y: FLOOR },
      farHand: { x: 16, y: 44 }, nearHand: { x: 47, y: 46 }, weaponAngle: -0.7, eyesShut: true,
    };
  }
}

/** An elbow that bends outward, so sleeves read as arms rather than sticks. */
function bend(from: PixelPoint, to: PixelPoint, outward: number): PixelPoint {
  return { x: (from.x + to.x) / 2 + outward, y: (from.y + to.y) / 2 + 1 };
}

function drawLeg(art: SculptSurface, hip: PixelPoint, foot: PixelPoint, color: number, heavy: boolean, back: boolean, side: boolean): void {
  const knee = { x: (hip.x + foot.x) / 2 + (side ? 1.5 : 0), y: (hip.y + foot.y) / 2 };
  art.material = "cloth";
  art.limb(hip.x, hip.y, knee.x, knee.y, 4.4, 3.5, back ? shade(color, -16) : color, INK);
  art.limb(knee.x, knee.y, foot.x, foot.y - 4, 3.4, 2.8, back ? shade(color, -16) : color, INK);
  const boot = heavy ? 0x7d8794 : 0x5b4331;
  art.material = heavy ? "metal" : "smooth";
  art.limb(foot.x, foot.y - 9, foot.x, foot.y - 3, 3.4, 3.4, boot, INK);
  art.limb(foot.x - 1, foot.y - 1.4, foot.x + (side ? 3.5 : 1), foot.y - 1.4, 2.4, 2.2, shade(boot, -14), INK);
  art.limb(foot.x - 3, foot.y - 10, foot.x + 3, foot.y - 10, 1, 1, shade(boot, 34), null);
}

function drawArm(
  art: SculptSurface, shoulder: PixelPoint, hand: PixelPoint, outward: number, sleeve: number, skin: number, options: HumanoidArtOptions,
): void {
  const elbow = bend(shoulder, hand, outward);
  const bare = options.clothingStyle === "bare";
  const wide = options.clothingStyle === "robe" || options.clothingStyle === "vestment";
  art.material = bare ? "skin" : "cloth";
  art.limb(shoulder.x, shoulder.y + 1, elbow.x, elbow.y, 3.8, 3.1, bare ? skin : sleeve, INK);
  art.limb(elbow.x, elbow.y, hand.x, hand.y - 1, 3, wide ? 4.4 : 2.7, bare ? skin : sleeve, INK);
  if (!wide) {
    const heavy = options.clothingStyle === "heavy";
    art.material = heavy ? "metal" : "smooth";
    art.limb((elbow.x + hand.x) / 2, (elbow.y + hand.y) / 2, hand.x, hand.y - 2, 3.2, 3, heavy ? 0x9aa6b5 : 0x6b4f38, INK);
  }
  art.material = "skin";
  art.volume(hand.x, hand.y, 2.6, 2.6, skin, INK);
  art.material = "smooth";
}

function drawTorso(
  art: SculptSurface, chest: PixelPoint, hipY: number, half: number, options: HumanoidArtOptions, accent: number, armor: HeldGear | undefined, side: boolean,
): void {
  const { x, y } = chest;
  const { bodyColor: body, skinColor: skin, clothingStyle: style } = options;
  const front = options.facing !== "back";
  const turn = side ? 2 : 0;
  const waist = half - 3;
  const trunk: readonly PixelPoint[] = [
    { x: x - half, y: y - 1 }, { x: x - 4, y: y - 5 }, { x: x + 4, y: y - 5 }, { x: x + half, y: y - 1 },
    { x: x + half - 1, y: y + 8 }, { x: x + waist, y: hipY }, { x: x - waist, y: hipY }, { x: x - half + 1, y: y + 8 },
  ];
  art.material = style === "heavy" ? "metal" : style === "leather" ? "bark" : "cloth";
  art.polygon(trunk, style === "bare" ? skin : body, INK);
  art.material = "smooth";
  if (front) {
    const mid = x + turn;
    if (style === "heavy") {
      art.material = "metal";
      art.polygon([{ x: mid - 7, y: y - 1 }, { x: mid + 7, y: y - 1 }, { x: mid + 6, y: y + 8 }, { x: mid, y: y + 12 }, { x: mid - 6, y: y + 8 }], shade(body, 38), shade(body, -48));
      art.limb(mid, y, mid, y + 10, 0.8, 0.8, accent, null);
      art.volume(mid, y + 3, 2, 2, accent, INK);
      for (let row = 0; row < 2; row++) art.line(x - waist, hipY - 4 + row * 3, x + waist, hipY - 4 + row * 3, shade(body, -40));
    } else if (style === "vestment") {
      art.polygon([{ x: mid - 4, y: y - 4 }, { x: mid + 4, y: y - 4 }, { x: mid + 4, y: hipY }, { x: mid - 4, y: hipY }], 0xf0e4bd, shade(accent, -60));
      art.limb(mid, y + 2, mid, y + 10, 0.9, 0.9, accent, null);
      art.limb(mid - 2, y + 5, mid + 2, y + 5, 0.9, 0.9, accent, null);
    } else if (style === "bare") {
      art.line(mid - 5, y + 5, mid - 1, y + 6, getSculptTone(skin, -0.45));
      art.line(mid + 1, y + 6, mid + 5, y + 5, getSculptTone(skin, -0.45));
      art.line(mid, y + 7, mid, hipY - 3, getSculptTone(skin, -0.35));
      art.material = "fur";
      art.limb(x - half + 1, y - 1, x + waist, hipY - 2, 1.8, 1.8, 0x7a5a3c, INK);
    } else if (style === "leather") {
      art.limb(x - half + 2, y, x + waist, hipY - 2, 1.4, 1.4, 0xcaa56b, INK);
      art.volume(mid, y + 6, 1.8, 1.8, accent, INK);
      art.line(mid + 3, y - 2, mid + 3, hipY - 3, shade(body, -46));
    } else if (style === "wrap") {
      art.polygon([{ x: mid - 3, y: y - 4 }, { x: mid + 3, y: y - 4 }, { x: mid, y: y + 5 }], skin, shade(body, -50));
      art.limb(mid - 4, y - 4, mid + 5, hipY - 3, 1.2, 1.2, shade(body, 62), null);
      art.limb(mid + 4, y - 4, mid - 1, y + 4, 1.2, 1.2, shade(body, 62), null);
    } else {
      art.limb(mid, y - 3, mid, hipY, 1.1, 1.1, accent, null);
      for (let row = 0; row < 3; row++) art.pixel(mid, y + row * 5, 0xfff3c4);
      art.polygon([{ x: mid - 6, y: y - 5 }, { x: mid + 6, y: y - 5 }, { x: mid + 3, y: y }, { x: mid - 3, y: y }], shade(body, 46), INK);
    }
    if (armor) {
      art.material = armor.family === "mail" ? "scales" : "metal";
      art.polygon([{ x: mid - 7, y: y - 3 }, { x: mid + 7, y: y - 3 }, { x: mid + 7, y: y + 8 }, { x: mid, y: y + 13 }, { x: mid - 7, y: y + 8 }], armor.primary, shade(armor.primary, -70));
      art.limb(mid - 6, y - 2, mid + 6, y - 2, 0.8, 0.8, armor.accent, null);
      if (armor.family !== "mail") art.limb(mid, y, mid, y + 9, 0.8, 0.8, armor.accent, null);
    }
  }
  art.material = "smooth";
  art.limb(x - waist, hipY, x + waist, hipY, 1.9, 1.9, 0x6a4a31, INK);
  if (front) {
    art.volume(x + turn, hipY, 2.2, 1.8, accent, INK);
    art.volume(x - waist + 2, hipY + 3, 2.2, 2.4, 0x8a6442, INK);
  }
}

function drawSkirt(art: SculptSurface, x: number, hipY: number, half: number, rig: Rig, options: HumanoidArtOptions, accent: number): void {
  const hem = FLOOR - 7;
  const left = Math.min(x - half - 2, rig.farFoot.x - 5), right = Math.max(x + half + 2, rig.nearFoot.x + 5);
  art.material = "cloth";
  art.polygon([{ x: x - half + 3, y: hipY - 1 }, { x: x + half - 3, y: hipY - 1 }, { x: right, y: hem }, { x: x + 4, y: hem + 2 },
    { x: x - 3, y: hem }, { x: left, y: hem + 1 }], options.bodyColor, INK);
  for (const [offset, tone] of [[-0.55, -0.4], [-0.1, 0.28], [0.45, -0.45]] as const) {
    art.line(x + offset * 6, hipY + 3, x + offset * (right - left) / 1.5, hem - 2, getSculptTone(options.bodyColor, tone));
  }
  art.limb(left + 1, hem - 0.5, right - 1, hem - 1, 0.9, 0.9, accent, null);
  art.material = "smooth";
}

function drawCloak(art: SculptSurface, x: number, y: number, half: number, rig: Rig, gear: HeldGear, over: boolean): void {
  const sway = rig.lean * -1.2;
  art.material = gear.family === "pelt" ? "fur" : "cloth";
  art.polygon([{ x: x - half - 1, y: y - 3 }, { x: x + half + 1, y: y - 3 }, { x: x + half + 4 + sway, y: FLOOR - 6 },
    { x: x + 3 + sway, y: FLOOR - 3 }, { x: x - 4 + sway, y: FLOOR - 6 }, { x: x - half - 6 + sway, y: FLOOR - 4 }], gear.primary, INK);
  if (over) {
    for (const fold of [-0.5, 0, 0.5]) art.line(x + fold * half, y + 4, x + fold * (half + 8) + sway, FLOOR - 9, getSculptTone(gear.primary, -0.45));
  }
  art.limb(x - half, y - 2, x + half, y - 2, 1.4, 1.4, gear.accent, INK);
  art.material = "smooth";
}

function paintHumanoid(options: HumanoidArtOptions, outfit: Outfit): PixelSurface {
  const facing = options.facing ?? "front";
  const pose = options.pose ?? "standard";
  const side = facing === "side", back = facing === "back";
  const art = new SculptSurface(CHARACTER_ART_WIDTH, CHARACTER_ART_HEIGHT);
  const rig = getRig(pose, side);
  const accent = options.accentColor ?? 0xe5c781;
  const broad = options.bodyBuild === "broad" || options.broad;
  const half = (broad ? 12 : options.bodyBuild === "light" ? 9 : 10) - (side ? 1 : 0);
  const x = 32 + rig.lean, chest = { x, y: 38 + rig.drop }, hipY = 55 + rig.drop;
  const robed = ["robe", "vestment", "performer"].includes(options.clothingStyle) && pose !== "mounted";
  const heavy = options.clothingStyle === "heavy";
  const farShoulder = { x: x - half + 1, y: chest.y }, nearShoulder = { x: x + half - 1, y: chest.y };
  const sleeve = options.clothingStyle === "wrap" ? shade(options.bodyColor, 24) : options.bodyColor;
  const weapon = (gear: HeldGear, hand: PixelPoint, near: boolean): void => drawHeldWeapon(
    art, gear.family, hand, near ? rig.weaponAngle : -Math.PI - rig.weaponAngle, gear.primary, gear.accent, near,
  );

  if (outfit.cloak && !back) drawCloak(art, x, chest.y, half, rig, outfit.cloak, false);
  if (side || back) {
    drawArm(art, farShoulder, rig.farHand, -2, shade(sleeve, -14), options.skinColor, options);
    if (outfit.off) weapon(outfit.off, rig.farHand, false);
  }
  const legHip = hipY + 2;
  drawLeg(art, { x: x - 4, y: legHip }, rig.farFoot, options.legColor, heavy, true, side);
  drawLeg(art, { x: x + 4, y: legHip }, rig.nearFoot, options.legColor, heavy, false, side);
  drawTorso(art, chest, hipY, half, options, accent, outfit.armor, side);
  if (robed) drawSkirt(art, x, hipY, half, rig, options, accent);
  if (back && outfit.main) weapon(outfit.main, rig.nearHand, true);
  if (!side && !back) {
    drawArm(art, farShoulder, rig.farHand, -2.5, sleeve, options.skinColor, options);
    if (outfit.off) weapon(outfit.off, rig.farHand, false);
  }
  art.limb(x, chest.y - 6, x + (side ? 1 : 0), chest.y - 3, 3.2, 3.6, shade(options.skinColor, -18), INK);
  drawHead(art, { x: x + rig.lean * 0.4 + (side ? 2 : 0), y: 21 + rig.drop }, { ...options, facing, eyesShut: rig.eyesShut, hurt: pose === "hurt", accent });
  if (!back && outfit.main) weapon(outfit.main, rig.nearHand, true);
  drawArm(art, nearShoulder, rig.nearHand, 2, sleeve, options.skinColor, options);
  if (heavy || outfit.armor?.family === "plate") {
    art.material = "metal";
    for (const [shoulder, tint] of [[farShoulder, 22], [nearShoulder, 40]] as const) {
      art.volume(shoulder.x, shoulder.y, 5, 4, shade(outfit.armor?.primary ?? options.bodyColor, tint), INK);
      art.limb(shoulder.x - 4, shoulder.y + 3, shoulder.x + 4, shoulder.y + 3, 0.8, 0.8, accent, null);
    }
    art.material = "smooth";
  }
  if (outfit.cloak && back) drawCloak(art, x, chest.y, half, rig, outfit.cloak, true);
  if (outfit.shield && !back) drawHeldShield(art, { x: Math.max(10, rig.farHand.x), y: rig.farHand.y }, outfit.shield.primary, outfit.shield.accent);
  return pose === "fallen"
    ? layDown(art.surface, (px, py) => ({ x: 2 + py * 0.76, y: 54 + px * 0.34 })) : art.surface;
}

export function createHumanoidArt(options: HumanoidArtOptions): PixelSurface {
  return paintHumanoid(options, {
    main: options.weapon ? { family: options.weapon, primary: 0xc8d2dc, accent: 0xd6b065 } : undefined,
    shield: options.shield ? { family: "metalShield", primary: 0x7c8d9c, accent: 0xe4c98d } : undefined,
  });
}

export function createHeroArt(descriptor: HeroVisualDescriptor, facing: HeroFacing, pose: CharacterArtPose): PixelSurface {
  const { appearance } = descriptor;
  const gear = (slot: "back" | "body" | "mainHand" | "offHand" | "shield"): HeldGear | undefined => {
    const layer = descriptor.equipmentLayers.find((entry) => entry.slot === slot);
    return layer && { family: layer.family, primary: layer.primaryColor, accent: layer.accentColor };
  };
  return paintHumanoid({
    bodyColor: descriptor.bodyColor, legColor: descriptor.legColor,
    skinColor: appearance.skinColor, hairColor: appearance.hairColor,
    hairStyle: appearance.hairStyle, clothingStyle: descriptor.clothingStyle,
    classId: descriptor.classId, facing, pose, bodyBuild: descriptor.bodyBuild,
    eyeColor: appearance.eyeColor, facialHair: appearance.facialHair,
    accentColor: appearance.accentColor, accessory: appearance.accessory,
    headwear: appearance.headwear,
  }, { main: gear("mainHand"), off: gear("offHand"), shield: gear("shield"), cloak: gear("back"), armor: gear("body") });
}
