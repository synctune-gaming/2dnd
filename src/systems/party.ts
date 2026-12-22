import {
  COMPANION_IDS,
  getCompanionDefinition,
  isCompanionId,
  type CompanionControlMode,
  type CompanionId,
  type CompanionLoadout,
} from "../data/companions";
import { getAbility } from "../data/abilities";
import { resetEscapePenalty } from "./escape";
import { getAllTowns } from "../data/chunks";
import { getArmorPhysicalProfile, getItem, type Item } from "../data/items";
import type { PhysicalProfile } from "../data/damageTypes";
import { getSpell } from "../data/spells";
import { TALENTS, isTotalLevelTalent } from "../data/talents";
import { abilityModifier } from "./dice";
import {
  createBattleActionSource,
  type BattleActionSource,
} from "./battleActions";
import { getClassAbilities, getClassSpells, getPlayerClass } from "./classes";
import { discardPendingLevelUps } from "./classProgression";
import { bindActorProgressionOwner, getActorLevelCap } from "./epicProgressionPolicy";
import { EPIC_TALENTS } from "../data/epicProgression";
import {
  createPartyCombatant,
  HERO_COMBATANT_ID,
  type BattleCombatantId,
  type BattleResult,
  type PartyCombatant,
} from "./groupCombat";
import {
  awardXP,
  getArmorClass,
  processPendingLevelUps,
  xpForLevel,
  type CombatActorState,
  type PlayerState,
  type ProgressingActorState,
  type PlayerStats,
} from "./player";
import {
  clearAllEffects,
  normalizeActiveEffects,
  type ActiveStatusEffect,
} from "./statusEffects";
import { normalizeGambitRules, type GambitRule } from "./gambits";
import { getItemTransferRestriction } from "./inventory";
import { replayQuestCompletionActions } from "./quests";
import {
  STANDARD_DIFFICULTY_RULES,
  getCampaignDifficultyRules,
  type DifficultyRules,
} from "./difficulty";
import { normalizeSavedInventory, relinkSavedEquipment } from "./saveActor";

export const MAX_ACTIVE_COMPANIONS = 3;

export interface CompanionState extends CombatActorState {
  classProgression?: never;
  id: CompanionId;
  xp: number;
  pendingStatPoints: number;
  pendingLevelUps: number;
  customAppearance: {
    skinColor: number;
    hairStyle: number;
    hairColor: number;
  };
  controlMode: CompanionControlMode;
  gambits: GambitRule[];
  dialogueCursor: number;
}

export interface PartyState {
  companions: CompanionState[];
  activeCompanionIds: CompanionId[];
}

export type PartyMemberId = "hero" | CompanionId;

export interface RecruitCompanionResult {
  recruited: boolean;
  companion?: CompanionState;
  message: string;
}

export interface PartyMutationResult {
  changed: boolean;
  message: string;
}

export interface TransferPartyItemResult {
  transferred: boolean;
  message: string;
}

export interface PartyVictoryDistribution {
  xpRecipientIds: BattleCombatantId[];
  penalizedIds: BattleCombatantId[];
}

export interface PartyRestResult {
  leveledActorIds: PartyMemberId[];
  actors: Array<{
    id: PartyMemberId;
    name: string;
    result: ReturnType<typeof processPendingLevelUps>;
  }>;
}

export interface PartyDefeatActorResult {
  combatantId: BattleCombatantId;
  name: string;
  level: number;
  xpBefore: number;
  xpAfter: number;
  xpLost: number;
  restoredHp: number;
  restoredMp: number;
}

export interface PartyDefeatRecoveryLocation {
  name: string;
  x: number;
  y: number;
  chunkX: number;
  chunkY: number;
}

export interface PartyDefeatResult {
  actors: PartyDefeatActorResult[];
  goldBefore: number;
  goldAfter: number;
  goldLost: number;
  recoveryLocation: PartyDefeatRecoveryLocation;
}

export function createPartyState(): PartyState {
  return {
    companions: [],
    activeCompanionIds: [],
  };
}

export function xpFloorForLevel(level: number): number {
  return level <= 1 ? 0 : xpForLevel(level);
}

function applyClassBoosts(
  baseStats: PlayerStats,
  classId: string,
): PlayerStats {
  const stats = { ...baseStats };
  const playerClass = getPlayerClass(classId);
  for (const [key, value] of Object.entries(playerClass.statBoosts)) {
    stats[key as keyof PlayerStats] += value ?? 0;
  }
  return stats;
}

