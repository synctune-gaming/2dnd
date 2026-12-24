/**
 * Player state management: stats, leveling, experience, spell unlocks.
 */

import { abilityModifier, rollDice } from "../systems/dice";
import { resetEscapePenalty } from "./escape";
import { captureEffectApplication, rollEffectDice } from "./effectRolls";
import type { ResolvedEffectRoll } from "./rollResults";
import type { DieType } from "../systems/dice";
import { getSpell } from "../data/spells";
import { getAbility } from "../data/abilities";
import { getTalentAttackBonus, getTalentACBonus } from "../data/talents";
import type { Item } from "../data/items";
import { getItem } from "../data/items";
import { getMount } from "../data/mounts";
import type { SkillCheckRecord } from "../data/skillChecks";
import { createTrapSeed, type TrapState } from "../data/traps";
import { getPlayerClass } from "./classes";
import { normalizeCustomAppearance, type CustomAppearance } from "./appearance";
import { STARTING_RESOURCE_RULES } from "../data/classProgression";
import {
  allocateProgressionStatPoint,
  canActorEquip,
  canActorUseAbility,
  canActorUseSpell,
  createHeroClassProgression,
  getActorPrimaryStat,
  getEarnedPendingLevels,
  getProficiencyBonus,
  getSpellCastingStat,
  processActorPendingLevelUps,
  xpForLevel,
  type HeroClassProgression,
  type PendingLevelUpResult,
} from "./classProgression";
import { createQuestLog } from "./quests";
import {
  cureWithItem,
  getEffectACModifier,
} from "./statusEffects";
import type { QuestLogState } from "../data/quests";
import type { ActiveStatusEffect } from "./statusEffects";
import type { PartyState } from "./party";
import type { CutsceneId } from "../data/cutscenes";
import {
  createTutorialProgress,
  type TutorialProgress,
} from "./tutorial";
import {
  createWorldEventState,
  type WorldEventState,
} from "./worldEvents";
import {
  createSocialState,
  type SocialState,
} from "./reputation";
import { createDevotionState, type DevotionState } from "./devotionState";
import {
  createAchievementState,
  type AchievementState,
} from "./achievements";
import {
  createGatheringState,
  type GatheringState,
} from "./gathering";
import {
  createCraftingState,
  type CraftingState,
} from "./craftingState";
import {
  createNauticalState,
  type NauticalState,
} from "./nauticalState";
import { createMinigameState } from "./minigameState";
import type { MinigameState } from "./minigameTypes";
import type { PuzzleStates } from "./puzzles";
import type { ColiseumState } from "./coliseum";
import {
  createFeatureDiscoveryProgress,
  type FeatureDiscoveryProgress,
} from "./featureDiscovery";
import {
  createCampaignDifficulty,
  getCampaignDifficultyRules,
  scaleCost,
  type CampaignDifficultyState,
  type DifficultySelection,
} from "./difficulty";
import { STANDARD_DIFFICULTY_SELECTION } from "../data/difficulty";
import { createBattleTimingSettings } from "./battleTimingSettings";
import type { BattleTimingSettings } from "../data/battleTiming";
import type { NewGamePlusState } from "./newGamePlusState";

export interface PlayerStats {
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
}

/** Player position and location tracking (overworld, dungeon, city). */
export interface PlayerPosition {
  x: number; // overworld tile position (local to chunk)
  y: number;
  chunkX: number; // world chunk X coordinate
  chunkY: number; // world chunk Y coordinate
  inDungeon: boolean;  // true when inside a dungeon interior
  dungeonId: string;   // ID of the current dungeon (empty if not in dungeon)
  dungeonLevel: number; // current dungeon floor (0 = entrance level)
  inCity: boolean;     // true when inside a city interior
  cityId: string;      // ID of the current city (empty if not in city)
  cityChunkIndex: number; // index of the current city chunk (0 = primary)
}

