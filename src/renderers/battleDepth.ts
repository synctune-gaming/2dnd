import type { MonsterSize } from "../data/anatomy";

export const BATTLE_DEPTH = {
  farSky: -100,
  stars: -95,
  celestial: -90,
  rearWeather: -85,
  clouds: -80,
  distantScenery: -70,
  ground: -60,
  midgroundProps: -50,
  foregroundProps: -40,
  actorShadows: 0,
  backActors: 10,
  frontActors: 20,
  actionParticles: 30,
  frontWeather: 40,
  uiBackdrop: 100,
  ui: 110,
  uiOverlay: 120,
  inspection: 190,
} as const;

export type BattleBackdropLayerId =
  | "farSky"
  | "stars"
  | "celestial"
  | "rearWeather"
  | "clouds"
  | "distantScenery"
  | "ground"
  | "midgroundProps"
  | "foregroundProps"
  | "actorShadows";

export type BattleBiome =
  | "grass"
  | "forest"
  | "deep_forest"
  | "sand"
  | "tundra"
  | "swamp"
  | "volcanic"
  | "canyon"
  | "dungeon"
  | "city"
  | "sea";

export interface BattleBackdropLayout {
  readonly width: number;
  readonly height: number;
  readonly skyBottom: number;
  readonly horizonY: number;
  readonly groundTop: number;
  readonly actorBaseline: number;
}

export interface BattleBackdropInspection {
  readonly id: BattleBackdropLayerId;
  readonly depth: number;
  readonly bounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly childCount: number;
  readonly scrollFactorX: number;
  readonly scrollFactorY: number;
}

export const BATTLE_BACKDROP_LAYER_IDS: readonly BattleBackdropLayerId[] = [
  "farSky",
  "stars",
  "celestial",
  "rearWeather",
  "clouds",
  "distantScenery",
  "ground",
  "midgroundProps",
  "foregroundProps",
  "actorShadows",
];

export function normalizeBattleBiome(biome: string): BattleBiome {
  const normalized = biome.trim().toLowerCase();
  if (normalized.includes("deep") && normalized.includes("forest")) {
    return "deep_forest";
  }
  if (normalized.includes("forest")) return "forest";
  if (normalized.includes("sand") || normalized.includes("desert")) return "sand";
  if (
    normalized.includes("tundra")
    || normalized.includes("frost")
    || normalized.includes("snow")
  ) {
    return "tundra";
  }
  if (normalized.includes("swamp") || normalized.includes("marsh")) return "swamp";
  if (
    normalized.includes("volcan")
    || normalized.includes("forge")
    || normalized.includes("lava")
  ) {
    return "volcanic";
  }
  if (normalized.includes("canyon")) return "canyon";
  if (
    normalized.includes("dungeon")
    || normalized.includes("crypt")
    || normalized.includes("cavern")
  ) {
    return "dungeon";
  }
  if (
    normalized.includes("sea")
    || normalized.includes("ocean")
    || normalized.includes("water")
    || normalized.includes("island")
  ) {
    return "sea";
  }
  if (normalized.includes("city") || normalized.includes("town")) return "city";
  return "grass";
}

export function getBattleBackdropLayout(
  width: number,
  height: number,
): BattleBackdropLayout {
  return {
    width,
    height,
    skyBottom: height * 0.46,
    horizonY: height * 0.43,
    groundTop: height * 0.46,
    actorBaseline: height * 0.67,
  };
}

export function getBattleDepthOrder(): readonly number[] {
  return [
    BATTLE_DEPTH.farSky,
    BATTLE_DEPTH.stars,
    BATTLE_DEPTH.celestial,
    BATTLE_DEPTH.rearWeather,
    BATTLE_DEPTH.clouds,
    BATTLE_DEPTH.distantScenery,
    BATTLE_DEPTH.ground,
    BATTLE_DEPTH.midgroundProps,
    BATTLE_DEPTH.foregroundProps,
    BATTLE_DEPTH.actorShadows,
    BATTLE_DEPTH.backActors,
    BATTLE_DEPTH.frontActors,
    BATTLE_DEPTH.actionParticles,
    BATTLE_DEPTH.frontWeather,
    BATTLE_DEPTH.uiBackdrop,
    BATTLE_DEPTH.ui,
    BATTLE_DEPTH.uiOverlay,
    BATTLE_DEPTH.inspection,
  ];
}

