import type { WeaponSpriteType } from "../data/items";
import type { MonsterFamilyId } from "../data/monsterFamilies";
import { createEffectPalette, type EffectPalette, type ImpactId, type TravelId } from "./effectMotifs";

export const EFFECT_PALETTES = {
  fire: createEffectPalette(0xff7a24, 0xffe58a, 0x8a1f12),
  lava: createEffectPalette(0xff4a1c, 0xffc04a, 0x4a1a18),
  ice: createEffectPalette(0x62c4ff, 0xeafcff, 0x2a5aa8),
  frost: createEffectPalette(0xa8e4f4, 0xffffff, 0x4a7fa6),
  lightning: createEffectPalette(0xffd23e, 0xfffbd0, 0x7a5cc8),
  storm: createEffectPalette(0x7aa8ff, 0xf2f6ff, 0x33365c),
  poison: createEffectPalette(0x86d13a, 0xe4ff9a, 0x33591f),
  necrotic: createEffectPalette(0x9a4fe0, 0xe2b8ff, 0x25103c),
  shadow: createEffectPalette(0x5b4a9c, 0xb7a4f0, 0x120d22),
  radiant: createEffectPalette(0xffd86a, 0xfffbe6, 0xb07a20),
  holy: createEffectPalette(0xfff0b8, 0xffffff, 0xd49a3a),
  thunder: createEffectPalette(0x8f9cff, 0xeef0ff, 0x3d3f80),
  force: createEffectPalette(0x4fd6e8, 0xe2ffff, 0x1f5a86),
  arcane: createEffectPalette(0xc26bff, 0xffd9ff, 0x4a2490),
  psychic: createEffectPalette(0xff6fb8, 0xffe0f2, 0x7a2468),
  prism: createEffectPalette(0x7dffd4, 0xffc4f4, 0x5a6cff),
  steel: createEffectPalette(0xb9c8dc, 0xffffff, 0x4b586e),
  gold: createEffectPalette(0xffc93c, 0xfff6c8, 0x9a5a14),
  blood: createEffectPalette(0xe23246, 0xffb0a4, 0x5a0f22),
  rage: createEffectPalette(0xff4b2e, 0xffd08a, 0x7a1420),
  earth: createEffectPalette(0xb0824e, 0xf0d6a0, 0x523a28),
  sand: createEffectPalette(0xe2bd6c, 0xfff2c4, 0x8a6430),
  leaf: createEffectPalette(0x5cc84c, 0xdcffb0, 0x245a30),
  life: createEffectPalette(0x6cf0a0, 0xf0fff0, 0x2a8a62),
  water: createEffectPalette(0x3f9ce8, 0xd8f6ff, 0x1c4488),
  bone: createEffectPalette(0xe6dcc0, 0xffffff, 0x6a5f50),
  wind: createEffectPalette(0xb8f0dc, 0xffffff, 0x5a9a92),
} as const satisfies Readonly<Record<string, EffectPalette>>;

export type EffectPaletteId = keyof typeof EFFECT_PALETTES;
/** One is a cantrip; three and four take over the stage. */
export type EffectPower = 1 | 2 | 3 | 4;

export interface ActionEffect {
  readonly travel: TravelId;
  readonly impact: ImpactId;
  /** Second layer over the impact. */
  readonly also?: ImpactId;
  readonly palette: EffectPaletteId;
  readonly count: number;
  readonly power: EffectPower;
  /** The actor runs in and hits by hand instead of casting. */
  readonly lunge?: boolean;
  /** Leaps from each target to the next. */
  readonly chain?: boolean;
}

type Extra = Pick<ActionEffect, "also" | "lunge" | "chain">;
const fx = (travel: TravelId, impact: ImpactId, palette: EffectPaletteId, count: number, power: EffectPower, extra: Extra = {}): ActionEffect =>
  ({ travel, impact, palette, count, power, ...extra });
const hit = (travel: TravelId, impact: ImpactId, palette: EffectPaletteId, count: number, power: EffectPower, also?: ImpactId): ActionEffect =>
  ({ travel, impact, palette, count, power, lunge: true, ...(also ? { also } : {}) });