/** Player progression tracking (chests, treasures, fog of war). */
export interface PlayerProgression {
  openedChests: string[]; // IDs of chests already opened
  collectedTreasures: string[]; // keys like "cx,cy,x,y" for collected minor treasures
  exploredTiles: Record<string, boolean>; // fog of war — keys like "cx,cy,x,y" or "d:id,x,y"
  discoveredCities: string[]; // IDs of cities the player has visited (enables fast travel)
  quests: QuestLogState; // quest stages, objective counters, rewards, and warnings
  seenCutsceneIds: CutsceneId[]; // completed or skipped story presentation IDs
  pendingCutsceneIds: CutsceneId[]; // queued story presentation IDs awaiting completion or skip
  skillChecks: Record<string, SkillCheckRecord>; // stable check ID -> one-time result
  trapSeed: number; // stable per-playthrough seed for procedural dungeon traps
  trapStates: Record<string, TrapState>; // deterministic trap ID -> authoritative state
  trapGuidance: boolean; // persistent Adventurer detection/disarm advice
  tutorial: TutorialProgress; // new-player tutorial completion
  worldEvents: WorldEventState; // deterministic overworld event state and record
  social: SocialState; // alignment, town/faction reputation, idempotency, and recent causes
  devotion: DevotionState;
  achievements: AchievementState; // derived milestones, event counters, cosmetic titles, and notices
  gathering: GatheringState; // deterministic gathering nodes, minigames, rewards, and records
  crafting: CraftingState; // known recipes, atomic transactions, statistics, and history
  nautical: NauticalState; // boats, ports, routes, sea discovery, and pending travel
  minigames: MinigameState; // exact social challenge sessions, economy ledger, and personal records
  puzzles: PuzzleStates; // touched puzzle ID -> progress and solved flag
  coliseum: ColiseumState; // cups won, endless tier and the run in progress
  discoveredFeatureIds: FeatureDiscoveryProgress["discoveredFeatureIds"];
  pendingFeatureRevealIds: FeatureDiscoveryProgress["pendingFeatureRevealIds"];
  debugDiscoveredFeatureIds: FeatureDiscoveryProgress["debugDiscoveredFeatureIds"];
  debugSuppressedFeatureIds: FeatureDiscoveryProgress["debugSuppressedFeatureIds"];
}

// ── Point Buy System (D&D 5e) ─────────────────────────────────

/** Cost for each ability score value in the Point Buy system. */
export const POINT_BUY_COSTS: Record<number, number> = {
  8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9,
};

/** Total points available in Point Buy. */
export const POINT_BUY_TOTAL = 27;

/** Calculate total points spent for a given stat distribution. */
export function calculatePointsSpent(stats: PlayerStats): number {
  return Object.values(stats).reduce((sum, val) => sum + (POINT_BUY_COSTS[val] ?? 0), 0);
}

/** Check if a stat distribution is a valid Point Buy allocation. */
export function isValidPointBuy(stats: PlayerStats): boolean {
  const values = Object.values(stats);
  return (
    values.every(v => v >= 8 && v <= 15) &&
    calculatePointsSpent(stats) === POINT_BUY_TOTAL
  );
}

export interface PlayerState {
  newGamePlus: NewGamePlusState | null;
  name: string;
  level: number;
  classProgression: HeroClassProgression;
  xp: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  stats: PlayerStats;
  pendingStatPoints: number; // ASI points waiting to be allocated
  gold: number;
  inventory: Item[];
  knownSpells: string[]; // spell IDs
  knownAbilities: string[]; // martial ability IDs (non-casters)
  knownTalents: string[]; // talent IDs (everyone)
  equippedWeapon: Item | null;
  equippedOffHand: Item | null; // off-hand weapon for Two-Weapon Fighting (must be light, one-handed)
  equippedArmor: Item | null;
  equippedShield: Item | null;
  appearanceId: string; // visual customization
  customAppearance?: CustomAppearance;
  position: PlayerPosition; // player location tracking
  progression: PlayerProgression; // progression tracking (chests, treasures, fog of war)
  difficulty: CampaignDifficultyState;
  lastTownX: number;      // last town tile x (respawn point on death)
  lastTownY: number;      // last town tile y
  lastTownChunkX: number; // last town chunk x
  lastTownChunkY: number; // last town chunk y
  bankBalance: number;    // gold stored in the bank (accessible across all banks)
  lastBankDay: number;    // last day interest was applied (timeStep / CYCLE_LENGTH)
  mountId: string;        // ID of the currently active mount (empty = on foot)
  shortRestsRemaining: number; // short rests available (max 2, reset on inn long rest)
  escapePenalty: number; // stacked initiative malus from successful escapes (reset by victory, rest, city entry)
  pendingLevelUps: number; // levels earned but not yet applied (applied on rest)
  activeEffects: ActiveStatusEffect[];
  party: PartyState;
  battleTiming: BattleTimingSettings;
}