function selectLoadout(
  loadouts: CompanionLoadout[],
  level: number,
): CompanionLoadout {
  return loadouts.reduce((selected, candidate) =>
    candidate.minLevel <= level && candidate.minLevel >= selected.minLevel
      ? candidate
      : selected
  );
}

function getInventoryCopy(itemIds: string[]): Item[] {
  return itemIds.flatMap((itemId) => {
    const item = getItem(itemId);
    return item ? [{ ...item }] : [];
  });
}

function getEquippedItem(
  inventory: Item[],
  itemId: string | undefined,
): Item | null {
  return itemId
    ? inventory.find((item) => item.id === itemId) ?? null
    : null;
}

function getKnownTalents(classId: string, level: number): string[] {
  return TALENTS.filter((talent) =>
    talent.levelRequired <= level
    && (isTotalLevelTalent(talent) || talent.classRestriction?.includes(classId))
  ).map((talent) => talent.id);
}

export function createCompanionState(
  companionId: CompanionId,
  level: number,
  owner?: Pick<PlayerState, "newGamePlus">,
): CompanionState {
  const definition = getCompanionDefinition(companionId);
  if (!definition) {
    throw new Error(`[party] Unknown companion definition: ${companionId}`);
  }
  const safeLevel = Math.min(Math.max(Math.trunc(level), 1), getActorLevelCap(owner ?? {}));
  const playerClass = getPlayerClass(definition.classId);
  const stats = applyClassBoosts(definition.baseStats, definition.classId);
  const conModifier = abilityModifier(stats.constitution);
  const intModifier = abilityModifier(stats.intelligence);
  let maxHp = Math.max(10, 25 + conModifier * 3);
  let maxMp = Math.max(4, 8 + intModifier * 2);
  const averageHitDie = Math.floor(playerClass.hitDie / 2) + 1;
  for (let currentLevel = 2; currentLevel <= safeLevel; currentLevel++) {
    maxHp += Math.max(1, (currentLevel > 20 ? 5 : averageHitDie) + conModifier);
    maxMp += Math.max(1, 2 + intModifier);
  }

  const knownTalents = getKnownTalents(definition.classId, safeLevel);
  if (owner?.newGamePlus) {
    knownTalents.push(...EPIC_TALENTS.filter((talent) => talent.levelRequired <= safeLevel).map((talent) => talent.id));
  }
  for (const talent of TALENTS) {
    if (!knownTalents.includes(talent.id)) continue;
    maxHp += talent.maxHpBonus ?? 0;
    maxMp += talent.maxMpBonus ?? 0;
  }

  const knownSpells = getClassSpells(definition.classId).filter((spellId) => {
    const spell = getSpell(spellId);
    return spell !== undefined && spell.levelRequired <= safeLevel;
  });
  const knownAbilities = getClassAbilities(definition.classId).filter(
    (abilityId) => {
      const ability = getAbility(abilityId);
      return ability !== undefined && ability.levelRequired <= safeLevel;
    },
  );
  const loadout = selectLoadout(definition.loadouts, safeLevel);
  const inventory = getInventoryCopy(loadout.itemIds);

  const companion: CompanionState = {
    id: companionId,
    name: definition.name,
    level: safeLevel,
    xp: xpFloorForLevel(safeLevel),
    hp: maxHp,
    maxHp,
    mp: maxMp,
    maxMp,
    stats,
    pendingStatPoints: 0,
    pendingLevelUps: 0,
    inventory,
    knownSpells,
    knownAbilities,
    knownTalents,
    equippedWeapon: getEquippedItem(inventory, loadout.equippedWeaponId),
    equippedOffHand: null,
    equippedArmor: getEquippedItem(inventory, loadout.equippedArmorId),
    equippedShield: getEquippedItem(inventory, loadout.equippedShieldId),
    appearanceId: definition.classId,
    customAppearance: { ...definition.customAppearance },
    activeEffects: [],
    controlMode: "manual",
    gambits: [],
    dialogueCursor: 0,
  };
  if (owner) bindActorProgressionOwner(companion, () => owner);
  return companion;
}

export function recruitCompanion(
  player: PlayerState,
  targetId: string,
): RecruitCompanionResult {
  if (!isCompanionId(targetId)) {
    return {
      recruited: false,
      message: `Unknown companion: ${targetId}`,
    };
  }
  const existing = player.party.companions.find(
    (companion) => companion.id === targetId,
  );
  if (existing) {
    return {
      recruited: false,
      companion: existing,
      message: `${existing.name} is already recruited.`,
    };
  }

  const companion = createCompanionState(targetId, player.level, player);
  player.party.companions.push(companion);
  if (player.party.activeCompanionIds.length < MAX_ACTIVE_COMPANIONS) {
    player.party.activeCompanionIds.push(targetId);
  }
  return {
    recruited: true,
    companion,
    message: `${companion.name} joined the party!`,
  };
}