export const SPELL_EFFECTS: Readonly<Record<string, ActionEffect>> = {
  prismNeedle: fx("darts", "cracks", "prism", 1, 1),
  prismFan: fx("darts", "sparks", "prism", 5, 2),
  prismVeil: fx("none", "dome", "prism", 5, 2, { also: "runes" }),
  hearthMend: fx("none", "aura", "gold", 2, 1),
  hearthLantern: fx("orbs", "nova", "gold", 1, 2),
  commonHearth: fx("orbs", "aura", "gold", 3, 2),
  sapReturn: fx("whip", "bloom", "leaf", 2, 1),
  rootwakeRumble: fx("crawl", "quake", "leaf", 3, 3),
  chordsteelNote: fx("notes", "cracks", "steel", 1, 1),
  measuredRefrain: fx("notes", "runes", "steel", 3, 2),
  fireBolt: fx("bolt", "cracks", "fire", 1, 1),
  eldritchBlast: fx("beam", "vortex", "arcane", 2, 1),
  sacredFlame: fx("none", "pillar", "radiant", 1, 1, { also: "aura" }),
  viciousMockery: fx("notes", "eye", "psychic", 2, 1),
  produceFlame: fx("orbs", "aura", "fire", 1, 1),
  tollTheDead: fx("none", "bell", "necrotic", 1, 1),
  rayOfFrost: fx("beam", "shards", "ice", 1, 1),
  shockingGrasp: hit("lightning", "sparks", "lightning", 1, 1),
  wordOfRadiance: fx("none", "nova", "radiant", 2, 1),
  cureWounds: fx("none", "cross", "life", 1, 1),
  healingWord: fx("notes", "cross", "life", 1, 1),
  magicMissile: fx("orbs", "sparks", "force", 3, 2),
  thunderwave: fx("wave", "nova", "thunder", 3, 2),
  hexCurse: fx("shadow", "runes", "necrotic", 5, 2),
  guidingBolt: fx("bolt", "mark", "radiant", 2, 2),
  dissonantWhispers: fx("notes", "vortex", "psychic", 4, 2),
  hellishRebuke: fx("none", "aura", "lava", 6, 2, { also: "burst" }),
  huntersMark: fx("none", "mark", "leaf", 2, 1),
  goodberry: fx("darts", "bloom", "leaf", 3, 1),
  scorchingRay: fx("beam", "burst", "fire", 3, 2),
  shatter: fx("none", "cracks", "thunder", 6, 2, { also: "nova" }),
  moonbeam: fx("none", "pillar", "frost", 4, 2, { also: "runes" }),
  spiritualWeapon: fx("spin", "slashes", "force", 2, 2),
  spikeGrowth: fx("crawl", "shards", "leaf", 5, 2),
  fireball: fx("bolt", "burst", "fire", 4, 3, { also: "nova" }),
  lightningBolt: fx("lightning", "sparks", "lightning", 3, 3, { also: "cracks" }),
  spiritGuardians: fx("orbs", "blades", "radiant", 5, 3),
  callLightning: fx("storm", "sparks", "storm", 2, 3),
  hungerOfHadar: fx("shadow", "vortex", "shadow", 6, 3, { also: "eye" }),
  hypnoticPattern: fx("none", "eye", "psychic", 5, 2, { also: "nova" }),
  iceStorm: fx("hail", "shards", "ice", 5, 3),
  flameStrike: fx("none", "pillar", "fire", 5, 3, { also: "burst" }),
  greaterHeal: fx("none", "cross", "life", 4, 2, { also: "pillar" }),
  massCureWounds: fx("orbs", "cross", "life", 4, 3, { also: "aura" }),
  destructiveWave: fx("wave", "quake", "thunder", 5, 3, { also: "pillar" }),
  coneOfCold: fx("cone", "shards", "ice", 5, 3),
  heal: fx("none", "pillar", "life", 5, 3, { also: "bloom" }),
  sunbeam: fx("beam", "nova", "holy", 5, 3, { also: "pillar" }),
  swiftQuiver: fx("arrows", "cracks", "leaf", 5, 3),
  chainLightning: fx("lightning", "nova", "storm", 2, 3, { also: "sparks", chain: true }),
  disintegrate: fx("beam", "vortex", "poison", 5, 4, { also: "burst" }),
  harm: fx("swarm", "skull", "necrotic", 5, 3),
  bladeBarrier: fx("spin", "blades", "steel", 6, 3, { also: "slashes" }),
  fireStorm: fx("meteors", "aura", "fire", 5, 4),
  regenerate: fx("whip", "aura", "life", 6, 3, { also: "bloom" }),
  massHeal: fx("orbs", "pillar", "holy", 6, 4, { also: "cross" }),
  meteorSwarm: fx("meteors", "burst", "lava", 7, 4, { also: "quake" }),
  powerWordKill: fx("shadow", "skull", "blood", 7, 4, { also: "vortex" }),
  inspiringChorus: fx("notes", "aura", "gold", 5, 2),
  massHaste: fx("dash", "wind", "lightning", 5, 2),
  teleport: fx("none", "vortex", "arcane", 3, 2, { also: "runes" }),
};