/** Mutable actor state required by reusable battle action resolvers. */
export type CombatActorState = Pick<
  PlayerState,
  | "name"
  | "level"
  | "hp"
  | "maxHp"
  | "mp"
  | "maxMp"
  | "stats"
  | "inventory"
  | "knownSpells"
  | "knownAbilities"
  | "knownTalents"
  | "equippedWeapon"
  | "equippedOffHand"
  | "equippedArmor"
  | "equippedShield"
  | "appearanceId"
  | "activeEffects"
> & { classProgression?: HeroClassProgression; newGamePlus?: NewGamePlusState | null };

export type ProgressingActorState = CombatActorState & Pick<
  PlayerState,
  "xp" | "pendingStatPoints" | "pendingLevelUps"
>;

export interface PlayerCreationOptions {
  difficulty?: DifficultySelection;
}

export { ASI_LEVELS } from "../data/classProgression";
export { xpForLevel };

/** Create a fresh level-1 player with provided base stats + class boosts. */
export function createPlayer(
  name: string,
  baseStats: PlayerStats,
  appearanceId: string = "knight",
  customAppearance?: CustomAppearance,
  options: PlayerCreationOptions = {},
): PlayerState {
  const playerClass = getPlayerClass(appearanceId);

  // Copy base stats
  const stats: PlayerStats = { ...baseStats };

  // Apply class stat boosts
  for (const [key, bonus] of Object.entries(playerClass.statBoosts)) {
    stats[key as keyof PlayerStats] += bonus as number;
  }

  const conMod = abilityModifier(stats.constitution);
  const intMod = abilityModifier(stats.intelligence);
  const startHp = Math.max(STARTING_RESOURCE_RULES.hp.minimum,
    STARTING_RESOURCE_RULES.hp.base + conMod * STARTING_RESOURCE_RULES.hp.multiplier);
  const startMp = Math.max(STARTING_RESOURCE_RULES.mp.minimum,
    STARTING_RESOURCE_RULES.mp.base + intMod * STARTING_RESOURCE_RULES.mp.multiplier);

  // Starting spells — all class spells available at level 1
  const classSpellIds = playerClass.spells;
  const startingSpells = classSpellIds.filter((id) => {
    const sp = getSpell(id);
    return sp && sp.levelRequired <= 1;
  });
  // Fallback to first spell if no level-1 spells found
  if (startingSpells.length === 0 && playerClass.spells.length > 0) {
    startingSpells.push(playerClass.spells[0]);
  }

  // Starting abilities — all class abilities available at level 1
  const classAbilities = playerClass.abilities ?? [];
  const startingAbilities = classAbilities.filter((id) => {
    const ab = getAbility(id);
    return ab && ab.levelRequired <= 1;
  });

  // Starting weapon from class definition
  const startWeapon = getItem(playerClass.startingWeaponId) ?? null;

  // D&D 5e starting gold: roll Nd4 × 10 (N = class-specific dice count)
  const startingGold = rollDice(playerClass.startingGoldDice, 4) * 10;

  const featureDiscovery = createFeatureDiscoveryProgress();
  const trapSeed = createTrapSeed();
  return {
    newGamePlus: null,
    name,
    level: 1,
    classProgression: createHeroClassProgression(playerClass.id),
    xp: 0,
    hp: startHp,
    maxHp: startHp,
    mp: startMp,
    maxMp: startMp,
    stats,
    pendingStatPoints: 0,
    gold: startingGold,
    inventory: startWeapon ? [startWeapon] : [],
    knownSpells: startingSpells,
    knownAbilities: startingAbilities,
    knownTalents: [],
    equippedWeapon: startWeapon,
    equippedOffHand: null,
    equippedArmor: null,
    equippedShield: null,
    appearanceId,
    customAppearance: normalizeCustomAppearance(customAppearance, playerClass),
    difficulty: createCampaignDifficulty(options.difficulty ?? STANDARD_DIFFICULTY_SELECTION),
    position: {
      x: 3,
      y: 3,
      chunkX: 4,
      chunkY: 2,
      inDungeon: false,
      dungeonId: "",
      dungeonLevel: 0,
      inCity: false,
      cityId: "",
      cityChunkIndex: 0,
    },
    progression: {
      openedChests: [],
      collectedTreasures: [],
      exploredTiles: {},
      discoveredCities: [],
      quests: createQuestLog(),
      seenCutsceneIds: [],
      pendingCutsceneIds: [],
      skillChecks: {},
      trapSeed,
      trapStates: {},
      trapGuidance: false,
      tutorial: createTutorialProgress(),
      worldEvents: createWorldEventState(),
      social: createSocialState(),
      devotion: createDevotionState(),
      achievements: createAchievementState(),
      gathering: createGatheringState(),
      crafting: createCraftingState(),
      nautical: createNauticalState(),
      minigames: createMinigameState(trapSeed),
      puzzles: {},
      coliseum: { wonCupIds: [], eternalTier: 0, active: null },
      ...featureDiscovery,
    },
    lastTownX: 2,       // Willowdale default
    lastTownY: 2,
    lastTownChunkX: 4,
    lastTownChunkY: 2,
    bankBalance: 0,
    lastBankDay: 0,
    mountId: "",
    shortRestsRemaining: 2,
    escapePenalty: 0,
    pendingLevelUps: 0,
    activeEffects: [],
    battleTiming: createBattleTimingSettings(),
    party: {
      companions: [],
      activeCompanionIds: [],
    },
  };
}