export function setCompanionActive(
  party: PartyState,
  targetId: string,
  active: boolean,
): PartyMutationResult {
  if (!isCompanionId(targetId)) {
    return { changed: false, message: `Unknown companion: ${targetId}` };
  }

  const companion = party.companions.find((entry) => entry.id === targetId);
  if (!companion) {
    return { changed: false, message: `${targetId} is not recruited.` };
  }
  const currentIndex = party.activeCompanionIds.indexOf(targetId);
  if (!active) {
    if (currentIndex < 0) {
      return { changed: false, message: `${companion.name} is already inactive.` };
    }
    party.activeCompanionIds.splice(currentIndex, 1);
    return { changed: true, message: `${companion.name} left the active party.` };
  }
  if (currentIndex >= 0) {
    return { changed: false, message: `${companion.name} is already active.` };
  }
  if (party.activeCompanionIds.length >= MAX_ACTIVE_COMPANIONS) {
    return { changed: false, message: "The active party is full." };
  }
  party.activeCompanionIds.push(targetId);
  return { changed: true, message: `${companion.name} joined the active party.` };
}

export function moveActiveCompanion(
  party: PartyState,
  companionId: CompanionId,
  direction: -1 | 1,
): PartyMutationResult {
  const index = party.activeCompanionIds.indexOf(companionId);
  const targetIndex = index + direction;
  if (
    index < 0
    || targetIndex < 0
    || targetIndex >= party.activeCompanionIds.length
  ) {
    return { changed: false, message: "Active order cannot move further." };
  }
  const [moved] = party.activeCompanionIds.splice(index, 1);
  party.activeCompanionIds.splice(targetIndex, 0, moved!);
  return { changed: true, message: "Active party order updated." };
}

function getPartyMember(
  player: PlayerState,
  memberId: PartyMemberId,
): CombatActorState | undefined {
  return memberId === "hero"
    ? player
    : player.party.companions.find((companion) => companion.id === memberId);
}

export function transferPartyItem(
  player: PlayerState,
  fromId: PartyMemberId,
  toId: PartyMemberId,
  itemIndex: number,
): TransferPartyItemResult {
  if (fromId === toId) {
    return { transferred: false, message: "Choose a different party member." };
  }
  const source = getPartyMember(player, fromId);
  const target = getPartyMember(player, toId);
  if (!source || !target) {
    return { transferred: false, message: "Party member is unavailable." };
  }
  const item = source.inventory[itemIndex];
  if (!item) {
    return { transferred: false, message: "Item is unavailable." };
  }
  const restriction = getItemTransferRestriction(source, item);
  if (restriction) {
    return {
      transferred: false,
      message: restriction,
    };
  }
  source.inventory.splice(itemIndex, 1);
  target.inventory.push(item);
  return {
    transferred: true,
    message: `${item.name} transferred.`,
  };
}

function getActiveCompanionStates(party: PartyState): CompanionState[] {
  return party.activeCompanionIds.flatMap((companionId) => {
    const companion = party.companions.find(
      (entry) => entry.id === companionId && entry.hp > 0,
    );
    return companion ? [companion] : [];
  });
}

export function createActivePartyCombatants(
  party: PartyState,
): PartyCombatant[] {
  return getActiveCompanionStates(party).map((companion) =>
    createPartyCombatant(
      {
        id: companion.id,
        name: companion.name,
        get hp(): number {
          return companion.hp;
        },
        set hp(value: number) {
          companion.hp = value;
        },
        get maxHp(): number {
          return companion.maxHp;
        },
        stats: companion.stats,
        get activeEffects(): ActiveStatusEffect[] {
          return companion.activeEffects;
        },
        set activeEffects(value: ActiveStatusEffect[]) {
          companion.activeEffects = value;
        },
        getArmorClass: (defendBonus: number): number =>
          getArmorClass(companion, defendBonus),
        getPhysicalProfile: (): PhysicalProfile | undefined =>
          getArmorPhysicalProfile(companion.equippedArmor),
      },
      "companion",
    )
  );
}

