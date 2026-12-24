import { CITIES, DUNGEONS, MAP_HEIGHT, MAP_WIDTH, WORLD_HEIGHT, WORLD_WIDTH } from "../data/map";
import { ITEMS, type Item } from "../data/items";
import { MOUNTS } from "../data/mounts";
import { getBoss } from "../data/monsters";
import { getIslandForCity } from "../data/nautical";
import {
  MAIN_QUEST_ID, QUEST_IDS, QUESTS, RECRUIT_GUARDIAN_QUEST_ID, RECRUIT_MYSTIC_QUEST_ID, RECRUIT_SCOUT_QUEST_ID,
  type QuestId, type QuestStatus,
} from "../data/quests";
import { createSeededRandom } from "../utils/seededRandom";
import { beginAchievementDebugMutation, endAchievementDebugMutation, suppressCurrentlyMetAchievements } from "./achievements";
import { getPlayerClass, PLAYER_CLASSES } from "./classes";
import { createCodex, recordDefeat } from "./codex";
import { getNewGameCutsceneIds, markCutsceneSeen } from "./cutscenes";
import { CYCLE_LENGTH } from "./daynight";
import { reconcileFeatureDiscovery } from "./featureDiscovery";
import { createGatheringState } from "./gathering";
import { createMinigameState } from "./minigameState";
import { synchronizeCompanionRecruitment } from "./party";
import { allocateStatPoint, awardXP, createPlayer, processPendingLevelUps, useItem, xpForLevel, type PlayerState } from "./player";
import { setQuestState } from "./questDebug";
import { getQuestProgress, reconcileQuestState } from "./quests";
import { objectiveRequired } from "./questState";
import { createCurrentSaveData, type SaveData } from "./save";
import { createWeatherState, WeatherType } from "./weather";

const MAIN_STAGES = QUESTS[MAIN_QUEST_ID].stages;
/** Phase 1 is the first chapter; the last phase is the world after the story. */
export const CAMPAIGN_PHASES: readonly string[] = [...MAIN_STAGES.map(({ title }) => title), "After the story"];
/** What "later in the game" means when no phase is asked for. */
const FIRST_LATE_PHASE = 3;
const PHASE_LEVELS = [2, 4, 7, 10, 12, 15, 17, 20] as const;
const RECRUIT_QUESTS: readonly QuestId[] = [RECRUIT_GUARDIAN_QUEST_ID, RECRUIT_SCOUT_QUEST_ID, RECRUIT_MYSTIC_QUEST_ID];
const MAX_SEED = 10_000;
const TEST_HERO = /^Test \d+-\d+$/;

export interface RandomCampaign {
  readonly phase: number;
  readonly seed: number;
  readonly data: SaveData;
  readonly summary: readonly string[];
}

export type CampaignRequest = { readonly phase: number; readonly seed: number } | { readonly error: string };

/** Generated heroes are named after their phase and seed, so any of them can be rebuilt. */
export function isRandomCampaignHero(name: string): boolean {
  return TEST_HERO.test(name);
}

/** Read "[phase] [seed]"; anything left out is rolled. */
export function parseCampaignRequest(args: string, random: () => number): CampaignRequest {
  const [phaseText, seedText, ...extra] = args.trim().split(/\s+/).filter(Boolean);
  const phase = phaseText === undefined || phaseText === "any"
    ? FIRST_LATE_PHASE + Math.floor(random() * (CAMPAIGN_PHASES.length - FIRST_LATE_PHASE + 1))
    : Number(phaseText);
  const seed = seedText === undefined ? Math.floor(random() * MAX_SEED) : Number(seedText);
  const valid = Number.isInteger(phase) && phase >= 1 && phase <= CAMPAIGN_PHASES.length
    && Number.isInteger(seed) && seed >= 0 && seed < MAX_SEED && extra.length === 0;
  return valid
    ? { phase, seed }
    : { error: `Usage: /jump [1-${CAMPAIGN_PHASES.length}|any] [seed 0-${MAX_SEED - 1}]` };
}

class Dice {
  readonly random: () => number;

  constructor(seed: number, phase: number) {
    this.random = createSeededRandom(seed, `campaign:${phase}`);
    // Neighbouring seeds start close together; a few rolls spread them out.
    for (let index = 0; index < 8; index++) this.random();
  }

  chance(odds: number): boolean { return this.random() < odds; }
  between(low: number, high: number): number { return low + Math.floor(this.random() * (high - low + 1)); }
  pick<T>(values: readonly T[]): T { return values[this.between(0, values.length - 1)]!; }
  shuffle<T>(values: readonly T[]): T[] {
    return values.map((value) => ({ value, order: this.random() })).sort((a, b) => a.order - b.order).map(({ value }) => value);
  }
}