/**
 * Apply 2% daily compound interest to the player's bank balance.
 * Should be called when the player visits a bank.
 * @returns the interest earned (0 if none).
 */
export function applyBankInterest(player: PlayerState, currentDay: number): number {
  if (player.bankBalance <= 0 || currentDay <= player.lastBankDay) return 0;
  const days = currentDay - player.lastBankDay;
  const rate = 0.02; // 2% per day
  const oldBalance = player.bankBalance;
  player.bankBalance = Math.floor(oldBalance * Math.pow(1 + rate, days));
  player.lastBankDay = currentDay;
  return player.bankBalance - oldBalance;
}

/** Get the attack modifier for the player (uses class primary stat for melee). */
/** Get the melee attack modifier. Uses STR, or max(STR, DEX) for finesse weapons. */
export function getAttackModifier(player: CombatActorState): number {
  const proficiencyBonus = getProficiencyBonus(player);
  const strMod = abilityModifier(player.stats.strength);
  const dexMod = abilityModifier(player.stats.dexterity);
  const isFinesse = player.equippedWeapon?.finesse === true;
  const statMod = isFinesse ? Math.max(strMod, dexMod) : strMod;
  return statMod + proficiencyBonus + getTalentAttackBonus(player.knownTalents);
}

/** Get the spell attack modifier (uses class primary stat for casters). */
export function getSpellModifier(player: CombatActorState, spellId?: string): number {
  const primaryStat = spellId ? getSpellCastingStat(player, spellId) : getActorPrimaryStat(player);
  const primaryStatValue = player.stats[primaryStat];
  const proficiencyBonus = getProficiencyBonus(player);
  return abilityModifier(primaryStatValue) + proficiencyBonus + getTalentAttackBonus(player.knownTalents);
}

/** Get the player's armor class. Optionally add a temporary bonus (e.g. from defending). */
export function getArmorClass(player: CombatActorState, tempBonus: number = 0): number {
  const baseAC = 10 + abilityModifier(player.stats.dexterity);
  const armorBonus = player.equippedArmor?.effect ?? 0;
  const shieldBonus = player.equippedShield?.effect ?? 0;
  const statusBonus = getEffectACModifier(player.activeEffects);
  return baseAC
    + armorBonus
    + shieldBonus
    + getTalentACBonus(player.knownTalents)
    + statusBonus
    + tempBonus;
}

/** Check if a weapon can be used for Two-Weapon Fighting (must be light and one-handed). */
export function isLightWeapon(item: Item | null): boolean {
  if (!item || item.type !== "weapon") return false;
  return item.light === true && !item.twoHanded;
}

/** Check if the player can dual wield: main hand must be light and one-handed, no shield equipped. */
export function canDualWield(player: PlayerState): boolean {
  return isLightWeapon(player.equippedWeapon) && !player.equippedShield;
}

/** Check if the player has the Two-Weapon Fighting talent (adds ability mod to off-hand damage). */
export function hasTwoWeaponFighting(player: CombatActorState): boolean {
  return player.knownTalents.includes("twoWeaponFighting");
}