export function createPartyActionSources(
  party: PartyState,
  combatants: PartyCombatant[],
): BattleActionSource[] {
  return combatants.flatMap((combatant) => {
    const companion = party.companions.find(
      (entry) => entry.id === combatant.sourceId,
    );
    return companion
      ? [createBattleActionSource(combatant, companion)]
      : [];
  });
}

export function applyKnockoutXpPenalty(
  actor: ProgressingActorState,
  rules: DifficultyRules = STANDARD_DIFFICULTY_RULES,
): void {
  if (rules.defeatXpPenalty === "none") return;
  actor.xp = xpFloorForLevel(actor.level);
  discardPendingLevelUps(actor);
}

export function isPartyMemberId(value: unknown): value is PartyMemberId {
  return value === "hero" || isCompanionId(value);
}

export function getCompanion(
  party: PartyState,
  companionId: CompanionId,
): CompanionState | undefined {
  return party.companions.find((companion) => companion.id === companionId);
}

export function getRecruitedCompanionIds(party: PartyState): CompanionId[] {
  return COMPANION_IDS.filter((companionId) =>
    party.companions.some((companion) => companion.id === companionId)
  );
}

export function synchronizeCompanionRecruitment(
  player: PlayerState,
): RecruitCompanionResult[] {
  const recruited: RecruitCompanionResult[] = [];
  replayQuestCompletionActions(
    player.progression.quests,
    (action) => {
      const result = recruitCompanion(player, action.targetId);
      if (result.recruited) recruited.push(result);
    },
    "recruitCompanion",
  );
  return recruited;
}

function getCompanionByCombatantId(
  party: PartyState,
  combatantId: BattleCombatantId,
): CompanionState | undefined {
  const prefix = "party:companion:";
  if (!combatantId.startsWith(prefix)) return undefined;
  const companionId = combatantId.slice(prefix.length);
  return isCompanionId(companionId)
    ? getCompanion(party, companionId)
    : undefined;
}

function getProgressingActorByCombatantId(
  player: PlayerState,
  combatantId: BattleCombatantId,
): ProgressingActorState | undefined {
  return combatantId === HERO_COMBATANT_ID
    ? player
    : getCompanionByCombatantId(player.party, combatantId);
}

export function distributePartyVictory(
  player: PlayerState,
  result: BattleResult,
): PartyVictoryDistribution {
  bindPartyProgression(player);
  const rules = getCampaignDifficultyRules(player);
  player.gold += result.rewards.gold;
  const knockedOutIds = [...new Set(result.knockedOutPartyIds)];
  const penalizedIds = rules.defeatXpPenalty === "none" ? [] : knockedOutIds;
  for (const combatantId of penalizedIds) {
    const actor = getProgressingActorByCombatantId(player, combatantId);
    if (actor) applyKnockoutXpPenalty(actor, rules);
  }

  const xpRecipientIds = [
    ...new Set(
      result.survivingPartyIds.filter(
        (combatantId) => !knockedOutIds.includes(combatantId),
      ),
    ),
  ];
  for (const combatantId of xpRecipientIds) {
    const actor = getProgressingActorByCombatantId(player, combatantId);
    if (actor) awardXP(actor, result.rewards.xp);
  }
  return { xpRecipientIds, penalizedIds };
}