export const ABILITY_EFFECTS: Readonly<Record<string, ActionEffect>> = {
  roadglassBrace: fx("none", "dome", "prism", 2, 1),
  waylineStrike: hit("dash", "slashes", "prism", 1, 2, "mark"),
  roadglassCrash: hit("crawl", "cracks", "prism", 5, 3, "quake"),
  rootwakeLash: fx("whip", "claws", "poison", 2, 1),
  duskthreadFeint: hit("shadow", "slashes", "psychic", 1, 1),
  foldedShade: fx("shadow", "dome", "shadow", 3, 2),
  threadcut: hit("crescents", "web", "shadow", 1, 2),
  steelCadence: hit("notes", "slashes", "steel", 4, 2),
  shieldBash: hit("none", "cracks", "steel", 3, 1),
  actionSurge: hit("dash", "slashes", "gold", 3, 2),
  secondWind: fx("none", "wind", "life", 2, 2),
  championStrike: hit("crescents", "slashes", "gold", 3, 4, "pillar"),
  aimedShot: fx("arrows", "mark", "steel", 1, 1),
  huntersMark: fx("arrows", "mark", "blood", 2, 2, { also: "slashes" }),
  naturesRemedy: fx("none", "bloom", "leaf", 3, 2),
  deadeye: fx("arrows", "burst", "gold", 1, 4, { also: "mark" }),
  sneakAttack: hit("shadow", "slashes", "steel", 2, 1, "cracks"),
  sneakStance: fx("none", "spores", "shadow", 3, 1),
  cunningStrike: hit("dash", "slashes", "steel", 2, 2, "web"),
  shadowStep: fx("shadow", "aura", "shadow", 3, 2),
  assassinate: hit("shadow", "slashes", "blood", 5, 4, "skull"),
  smite: hit("none", "pillar", "radiant", 2, 2, "slashes"),
  layOnHands: fx("none", "cross", "holy", 2, 2, { also: "aura" }),
  holyStrike: hit("crescents", "cross", "radiant", 1, 2),
  greaterSmite: hit("bolt", "pillar", "holy", 5, 4, "burst"),
  recklessStrike: hit("none", "slashes", "rage", 1, 1, "burst"),
  enrage: fx("none", "aura", "rage", 3, 1, { also: "sparks" }),
  rage: fx("none", "aura", "blood", 5, 2, { also: "nova" }),
  endure: fx("none", "dome", "earth", 3, 2, { also: "aura" }),
  titansBlow: hit("crawl", "quake", "earth", 6, 4, "burst"),
  flurryOfBlows: hit("darts", "cracks", "wind", 4, 1),
  kiStrike: hit("bolt", "nova", "wind", 1, 2),
  patientDefense: fx("none", "wind", "force", 3, 2, { also: "dome" }),
  stunningStrike: hit("dash", "cracks", "lightning", 6, 4, "nova"),
  bardicInspiration: fx("notes", "aura", "psychic", 3, 1),
  cuttingWords: fx("notes", "slashes", "psychic", 3, 2),
  thornWhip: fx("whip", "slashes", "leaf", 1, 1),
  wildShape: fx("none", "claws", "leaf", 3, 2, { also: "wind" }),
  naturesWrath: fx("crawl", "bloom", "leaf", 5, 3, { also: "shards" }),
  primalStrike: hit("wave", "claws", "leaf", 5, 4, "bite"),
  fastTravel: fx("none", "wind", "wind", 4, 2, { also: "vortex" }),
  evac: fx("none", "runes", "force", 5, 2, { also: "pillar" }),
  shortRest: fx("none", "aura", "earth", 2, 1),
};