/** Relative on-screen scale per canonical size class; bosses read one step larger. */
export const BATTLE_MONSTER_SIZE_SCALES: Readonly<Record<MonsterSize, number>> = {
  tiny: 0.85,
  small: 1.0,
  medium: 1.2,
  large: 1.4,
  huge: 1.6,
  gargantuan: 1.8,
};

/** Unscaled monster texture width (48 drawing units at double density). */
export const BATTLE_MONSTER_TEXTURE_WIDTH = 96;
/** Painted bodies occupy roughly this share of their padded texture width. */
const MONSTER_FOOTPRINT_SHARE = 0.68;
/** Enemy half of the stage, as fractions of the battlefield width. */
export interface BattleStageBounds {
  readonly left: number;
  readonly right: number;
}
export const DEFAULT_BATTLE_STAGE: BattleStageBounds = { left: 0.4, right: 0.97 };
const MIN_FORMATION_SCALE = 0.72;

export interface BattleFormationMember {
  readonly position: "front" | "back";
  readonly size?: MonsterSize;
  readonly isBoss: boolean;
}

export interface BattleFormationSlot {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

export function getBattleMonsterScale(size: MonsterSize | undefined, isBoss: boolean): number {
  const base = BATTLE_MONSTER_SIZE_SCALES[size ?? "medium"];
  return isBoss ? Math.max(base + 0.2, 1.6) : base;
}

/**
 * Formation depth changes the contact point within the ground, never into sky.
 * Size-aware staging: every row fits the enemy half of the stage without
 * overlapping footprints, and the back row sits higher and smaller for depth.
 */
export function getBattleFormation(
  layout: BattleBackdropLayout,
  members: readonly BattleFormationMember[],
  stage: BattleStageBounds = DEFAULT_BATTLE_STAGE,
): BattleFormationSlot[] {
  if (!(stage.left >= 0 && stage.left < stage.right && stage.right <= 1)) {
    throw new RangeError(`[battle] Invalid stage bounds ${stage.left}..${stage.right}.`);
  }
  const slots: BattleFormationSlot[] = new Array(members.length);
  const left = layout.width * stage.left;
  const right = layout.width * stage.right;
  for (const position of ["front", "back"] as const) {
    const indices = members.flatMap((member, index) => member.position === position ? [index] : []);
    if (indices.length === 0) continue;
    const perspective = position === "front" ? 1 : 0.92;
    const scales = indices.map((index) => getBattleMonsterScale(members[index]!.size, members[index]!.isBoss) * perspective);
    const gap = layout.width * 0.012;
    const footprint = (scale: number): number => BATTLE_MONSTER_TEXTURE_WIDTH * scale * MONSTER_FOOTPRINT_SHARE;
    const natural = scales.reduce((sum, scale) => sum + footprint(scale), 0) + gap * (indices.length - 1);
    const available = (right - left) * (position === "front" ? 1 : 0.9);
    const fit = Math.max(MIN_FORMATION_SCALE, Math.min(1, available / natural));
    const fitted = scales.map((scale) => scale * fit);
    const total = fitted.reduce((sum, scale) => sum + footprint(scale), 0) + gap * (indices.length - 1);
    const center = (left + right) / 2 + (position === "back" ? layout.width * 0.025 : 0);
    let cursor = Math.max(left, center - total / 2);
    const y = layout.groundTop + (layout.actorBaseline - layout.groundTop) * (position === "front" ? 1 : 0.35);
    indices.forEach((memberIndex, rowIndex) => {
      const width = footprint(fitted[rowIndex]!);
      slots[memberIndex] = { x: Math.round(cursor + width / 2), y, scale: Number(fitted[rowIndex]!.toFixed(3)) };
      cursor += width + gap;
    });
  }
  return slots;
}

export type BattlePartySlot = "hero" | "companion-0" | "companion-1" | "companion-2";

/** Party members stand on the near-left ground plane; companions flank the hero. */
export function getBattlePartyPlacement(
  layout: BattleBackdropLayout,
  slot: BattlePartySlot,
): { x: number; footY: number; scale: number } {
  const band = layout.actorBaseline - layout.groundTop;
  switch (slot) {
    case "hero": return { x: layout.width * 0.22, footY: layout.actorBaseline + band * 0.18, scale: 2.4 };
    case "companion-0": return { x: layout.width * 0.1, footY: layout.groundTop + band * 0.62, scale: 2.05 };
    case "companion-1": return { x: layout.width * 0.29, footY: layout.groundTop + band * 0.42, scale: 1.95 };
    case "companion-2": return { x: layout.width * 0.07, footY: layout.actorBaseline + band * 0.32, scale: 2.2 };
  }
}