export function applyPartyDefeat(
  player: PlayerState,
  knockedOutPartyIds: BattleCombatantId[],
): PartyDefeatResult {
  const rules = getCampaignDifficultyRules(player);
  const actorIds = [...new Set(knockedOutPartyIds)];
  const actors: PartyDefeatActorResult[] = [];
  for (const combatantId of actorIds) {
    const actor = getProgressingActorByCombatantId(player, combatantId);
    if (!actor) {
      throw new Error(
        `[party] Unknown knocked-out combatant: ${combatantId}`,
      );
    }
    const xpBefore = actor.xp;
    applyKnockoutXpPenalty(actor, rules);
    actor.hp = Math.max(1, Math.floor(actor.maxHp * rules.defeatRecoveryMultiplier));
    actor.mp = Math.floor(actor.maxMp * rules.defeatRecoveryMultiplier);
    clearAllEffects(actor.activeEffects);
    actors.push({
      combatantId,
      name: actor.name,
      level: actor.level,
      xpBefore,
      xpAfter: actor.xp,
      xpLost: Math.max(0, xpBefore - actor.xp),
      restoredHp: actor.hp,
      restoredMp: actor.mp,
    });
  }
  const goldBefore = player.gold;
  player.gold = Math.floor(player.gold * rules.defeatGoldRetention);
  const recoveryLocation: PartyDefeatRecoveryLocation = {
    name: "Willowdale",
    x: player.lastTownX ?? 2,
    y: player.lastTownY ?? 2,
    chunkX: player.lastTownChunkX ?? 4,
    chunkY: player.lastTownChunkY ?? 2,
  };
  const town = getAllTowns().find((candidate) =>
    candidate.x === recoveryLocation.x
    && candidate.y === recoveryLocation.y
    && candidate.chunkX === recoveryLocation.chunkX
    && candidate.chunkY === recoveryLocation.chunkY
  );
  if (town) recoveryLocation.name = town.name;
  player.position.x = recoveryLocation.x;
  player.position.y = recoveryLocation.y;
  player.position.chunkX = recoveryLocation.chunkX;
  player.position.chunkY = recoveryLocation.chunkY;
  player.position.inDungeon = false;
  player.position.dungeonId = "";
  player.position.dungeonLevel = 0;
  player.position.inCity = false;
  player.position.cityId = "";
  player.position.cityChunkIndex = 0;
  player.progression.nautical.sailing = false;
  player.progression.nautical.pendingMerchantRoute = null;
  player.progression.nautical.pendingHazard = null;
  player.progression.nautical.pendingEncounter = null;
  return {
    actors,
    goldBefore,
    goldAfter: player.gold,
    goldLost: goldBefore - player.gold,
    recoveryLocation,
  };
}