function setQuest(
  player: PlayerState, questId: QuestId, target: number | QuestStatus, defeatedBosses: Set<string>, doneInStage = 0,
): void {
  const { stages } = QUESTS[questId];
  const reached = target === "completed" ? stages.length : typeof target === "number" ? target : 0;
  const past = stages.slice(0, reached).flatMap(({ objectives }) => objectives);
  const current = (stages[reached]?.objectives ?? []).slice(0, doneInStage);
  for (const { type, targetId } of [...past, ...current]) {
    if (type === "defeat" && getBoss(targetId)) defeatedBosses.add(targetId);
  }
  setQuestState(player, questId, target, defeatedBosses);
  const progress = getQuestProgress(player, questId);
  for (const objective of current) progress.objectives[objective.id] = objectiveRequired(objective);
  reconcileQuestState(player, defeatedBosses);
}

function rollQuests(player: PlayerState, phase: number, dice: Dice, defeatedBosses: Set<string>): void {
  const stage = phase - 1;
  const objectives = MAIN_STAGES[stage]?.objectives.length ?? 1;
  setQuest(player, MAIN_QUEST_ID, stage < MAIN_STAGES.length ? stage : "completed", defeatedBosses, dice.between(0, objectives - 1));
  for (const objective of QUESTS[MAIN_QUEST_ID].optionalObjectives ?? []) {
    if (stage > objective.unlockStage && dice.chance(0.5)) defeatedBosses.add(objective.targetId);
  }

  const companions = Math.max(dice.between(0, RECRUIT_QUESTS.length), phase >= 5 ? 2 : phase >= 3 ? 1 : 0);
  const recruits = dice.shuffle(RECRUIT_QUESTS);
  for (const questId of recruits.slice(0, companions)) setQuest(player, questId, "completed", defeatedBosses);

  const open = dice.shuffle(QUEST_IDS.filter((questId) => questId !== MAIN_QUEST_ID
    && !recruits.slice(0, companions).includes(questId) && (QUESTS[questId].unlockMainStage ?? 0) <= stage));
  open.forEach((questId, index) => {
    // Two quests are always under way; the rest may be finished, started or still waiting to be found.
    const roll = index < 2 ? "active" : dice.pick(["locked", "active", "completed"] as const);
    if (roll === "active") setQuest(player, questId, dice.between(0, QUESTS[questId].stages.length - 1), defeatedBosses);
    else if (roll === "completed") setQuest(player, questId, "completed", defeatedBosses);
  });
}

function raiseLevel(player: PlayerState, level: number, dice: Dice): void {
  awardXP(player, Math.max(0, xpForLevel(level) - player.xp));
  processPendingLevelUps(player, dice.random);
  const { primaryStat } = getPlayerClass(player.appearanceId);
  for (const stat of [primaryStat, "constitution", "dexterity", "wisdom"] as const) {
    while (player.pendingStatPoints > 0 && allocateStatPoint(player, stat));
  }
}

function addItem(player: PlayerState, item: Item): number {
  return player.inventory.push({ ...item }) - 1;
}

function rollGear(player: PlayerState, phase: number, dice: Dice): void {
  const best = (type: Item["type"], accept: (item: Item) => boolean = () => true): Item | undefined => {
    const usable = ITEMS.filter((item) => item.type === type && item.cost > 0 && (item.levelReq ?? 1) <= player.level && accept(item))
      .sort((a, b) => b.effect - a.effect);
    return usable.length > 0 ? dice.pick(usable.slice(0, 3)) : undefined;
  };
  const nimble = player.stats.dexterity > player.stats.strength;
  for (const item of [best("weapon", (weapon) => !nimble || weapon.finesse === true) ?? best("weapon"), best("armor"), best("shield")]) {
    if (item) useItem(player, addItem(player, item));
  }
  for (const item of dice.shuffle(ITEMS.filter(({ type, cost, levelReq }) =>
    type === "consumable" && cost > 0 && (levelReq ?? 1) <= player.level)).slice(0, 4)) {
    for (let count = dice.between(1, 4); count > 0; count--) addItem(player, item);
  }
  player.gold += dice.between(200, 600) * phase;
  if (phase >= 3 && dice.chance(0.5)) {
    const mountId = dice.pick(MOUNTS).id;
    const item = ITEMS.find((entry) => entry.mountId === mountId);
    if (item && !player.inventory.some(({ id }) => id === item.id)) addItem(player, item);
  }
}