/** Equip a weapon in the off-hand slot for Two-Weapon Fighting. Returns a result message. */
export function equipOffHand(
  player: PlayerState,
  item: Item
): { success: boolean; message: string } {
  if (item.type !== "weapon") {
    return { success: false, message: "Only weapons can be equipped in the off-hand!" };
  }
  if (!canActorEquip(player, item)) {
    return { success: false, message: `${item.name} is not permitted by your class progression.` };
  }
  if (!item.light || item.twoHanded) {
    return { success: false, message: `${item.name} is not a light weapon! Only light one-handed weapons can be dual wielded.` };
  }
  if (!isLightWeapon(player.equippedWeapon)) {
    return { success: false, message: "Main hand weapon must be light for dual wielding!" };
  }
  if (player.equippedWeapon?.id === item.id) {
    return { success: false, message: "Cannot dual wield two of the same weapon!" };
  }
  // Equipping off-hand unequips shield
  if (player.equippedShield) {
    player.equippedShield = null;
  }
  player.equippedOffHand = item;
  return { success: true, message: `Equipped ${item.name} in off-hand! (shield removed)` };
}

/** Award XP and track pending level-ups. Actual leveling happens during rest. */
export function awardXP(
  player: ProgressingActorState,
  amount: number
): { pendingLevels: number } {
  if (!player) {
    throw new Error(`[player] awardXP: missing player`);
  }
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error(`[player] awardXP: invalid XP amount ${amount}`);
  }
  player.xp = Math.min(Number.MAX_SAFE_INTEGER, player.xp + amount);
  const pendingLevels = getEarnedPendingLevels(player);
  player.pendingLevelUps = pendingLevels;

  return { pendingLevels };
}

/**
 * Process all pending level-ups accumulated since last rest.
 * Called during short rest and inn (long) rest.
 * Returns details for the UI to display.
 */
export function processPendingLevelUps(
  player: ProgressingActorState,
  random: () => number = Math.random,
): PendingLevelUpResult {
  return processActorPendingLevelUps(player, random);
}

/** Check if the player can afford an item. */
export function canAfford(player: PlayerState, cost: number): boolean {
  return player.gold >= cost;
}

/** Check if the player already owns a specific equipment item (weapon/armor/shield) or mount. */
export function ownsEquipment(player: PlayerState, itemId: string): boolean {
  const equipped =
    (player.equippedWeapon?.id === itemId) ||
    (player.equippedOffHand?.id === itemId) ||
    (player.equippedArmor?.id === itemId) ||
    (player.equippedShield?.id === itemId);
  const inInventory = player.inventory.some(
    (i) => i.id === itemId && (i.type === "weapon" || i.type === "armor" || i.type === "shield" || i.type === "mount")
  );
  return equipped || inInventory;
}

/**
 * Check if a specific inventory item is currently equipped.
 * Uses reference equality first, with a fallback for cases where object
 * identity was broken (e.g. after JSON save/load without relinking).
 */
export function isItemEquipped(player: PlayerState, item: Item): boolean {
  const slots = [player.equippedWeapon, player.equippedOffHand, player.equippedArmor, player.equippedShield];
  for (const equipped of slots) {
    if (!equipped) continue;
    // Fast path: reference equality (normal case)
    if (equipped === item) return true;
    // Fallback: structural match — only if this is the first inventory item
    // matching the equipped slot (prevents marking duplicates as equipped)
    if (equipped.id === item.id && equipped.type === item.type && equipped.effect === item.effect) {
      const firstIdx = player.inventory.findIndex(
        i => i.id === equipped.id && i.type === equipped.type && i.effect === equipped.effect
      );
      if (firstIdx >= 0 && player.inventory[firstIdx] === item) return true;
    }
  }
  return false;
}

/**
 * Check if selling this item would leave the player with no equipment of that type.
 * Returns true if this is the last weapon/armor/shield the player owns.
 * Note: Equipped items are also in inventory, so we only count inventory.
 */
export function isLastEquipment(player: PlayerState, item: Item): boolean {
  if (item.type === "weapon") {
    // Count total weapons in inventory (equipped weapons are also in inventory)
    const weaponCount = player.inventory.filter(i => i.type === "weapon").length;
    return weaponCount <= 1;
  }
  if (item.type === "armor") {
    const armorCount = player.inventory.filter(i => i.type === "armor").length;
    return armorCount <= 1;
  }
  if (item.type === "shield") {
    const shieldCount = player.inventory.filter(i => i.type === "shield").length;
    return shieldCount <= 1;
  }
  return false;
}