export function restPartyAtInn(player: PlayerState, deferHeroLevelUps = false): PartyRestResult {
  bindPartyProgression(player);
  const leveledActorIds: PartyMemberId[] = [];
  const actors: Array<{
    id: PartyMemberId;
    state: ProgressingActorState;
  }> = [
    { id: "hero", state: player },
    ...player.party.companions.map((companion) => ({
      id: companion.id,
      state: companion,
    })),
  ];
  const actorResults: PartyRestResult["actors"] = [];
  for (const actor of actors) {
    actor.state.hp = actor.state.maxHp;
    actor.state.mp = actor.state.maxMp;
    clearAllEffects(actor.state.activeEffects);
    const result = actor.id === "hero" && deferHeroLevelUps
      ? { leveledUp: false, newLevel: player.level, newSpells: [], newAbilities: [], newTalents: [], asiGained: 0 }
      : processPendingLevelUps(actor.state);
    actor.state.hp = actor.state.maxHp;
    actor.state.mp = actor.state.maxMp;
    actorResults.push({
      id: actor.id,
      name: actor.state.name,
      result,
    });
    if (result.leveledUp) {
      leveledActorIds.push(actor.id);
    }
  }
  player.shortRestsRemaining = 2;
  resetEscapePenalty(player);
  return { leveledActorIds, actors: actorResults };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readInteger(
  value: unknown,
  fallback: number,
  minimum = Number.MIN_SAFE_INTEGER,
  maximum = Number.MAX_SAFE_INTEGER,
): number {
  return typeof value === "number" && Number.isInteger(value)
    ? Math.min(Math.max(value, minimum), maximum)
    : fallback;
}

function normalizeStats(
  value: unknown,
  fallback: PlayerStats,
): PlayerStats {
  if (!isRecord(value)) return { ...fallback };
  const readStat = (key: keyof PlayerStats): number =>
    readInteger(value[key], fallback[key], 1, 30);
  return {
    strength: readStat("strength"),
    dexterity: readStat("dexterity"),
    constitution: readStat("constitution"),
    intelligence: readStat("intelligence"),
    wisdom: readStat("wisdom"),
    charisma: readStat("charisma"),
  };
}

function normalizeKnownIds(
  value: unknown,
  isKnown: (id: string) => boolean,
  fallback: string[],
): string[] {
  if (!Array.isArray(value)) return [...fallback];
  return [
    ...new Set(
      value.filter(
        (entry): entry is string =>
          typeof entry === "string" && isKnown(entry),
      ),
    ),
  ];
}

function normalizeCustomAppearance(
  value: unknown,
  fallback: CompanionState["customAppearance"],
): CompanionState["customAppearance"] {
  if (!isRecord(value)) return { ...fallback };
  return {
    skinColor: readInteger(value["skinColor"], fallback.skinColor, 0, 0xffffff),
    hairStyle: readInteger(value["hairStyle"], fallback.hairStyle, 0, 3),
    hairColor: readInteger(value["hairColor"], fallback.hairColor, 0, 0xffffff),
  };
}

function normalizeCompanionState(
  value: unknown,
  owner?: Pick<PlayerState, "newGamePlus">,
): CompanionState | undefined {
  if (!isRecord(value) || !isCompanionId(value["id"])) return undefined;
  const level = readInteger(value["level"], 1, 1, getActorLevelCap(owner ?? {}));
  const fallback = createCompanionState(value["id"], level, owner);
  const maxHp = readInteger(value["maxHp"], fallback.maxHp, 1);
  const maxMp = readInteger(value["maxMp"], fallback.maxMp, 1);
  const inventory = normalizeSavedInventory(value["inventory"], fallback.inventory);
  const talentIds = new Set(TALENTS.map((talent) => talent.id));
  const companion: CompanionState = {
    ...fallback,
    xp: Math.max(
      xpFloorForLevel(level),
      readInteger(value["xp"], fallback.xp, 0),
    ),
    hp: readInteger(value["hp"], fallback.hp, 0, maxHp),
    maxHp,
    mp: readInteger(value["mp"], fallback.mp, 0, maxMp),
    maxMp,
    stats: normalizeStats(value["stats"], fallback.stats),
    pendingStatPoints: readInteger(
      value["pendingStatPoints"],
      fallback.pendingStatPoints,
      0,
    ),
    pendingLevelUps: readInteger(
      value["pendingLevelUps"],
      fallback.pendingLevelUps,
      0,
    ),
    inventory,
    knownSpells: normalizeKnownIds(
      value["knownSpells"],
      (id) => getSpell(id) !== undefined,
      fallback.knownSpells,
    ),
    knownAbilities: normalizeKnownIds(
      value["knownAbilities"],
      (id) => getAbility(id) !== undefined,
      fallback.knownAbilities,
    ),
    knownTalents: normalizeKnownIds(
      value["knownTalents"],
      (id) => talentIds.has(id) && (!EPIC_TALENTS.some((talent) => talent.id === id)
        || fallback.knownTalents.includes(id)),
      fallback.knownTalents,
    ),
    equippedWeapon: relinkSavedEquipment(
      inventory,
      value["equippedWeapon"],
      "weapon",
    ),
    equippedOffHand: relinkSavedEquipment(
      inventory,
      value["equippedOffHand"],
      "weapon",
    ),
    equippedArmor: relinkSavedEquipment(
      inventory,
      value["equippedArmor"],
      "armor",
    ),
    equippedShield: relinkSavedEquipment(
      inventory,
      value["equippedShield"],
      "shield",
    ),
    customAppearance: normalizeCustomAppearance(
      value["customAppearance"],
      fallback.customAppearance,
    ),
    activeEffects: normalizeActiveEffects(value["activeEffects"]),
    controlMode: value["controlMode"] === "gambit" ? "gambit" : "manual",
    gambits: normalizeGambitRules(value["gambits"]),
    dialogueCursor: readInteger(
      value["dialogueCursor"],
      fallback.dialogueCursor,
      0,
    ),
  };
  if (owner) bindActorProgressionOwner(companion, () => owner);
  return companion;
}

/** Bind every actor to current campaign authority without serializing a duplicate cycle/cap. */
export function bindPartyProgression(player: PlayerState): void {
  for (const companion of player.party.companions) {
    bindActorProgressionOwner(companion, () => player);
  }
}

export function normalizePartyState(value: unknown, owner?: Pick<PlayerState, "newGamePlus">): PartyState {
  if (!isRecord(value)) return createPartyState();
  const companions: CompanionState[] = [];
  const seen = new Set<CompanionId>();
  if (Array.isArray(value["companions"])) {
    for (const candidate of value["companions"]) {
      const companion = normalizeCompanionState(candidate, owner);
      if (!companion || seen.has(companion.id)) continue;
      seen.add(companion.id);
      companions.push(companion);
    }
  }

  const activeCompanionIds: CompanionId[] = [];
  if (Array.isArray(value["activeCompanionIds"])) {
    for (const candidate of value["activeCompanionIds"]) {
      if (
        !isCompanionId(candidate)
        || activeCompanionIds.includes(candidate)
        || !companions.some((companion) => companion.id === candidate)
        || activeCompanionIds.length >= MAX_ACTIVE_COMPANIONS
      ) {
        continue;
      }
      activeCompanionIds.push(candidate);
    }
  } else {
    activeCompanionIds.push(
      ...companions
        .slice(0, MAX_ACTIVE_COMPANIONS)
        .map((companion) => companion.id),
    );
  }

  return { companions, activeCompanionIds };
}