export const MONSTER_EFFECTS: Readonly<Record<string, ActionEffect>> = {
  "Folded Ripple": fx("wave", "vortex", "force", 2, 2),
  "Remembered Oath": fx("orbs", "runes", "force", 2, 2),
  "Renewed Shape": fx("none", "vortex", "life", 2, 1),
  "Acid Spit": fx("bolt", "splash", "poison", 1, 1),
  "Venom Bubble": fx("orbs", "spores", "poison", 3, 1),
  "Storm Hex": fx("lightning", "runes", "storm", 2, 2),
  "Bone Throw": fx("spin", "cracks", "bone", 1, 1),
  Pounce: hit("dash", "claws", "steel", 3, 1),
  Cleave: hit("crescents", "slashes", "steel", 1, 2),
  "Burning Cleave": hit("crescents", "slashes", "fire", 1, 2, "aura"),
  "Life Drain": fx("shadow", "drain", "life", 3, 2),
  "Necrotic Bolt": fx("bolt", "skull", "necrotic", 1, 2),
  Regenerate: fx("none", "aura", "life", 4, 2, { also: "splash" }),
  "Rock Slam": hit("none", "quake", "earth", 3, 2),
  "Fire Breath": fx("cone", "aura", "fire", 5, 3, { also: "burst" }),
  "Tail Sweep": hit("crescents", "quake", "earth", 1, 2),
  "Icy Smash": hit("none", "shards", "ice", 3, 2, "cracks"),
  "Frost Aura": fx("none", "nova", "frost", 4, 2, { also: "aura" }),
  "Multi-Bite": hit("none", "bite", "blood", 3, 3),
  "Lava Burst": fx("crawl", "splash", "lava", 4, 3, { also: "burst" }),
  "Magma Shield": fx("none", "dome", "lava", 4, 2, { also: "aura" }),
  "Stone Barrage": fx("meteors", "quake", "earth", 6, 3),
  "Wing Gust": fx("crescents", "wind", "wind", 3, 2),
  "Triple Strike": hit("none", "slashes", "steel", 3, 2, "sparks"),
  "Frenzy Bite": hit("dash", "bite", "blood", 2, 2),
  "Shadow Drain": fx("shadow", "drain", "shadow", 4, 2, { also: "vortex" }),
  Chomp: hit("none", "bite", "bone", 1, 1),
  "Runic Snap": hit("none", "bite", "psychic", 1, 2, "runes"),
  "Ground Slam": hit("crawl", "quake", "earth", 2, 2),
  "Bone Shield": fx("none", "blades", "bone", 3, 1),
  "Cursed Strike": hit("none", "slashes", "necrotic", 2, 2, "runes"),
  "Soul Rend": fx("shadow", "claws", "necrotic", 4, 2, { also: "drain" }),
  "Wail of the Dead": fx("wave", "skull", "necrotic", 3, 2, { also: "nova" }),
  "Bone Shrapnel": fx("darts", "slashes", "bone", 5, 2),
  Reassemble: fx("none", "wind", "bone", 3, 2, { also: "blades" }),
  "Frost Burst": fx("orbs", "shards", "frost", 2, 2),
  "Frost Nova": fx("none", "nova", "ice", 3, 2, { also: "shards" }),
  "Ice Armor": fx("none", "dome", "ice", 4, 1, { also: "shards" }),
  "Web Snare": fx("darts", "web", "bone", 2, 1),
  "Frozen Bite": hit("none", "bite", "ice", 1, 2, "shards"),
  Maul: hit("none", "claws", "blood", 4, 2, "cracks"),
  "Permafrost Slam": hit("crawl", "shards", "frost", 5, 2, "quake"),
  "Lava Splash": fx("wave", "splash", "lava", 2, 2),
  "Ember Storm": fx("swarm", "aura", "fire", 4, 2),
  "Ashen Veil": fx("none", "spores", "bone", 4, 1),
  "Molten Slam": hit("none", "quake", "lava", 4, 2, "splash"),
  "Magma Shell": fx("none", "tomb", "lava", 3, 2),
  Maelstrom: fx("storm", "wind", "water", 3, 4, { also: "vortex" }),
  "Abyssal Gaze": fx("beam", "eye", "psychic", 6, 3),
  "Necrotic Ray": fx("beam", "skull", "necrotic", 4, 3),
  "Soul Harvest": fx("spin", "drain", "necrotic", 5, 4, { also: "skull" }),
  "Dark Mending": fx("none", "vortex", "necrotic", 4, 2, { also: "aura" }),
  Blizzard: fx("hail", "wind", "frost", 7, 4, { also: "shards" }),
  "Glacial Tomb": fx("crawl", "tomb", "ice", 5, 4),
  "Permafrost Shell": fx("none", "tomb", "frost", 4, 2, { also: "dome" }),
  "Molten Eruption": fx("crawl", "pillar", "lava", 6, 4, { also: "splash" }),
  "Forge Hammer": hit("spin", "burst", "lava", 3, 3, "cracks"),
  "Magma Rebirth": fx("none", "pillar", "lava", 5, 3, { also: "aura" }),
  "Hedge Charge": hit("dash", "bloom", "leaf", 5, 3, "cracks"),
  "Choking Briar": fx("whip", "web", "poison", 5, 3, { also: "spores" }),
  "Root Mending": fx("none", "bloom", "earth", 4, 2, { also: "runes" }),
  "Noonfire Gaze": fx("beam", "eye", "fire", 5, 3, { also: "burst" }),
  "Riddle of Sand": fx("swarm", "eye", "sand", 5, 3, { also: "runes" }),
  "Basking Rest": fx("none", "aura", "sand", 4, 2, { also: "pillar" }),
  "Unlit Procession": fx("shadow", "skull", "shadow", 6, 3, { also: "blades" }),
  "Borrowed Breath": fx("cone", "drain", "wind", 4, 3),
  Stormbreath: fx("cone", "sparks", "storm", 5, 3, { also: "wind" }),
  "Spire Dive": hit("meteors", "cracks", "wind", 1, 3, "quake"),
  "Shadow Howl": fx("wave", "nova", "shadow", 4, 2, { also: "vortex" }),
  "Cinder Pounce": hit("dash", "claws", "fire", 3, 2, "burst"),
  "Blood Drain": hit("swarm", "drain", "blood", 3, 2, "bite"),
  "Chill Touch": fx("shadow", "claws", "frost", 4, 1),
  Frostbite: hit("none", "bite", "frost", 1, 1, "spores"),
  "Glacial Mist": fx("cone", "spores", "frost", 4, 2),
  Ambush: hit("shadow", "claws", "shadow", 3, 2, "cracks"),
  "Lure Light": fx("orbs", "sparks", "lightning", 1, 1, { also: "eye" }),
  "Consume Life": fx("whip", "drain", "blood", 4, 2),
  Entangle: fx("crawl", "web", "leaf", 3, 1),
  "Toxic Spore": fx("swarm", "spores", "poison", 4, 2),
  "Root Crush": fx("crawl", "claws", "earth", 4, 2),
  "Bark Shield": fx("none", "dome", "earth", 3, 1, { also: "bloom" }),
  "Thorn Dart": fx("darts", "claws", "leaf", 3, 1),
  "Sleep Dust": fx("swarm", "bloom", "psychic", 3, 1),
  "Rock Slide": fx("meteors", "cracks", "earth", 4, 2),
  Burrow: fx("none", "quake", "sand", 3, 1, { also: "spores" }),
  "Sand Blast": fx("cone", "wind", "sand", 3, 2),
  Whirlwind: fx("spin", "wind", "wind", 4, 2),
  "Thunder Dive": hit("lightning", "quake", "storm", 2, 2, "sparks"),
  "Brine Spit": fx("bolt", "splash", "water", 1, 1, { also: "spores" }),
  "Hull Rake": hit("wave", "claws", "water", 5, 2),
  "Tidal Coil": fx("wave", "tomb", "water", 4, 2, { also: "splash" }),
  "Luminous Dread": fx("orbs", "eye", "prism", 4, 2),
  "Blackwater Surge": fx("wave", "sparks", "shadow", 5, 2, { also: "splash" }),
  "Drown the Light": fx("swarm", "vortex", "water", 6, 3, { also: "skull" }),
};