/** Buy an item: deduct gold, add to inventory. Returns success. */
export function buyItem(player: PlayerState, item: Item): boolean {
  const cost = scaleCost(item.cost, getCampaignDifficultyRules(player));
  if (!canAfford(player, cost)) return false;
  player.gold -= cost;
  player.inventory.push({ ...item });
  return true;
}

/**
 * Sell an item from inventory at the given index.
 * Awards gold and removes the item from inventory.
 * Returns success and a message.
 */
export function sellItem(player: PlayerState, itemIndex: number, sellValue: number): { success: boolean; message: string } {
  if (itemIndex < 0 || itemIndex >= player.inventory.length) {
    return { success: false, message: "Invalid item index!" };
  }
  const item = player.inventory[itemIndex];
  if (sellValue <= 0) {
    return { success: false, message: `${item.name} cannot be sold!` };
  }
  if (isItemEquipped(player, item)) {
    return { success: false, message: `${item.name} is currently equipped!` };
  }
  // Remove item and award gold
  player.inventory.splice(itemIndex, 1);
  player.gold += sellValue;
  return { success: true, message: `Sold ${item.name} for ${sellValue}g!` };
}

export interface UseItemResult {
  used: boolean;
  message: string;
  teleport?: boolean;
}

export type CombatItemTarget = Pick<
  CombatActorState,
  "hp" | "maxHp" | "mp" | "maxMp" | "activeEffects"
>;

function getInventoryItem(
  actor: CombatActorState,
  itemIndex: number,
  context: string,
): Item {
  if (!actor) {
    throw new Error(`[player] ${context}: missing actor`);
  }
  if (typeof itemIndex !== "number" || itemIndex < 0) {
    throw new Error(`[player] ${context}: invalid itemIndex ${itemIndex}`);
  }
  const item = actor.inventory[itemIndex];
  if (!item) {
    throw new Error(`[player] ${context}: no item at index ${itemIndex} (inventory size: ${actor.inventory.length})`);
  }
  return item;
}

function useStandardItem(
  actor: CombatActorState,
  itemIndex: number,
  item: Item,
  target: CombatItemTarget = actor,
): UseItemResult {
  if ((item.type === "weapon" || item.type === "armor" || item.type === "shield")
    && !canActorEquip(actor, item)) {
    return { used: false, message: `${item.name} is not permitted by your class progression.` };
  }
  if (item.type === "consumable") {
    if (item.id === "ether" || item.restoresMp) {
      if (target.mp >= target.maxMp) {
        return { used: false, message: "MP is already full!" };
      }
      const restored = Math.min(item.effect, target.maxMp - target.mp);
      target.mp += restored;
      actor.inventory.splice(itemIndex, 1);
      return { used: true, message: `Restored ${restored} MP!` };
    }
    if (item.cureEffects) {
      const cured = cureWithItem(target.activeEffects, item.id);
      if (cured.length === 0) {
        return { used: false, message: "No matching ailment to cure!" };
      }
      actor.inventory.splice(itemIndex, 1);
      return { used: true, message: `Cured: ${cured.join(", ")}!` };
    }
    // All other consumables restore HP (potion, greaterPotion, etc.)
    if (target.hp >= target.maxHp) {
      return { used: false, message: "HP is already full!" };
    }
    const healed = Math.min(item.effect, target.maxHp - target.hp);
    target.hp += healed;
    actor.inventory.splice(itemIndex, 1);
    return { used: true, message: `Healed ${healed} HP!` };
  }

  if (item.type === "weapon") {
    // If equipping a two-handed weapon, unequip shield and off-hand
    if (item.twoHanded && actor.equippedShield) {
      actor.equippedShield = null;
    }
    if (item.twoHanded && actor.equippedOffHand) {
      actor.equippedOffHand = null;
    }
    actor.equippedWeapon = item;
    return { used: true, message: `Equipped ${item.name}!${item.twoHanded ? " (two-handed \u2014 shield & off-hand removed)" : ""}` };
  }

  if (item.type === "armor") {
    actor.equippedArmor = item;
    return { used: true, message: `Equipped ${item.name}!` };
  }

  if (item.type === "shield") {
    // Cannot equip shield with a two-handed weapon
    if (actor.equippedWeapon?.twoHanded) {
      return { used: false, message: `Cannot equip shield with a two-handed weapon!` };
    }
    // Equipping a shield unequips the off-hand weapon
    if (actor.equippedOffHand) {
      actor.equippedOffHand = null;
    }
    actor.equippedShield = item;
    return { used: true, message: `Equipped ${item.name}!` };
  }

  return { used: false, message: "Cannot use this item." };
}