function placeHero(player: PlayerState, phase: number, dice: Dice): string {
  const towns = CITIES.filter(({ id }) => !getIslandForCity(id));
  const town = dice.pick(towns);
  Object.assign(player, {
    lastTownX: town.tileX, lastTownY: town.tileY, lastTownChunkX: town.chunkX, lastTownChunkY: town.chunkY,
  });
  const dungeon = dice.chance(0.25) ? dice.pick(DUNGEONS) : undefined;
  Object.assign(player.position, {
    inCity: false, cityId: "", cityChunkIndex: 0, inDungeon: false, dungeonId: "", dungeonLevel: 0,
    ...(dungeon
      ? { chunkX: dungeon.entranceChunkX, chunkY: dungeon.entranceChunkY, x: dungeon.entranceTileX, y: dungeon.entranceTileY }
      : { chunkX: town.chunkX, chunkY: town.chunkY, x: town.tileX, y: town.tileY }),
  });
  const chunks = Array.from({ length: WORLD_WIDTH * WORLD_HEIGHT }, (_value, index) =>
    [index % WORLD_WIDTH, Math.floor(index / WORLD_WIDTH)] as const);
  const known = dice.shuffle(chunks).slice(0, Math.round((chunks.length * phase) / CAMPAIGN_PHASES.length));
  for (const [chunkX, chunkY] of [...known, [town.chunkX, town.chunkY], [player.position.chunkX, player.position.chunkY]]) {
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) player.progression.exploredTiles[`${chunkX},${chunkY},${x},${y}`] = true;
    }
  }
  return (dungeon ?? town).name;
}

/** Roll a believable campaign at one point of the story. The same phase and seed always give the same campaign. */
export function createRandomCampaign(phase: number, seed: number): RandomCampaign {
  const dice = new Dice(seed, phase);
  const heroClass = dice.pick(PLAYER_CLASSES);
  const player = createPlayer(`Test ${phase}-${seed}`, {
    strength: 13, dexterity: 13, constitution: 13, intelligence: 12, wisdom: 12, charisma: 12, [heroClass.primaryStat]: 15,
  }, heroClass.id);
  // A new hero rolls these from shared randomness; pin them so the campaign can be replayed.
  player.gold = 0;
  player.progression.trapSeed = dice.between(1, 0xffff_ffff);
  player.progression.worldEvents.seed = dice.between(1, 0xffff_fffe);
  player.progression.gathering = createGatheringState(dice.between(1, 0xffff_fffe));
  player.progression.minigames = createMinigameState(player.progression.trapSeed);
  const defeatedBosses = new Set<string>();
  const codex = createCodex();
  beginAchievementDebugMutation(player);
  try {
    player.progression.tutorial.completed = true;
    rollQuests(player, phase, dice, defeatedBosses);
    raiseLevel(player, Math.min(20, PHASE_LEVELS[phase - 1]! + dice.between(0, 2)), dice);
    synchronizeCompanionRecruitment(player);
    rollGear(player, phase, dice);
    for (const id of defeatedBosses) recordDefeat(codex, getBoss(id)!, true, []);
    // Scenes the hero must already have watched to be here.
    for (const id of getNewGameCutsceneIds(player, defeatedBosses)) markCutsceneSeen(player.progression, id);
  } finally {
    endAchievementDebugMutation(player);
  }
  const place = placeHero(player, phase, dice);
  player.hp = player.maxHp;
  player.mp = player.maxMp;
  reconcileFeatureDiscovery(player, codex, { silent: true });
  suppressCurrentlyMetAchievements({ player, defeatedBosses, codex });

  const weather = createWeatherState();
  weather.current = dice.pick([WeatherType.Clear, WeatherType.Clear, WeatherType.Rain, WeatherType.Fog, WeatherType.Storm]);
  const data = createCurrentSaveData(player, defeatedBosses, codex, player.appearanceId, dice.between(0, CYCLE_LENGTH - 1), weather);
  const named = (status: QuestStatus): string => QUEST_IDS.filter((id) => getQuestProgress(player, id).status === status)
    .map((id) => QUESTS[id].name).join(", ") || "none";
  return {
    phase, seed, data,
    summary: [
      `Phase ${phase}: ${CAMPAIGN_PHASES[phase - 1]} (replay with /jump ${phase} ${seed})`,
      `Hero: level ${player.level} ${heroClass.label}, near ${place}`,
      `Party: ${player.party.companions.map(({ name }) => name).join(", ") || "alone"}`,
      `Active quests: ${named("active")}`,
      `Finished quests: ${named("completed")}`,
      `Bosses beaten: ${[...defeatedBosses].map((id) => getBoss(id)!.name).join(", ") || "none"}`,
    ],
  };
}