/** Ordinary weapon blows differ only in what lands. */
export const WEAPON_EFFECTS: Readonly<Record<WeaponSpriteType, ActionEffect>> = {
  sword: hit("none", "slashes", "steel", 1, 1),
  dagger: hit("none", "slashes", "wind", 2, 1),
  axe: hit("none", "claws", "steel", 1, 1),
  mace: hit("none", "cracks", "gold", 2, 1),
  staff: hit("none", "sparks", "arcane", 1, 1),
  fist: hit("none", "cracks", "wind", 1, 1),
  bow: fx("arrows", "cracks", "bone", 1, 1),
};
export const FAMILY_STRIKES: Readonly<Record<MonsterFamilyId, ActionEffect>> = {
  raider: hit("none", "slashes", "sand", 1, 1),
  skeletal: hit("none", "slashes", "bone", 2, 1),
  colossus: hit("none", "quake", "sand", 1, 1),
  lupine: hit("none", "claws", "bone", 3, 1),
  drake: hit("none", "claws", "fire", 4, 1),
  chimaera: hit("none", "bite", "leaf", 1, 1),
  stalker: hit("none", "bite", "poison", 2, 1),
  slime: hit("none", "splash", "poison", 2, 1),
  construct: hit("none", "cracks", "earth", 4, 1),
  spectral: hit("none", "claws", "necrotic", 4, 1),
  elemental: hit("none", "burst", "storm", 1, 1),
  fey: hit("none", "bloom", "psychic", 1, 1),
  flora: hit("none", "claws", "leaf", 2, 1),
  mimic: hit("none", "bite", "gold", 1, 1),
};