/** Use an inventory item during battle without world-travel side effects. */
export function useCombatItem(
  actor: CombatActorState,
  itemIndex: number,
): UseItemResult {
  return useCombatItemOnTarget(actor, itemIndex, actor);
}

/** Consume an actor's battle item while applying it to a selected ally. */
export function useCombatItemOnTarget(
  actor: CombatActorState,
  itemIndex: number,
  target: CombatItemTarget,
): UseItemResult {
  const item = getInventoryItem(actor, itemIndex, "useCombatItem");
  if (item.id === "chimaeraWing" || item.type === "mount") {
    return { used: false, message: `${item.name} cannot be used in battle.` };
  }
  if (item.type !== "consumable" && target !== actor) {
    return {
      used: false,
      message: `${item.name} can only be equipped by the acting character.`,
    };
  }
  return useStandardItem(actor, itemIndex, item, target);
}

/** Use an inventory item in the world or battle scene. */
export function useItem(
  player: PlayerState,
  itemIndex: number
): UseItemResult {
  const item = getInventoryItem(player, itemIndex, "useItem");
  if (item.id === "chimaeraWing") {
    if (player.position.inDungeon) {
      return { used: false, message: "Cannot use Chimaera Wing inside a dungeon!" };
    }
    player.inventory.splice(itemIndex, 1);
    return {
      used: true,
      message: "The Chimaera Wing glows and whisks you away!",
      teleport: true,
    };
  }

  if (item.type === "mount") {
    const mount = item.mountId ? getMount(item.mountId) : undefined;
    if (!mount) return { used: false, message: "Unknown mount." };
    player.mountId = mount.id;
    return { used: true, message: `You mount the ${mount.name}!` };
  }

  return useStandardItem(player, itemIndex, item);
}

/** Allocate one pending stat point to the given ability. Returns true if allocated. */
export function allocateStatPoint(
  player: ProgressingActorState,
  stat: keyof PlayerStats
): boolean {
  return allocateProgressionStatPoint(player, stat);
}

/**
 * Perform a short rest in the overworld. Restores up to 50% of max HP and 50% of max MP,
 * capped at the player's current maximum. Decrements shortRestsRemaining.
 * Returns the actual amounts restored.
 */
export function shortRest(player: PlayerState): { hpRestored: number; mpRestored: number } {
  const hpRestore = Math.floor(player.maxHp * 0.5);
  const mpRestore = Math.floor(player.maxMp * 0.5);
  const actualHp = Math.min(hpRestore, player.maxHp - player.hp);
  const actualMp = Math.min(mpRestore, player.maxMp - player.mp);
  player.hp += actualHp;
  player.mp += actualMp;
  player.shortRestsRemaining--;
  resetEscapePenalty(player);
  return { hpRestored: actualHp, mpRestored: actualMp };
}

/** Cast a heal or utility spell outside of combat. Returns result. */
export function castSpellOutsideCombat(
  player: PlayerState,
  spellId: string
): { success: boolean; message: string; teleport?: boolean; healingRoll?: ResolvedEffectRoll } {
  const spell = getSpell(spellId);
  if (!spell) return { success: false, message: "Unknown spell!" };
  if (!canActorUseSpell(player, spellId)) {
    return { success: false, message: "This spell has not been learned!" };
  }

  if (spell.type === "damage") {
    return { success: false, message: "Cannot use damage spells outside battle!" };
  }

  if (player.mp < spell.mpCost) {
    return { success: false, message: "Not enough MP!" };
  }

  // Teleport spell — signal to scene to show town picker
  if (spellId === "teleport") {
    if (player.position.inDungeon) {
      return { success: false, message: "Cannot teleport from inside a dungeon!" };
    }
    return { success: true, message: "Choose a destination...", teleport: true };
  }

  if (spell.type === "heal") {
    if (player.hp >= player.maxHp) {
      return { success: false, message: "HP is already full!" };
    }
    const healingRoll = rollEffectDice(spell.damageCount, spell.damageDie as DieType);
    const actualHeal = Math.min(healingRoll.amount, player.maxHp - player.hp);
    player.hp += actualHeal;
    player.mp -= spell.mpCost;
    return {
      success: true,
      message: `${spell.name} healed ${actualHeal} HP! (${spell.mpCost} MP)`,
      healingRoll: captureEffectApplication(healingRoll, actualHeal, "Maximum HP"),
    };
  }

  if (spell.type === "utility") {
    player.mp -= spell.mpCost;
    return { success: true, message: `${spell.name} cast! (${spell.mpCost} MP)` };
  }

  return { success: false, message: "Cannot use this spell here." };
}

/** Use a heal or utility ability outside of combat. Returns result. */
export function useAbilityOutsideCombat(
  player: PlayerState,
  abilityId: string,
  deferHeroLevelUps = false,
): { success: boolean; message: string; teleport?: boolean; evac?: boolean; healingRoll?: ResolvedEffectRoll } {
  const ability = getAbility(abilityId);
  if (!ability) return { success: false, message: "Unknown ability!" };
  if (!canActorUseAbility(player, abilityId)) {
    return { success: false, message: "This ability has not been learned!" };
  }

  if (ability.type === "damage") {
    return { success: false, message: "Cannot use damage abilities outside battle!" };
  }

  if (player.mp < ability.mpCost) {
    return { success: false, message: "Not enough MP!" };
  }

  // Fast Travel ability — signal to scene to show town picker
  if (abilityId === "fastTravel") {
    if (player.position.inDungeon) {
      return { success: false, message: "Cannot fast travel from inside a dungeon!" };
    }
    return { success: true, message: "Choose a destination...", teleport: true };
  }

  // Evac ability — signal to scene to teleport to dungeon entrance
  if (abilityId === "evac") {
    if (!player.position.inDungeon) {
      return { success: false, message: "Evac can only be used inside a dungeon!" };
    }
    player.mp -= ability.mpCost;
    return { success: true, message: "You teleport to the dungeon entrance!", evac: true };
  }

  // Short Rest ability — usable in the overworld wilds
  if (abilityId === "shortRest") {
    if (player.position.inDungeon || player.position.inCity) {
      return { success: false, message: "Short Rest can only be used in the wilds!" };
    }
    if (player.shortRestsRemaining <= 0) {
      return { success: false, message: "No short rests remaining! Rest at an inn to refill." };
    }
    if (player.hp >= player.maxHp && player.mp >= player.maxMp && (player.pendingLevelUps ?? 0) <= 0) {
      return { success: false, message: "HP and MP are already full!" };
    }
    const { hpRestored, mpRestored } = shortRest(player);
    const levelResult = deferHeroLevelUps ? null : processPendingLevelUps(player);
    let msg = `Short Rest! Recovered ${hpRestored} HP and ${mpRestored} MP. (${player.shortRestsRemaining} rests left)`;
    if (levelResult?.leveledUp) {
      msg += ` 🎉 LEVEL UP to ${levelResult.newLevel}!`;
      for (const sp of levelResult.newSpells) { msg += ` ✦ ${sp.name}!`; }
      for (const ab of levelResult.newAbilities) { msg += ` ⚡ ${ab.name}!`; }
      if (levelResult.asiGained > 0) { msg += ` ★ +${levelResult.asiGained} stat points!`; }
    }
    return { success: true, message: msg };
  }

  if (ability.type === "heal") {
    if (player.hp >= player.maxHp) {
      return { success: false, message: "HP is already full!" };
    }
    const healingRoll = rollEffectDice(ability.damageCount, ability.damageDie as DieType);
    const actualHeal = Math.min(healingRoll.amount, player.maxHp - player.hp);
    player.hp += actualHeal;
    player.mp -= ability.mpCost;
    return {
      success: true,
      message: `${ability.name} healed ${actualHeal} HP! (${ability.mpCost} MP)`,
      healingRoll: captureEffectApplication(healingRoll, actualHeal, "Maximum HP"),
    };
  }

  if (ability.type === "utility") {
    player.mp -= ability.mpCost;
    return { success: true, message: `${ability.name} used! (${ability.mpCost} MP)` };
  }

  return { success: false, message: "Cannot use this ability here." };
}