export interface ActionEffectTiming { readonly chargeMs: number; readonly travelMs: number; readonly impactMs: number }

const TIMINGS: Readonly<Record<EffectPower, ActionEffectTiming>> = {
  1: { chargeMs: 110, travelMs: 210, impactMs: 380 },
  2: { chargeMs: 170, travelMs: 270, impactMs: 480 },
  3: { chargeMs: 300, travelMs: 360, impactMs: 680 },
  4: { chargeMs: 420, travelMs: 480, impactMs: 880 },
};

/** Lunges land with the running actor; effects without flight skip that part. */
export function getActionEffectTiming(effect: ActionEffect, lungeContactMs: number): ActionEffectTiming {
  const base = TIMINGS[effect.power];
  if (effect.lunge) return { chargeMs: 0, travelMs: lungeContactMs, impactMs: base.impactMs };
  return effect.travel === "none" ? { ...base, travelMs: 0 } : base;
}

export type ActionEffectSource =
  | { readonly type: "spell" | "ability" | "monster"; readonly id: string }
  | { readonly type: "weapon"; readonly id: WeaponSpriteType }
  | { readonly type: "strike"; readonly id: MonsterFamilyId };

export function getActionEffect(source: ActionEffectSource): ActionEffect | undefined {
  switch (source.type) {
    case "spell": return SPELL_EFFECTS[source.id];
    case "ability": return ABILITY_EFFECTS[source.id];
    case "monster": return MONSTER_EFFECTS[source.id];
    case "weapon": return WEAPON_EFFECTS[source.id];
    case "strike": return FAMILY_STRIKES[source.id];
  }
}
