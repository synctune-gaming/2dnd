/**
 * Save / Load game state to localStorage.
 */

import type { PlayerState } from "./player";
import type { CodexData } from "./codex";
import {
  normalizeCodexData,
  replayCodexUnlocks,
} from "./codex";
import type { WeatherState } from "./weather";
import { createWeatherState } from "./weather";
import {
  CITIES,
  Terrain,
  MAP_HEIGHT,
  MAP_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  getCity,
  getCityChunk,
  getDungeon,
  getDungeonLevelMap,
  getDungeonLevelSpawn,
  getDungeonTotalLevels,
  getTerrainAt,
  isWalkable,
} from "../data/map";
import { debugLog } from "../config";
import {
  LEGACY_TRAP_SEED,
  isTrapState,
  type TrapState,
} from "../data/traps";
import { normalizeActiveEffects } from "./statusEffects";
import {
  getHistoricalQuestSocialSourceIds,
  normalizeQuestLog,
} from "./quests";
import { normalizeSkillCheckRecords } from "./skillChecks";
import {
  normalizePartyState,
  synchronizeCompanionRecruitment,
} from "./party";
import {
  ensureLegacyCampaignEpilogueQueued,
  normalizePendingCutsceneIds,
  normalizeSeenCutsceneIds,
} from "./cutscenes";
import { normalizeTutorialProgress } from "./tutorial";
import {
  createBattleTimingSettings,
  normalizeBattleTimingSettings,
} from "./battleTimingSettings";
import { normalizeWorldEventState } from "./worldEvents";
import {
  createSocialState,
  normalizeSocialState,
} from "./reputation";
import { createDevotionState, normalizeDevotionState } from "./devotionState";
import { consumeHistoricalDevotionSources } from "./devotion";
import { normalizeDevotionBlessing } from "./devotionTemples";
import { DEVOTION_PREVIEW_SAVE_VERSION } from "../data/devotion";
import {
  normalizeAchievementState,
  reconcileAchievements,
} from "./achievements";
import { normalizeGatheringState } from "./gatheringState";
import { normalizeCraftingState } from "./craftingState";
import { reconcileCraftingRecipes } from "./crafting";
import { findBoat, normalizeNauticalState } from "./nauticalState";
import { isIslandCityAvailable } from "./islandAccess";
import { normalizeMinigameState, validateMinigameRecovery } from "./minigameState";
import {
  getBoat,
  getIslandForCity,
  getPort,
  getSeaZoneAt,
} from "../data/nautical";
import { synchronizeNauticalQuestRewards } from "./nautical";
import {
  normalizeFeatureDiscoveryProgress,
  reconcileFeatureDiscovery,
} from "./featureDiscovery";
import { normalizeHeroProgressionState } from "./classProgressionState";
import { hasUsableSavePlayerCore } from "./saveActor";
import {
  LEGACY_SAVE_STORAGE_KEY,
  SAVE_SLOT_IDS,
  SAVE_SLOT_MIGRATION_KEY,
  SaveSlotStorageAdapter,
  type SaveKeyValueStorage,
  type SaveSlotId,
  type SaveStorageErrorCode,
} from "./saveStorage";
import { normalizeCampaignDifficulty } from "./difficulty";
import { normalizePuzzleStates } from "./puzzles";
import { createColiseumState, normalizeColiseumState } from "./coliseum";
import { normalizeCustomAppearance } from "./appearance";
import { getPlayerClass } from "./classes";

export const SAVE_VERSION = 29;
const TUTORIAL_SAVE_VERSION = 9;
const SAVE_ALERT_ID = "save-storage-alert";

export interface SaveData {
  version: number;
  player: PlayerState;
  defeatedBosses: string[];
  codex: CodexData;
  appearanceId: string;
  timestamp: number;
  playtimeSeconds: number;
  /** Day/night cycle step counter (added in v1). */
  timeStep?: number;
  /** Weather state (added in v1). */
  weatherState?: WeatherState;
}

export type SaveActionErrorCode =
  | SaveStorageErrorCode
  | "occupied"
  | "invalid-import"
  | "invalid-name"
  | "not-found"
  | "unsupported";

export type SaveActionResult =
  | { ok: true; message: string; warning?: string }
  | { ok: false; code: SaveActionErrorCode; message: string };

interface PlaytimeSession {
  player: PlayerState;
  baseSeconds: number;
  startedAt: number;
}

let playtimeSession: PlaytimeSession | null = null;

/** Acquire renderer storage even when browser privacy settings deny access. */
export function getSaveStorage(): SaveKeyValueStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch (error: unknown) {
    debugLog("[save] Local campaign storage is unavailable", error);
    return null;
  }
}

function getStorageAdapter(): SaveSlotStorageAdapter | null {
  const storage = getSaveStorage();
  return storage ? new SaveSlotStorageAdapter(storage) : null;
}

function currentPlaytimeSeconds(player: PlayerState): number {
  if (playtimeSession?.player !== player) {
    playtimeSession = {
      player,
      baseSeconds: 0,
      startedAt: Date.now(),
    };
  }
  const elapsed = Math.max(0, Date.now() - playtimeSession.startedAt);
  return playtimeSession.baseSeconds + Math.floor(elapsed / 1000);
}

function beginPlaytimeSession(data: SaveData): void {
  playtimeSession = {
    player: data.player,
    baseSeconds: data.playtimeSeconds,
    startedAt: Date.now(),
  };
}

export function createCurrentSaveData(
  player: PlayerState,
  defeatedBosses: Set<string>,
  codex: CodexData,
  appearanceId: string,
  timeStep: number,
  weatherState?: WeatherState,
): SaveData {
  return {
    version: SAVE_VERSION,
    player,
    defeatedBosses: [...defeatedBosses],
    codex,
    appearanceId,
    timestamp: Date.now(),
    playtimeSeconds: currentPlaytimeSeconds(player),
    timeStep,
    weatherState,
  };
}

export function reportSaveFailure(
  code: SaveActionErrorCode,
  message: string,
): SaveActionResult {
  debugLog(`[save] ${message}`);
  if (typeof document !== "undefined") {
    let alert = document.getElementById(SAVE_ALERT_ID);
    if (!alert) {
      alert = document.createElement("div");
      alert.id = SAVE_ALERT_ID;
      alert.setAttribute("role", "alert");
      alert.setAttribute("aria-atomic", "true");
      Object.assign(alert.style, {
        position: "fixed",
        left: "50%",
        bottom: "16px",
        transform: "translateX(-50%)",
        zIndex: "10000",
        maxWidth: "min(90vw, 640px)",
        padding: "10px 14px",
        border: "2px solid #ffffff",
        background: "#7f1d1d",
        color: "#ffffff",
        font: "600 14px monospace",
        textAlign: "center",
        pointerEvents: "none",
      });
      document.body.append(alert);
    }
    alert.textContent = `Save error: ${message}`;
  }
  return { ok: false, code, message };
}

function clearReportedSaveFailure(): void {
  if (typeof document !== "undefined") {
    document.getElementById(SAVE_ALERT_ID)?.remove();
  }
}

/** Save the current game state to the dedicated autosave slot. */
export function saveGame(
  player: PlayerState,
  defeatedBosses: Set<string>,
  codex: CodexData,
  appearanceId: string,
  timeStep: number = 0,
  weatherState?: WeatherState
): SaveActionResult {
  return persistSaveData(
    "autosave",
    createCurrentSaveData(
      player,
      defeatedBosses,
      codex,
      appearanceId,
      timeStep,
      weatherState,
    ),
    true,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readInteger(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) ? value : fallback;
}

function readString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function readBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}

function normalizeExploredTiles(value: unknown): Record<string, boolean> {
  if (!isRecord(value)) return {};
  const exploredTiles: Record<string, boolean> = {};
  for (const [key, explored] of Object.entries(value)) {
    if (explored === true) exploredTiles[key] = true;
  }
  return exploredTiles;
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function getInterimTrapSeed(
  player: PlayerState,
  layoutRecord: unknown,
): number | undefined {
  if (!isRecord(layoutRecord)) return undefined;
  const optionId = layoutRecord["optionId"];
  if (typeof optionId === "string" && optionId.startsWith("layout:")) {
    const exactSeed = Number(optionId.slice("layout:".length));
    if (Number.isInteger(exactSeed) && exactSeed > 0) return exactSeed;
  }
  const naturalRoll = layoutRecord["naturalRoll"];
  const modifier = layoutRecord["modifier"];
  if (
    typeof naturalRoll !== "number"
    || !Number.isInteger(naturalRoll)
    || typeof modifier !== "number"
    || !Number.isInteger(modifier)
  ) {
    return undefined;
  }
  const appearance = player.customAppearance
    ? [
      player.customAppearance.skinColor,
      player.customAppearance.hairStyle,
      player.customAppearance.hairColor,
    ].join(":")
    : "default";
  return hashString([
    player.name,
    player.appearanceId,
    appearance,
    naturalRoll,
    modifier,
  ].join(":"));
}

function getInterimTrapState(record: unknown): TrapState | undefined {
  if (!isRecord(record)) return undefined;
  const optionId = record["optionId"];
  const success = record["success"] === true;
  if (typeof optionId !== "string") return undefined;
  if (optionId.startsWith("triggered:")) return "triggered";
  if (optionId === "disarm") return success ? "disarmed" : "triggered";
  if (optionId === "detect") return success ? "detected" : "missed";
  return undefined;
}

function migrateInterimTrapProgression(player: PlayerState, rawInventory: unknown): void {
  const progression = player.progression as unknown as Record<string, unknown>;
  const rawChecks = isRecord(progression["skillChecks"])
    ? progression["skillChecks"]
    : {};
  const existingSeed = progression["trapSeed"];
  if (
    !(typeof existingSeed === "number"
      && Number.isInteger(existingSeed)
      && existingSeed > 0)
  ) {
    const migratedSeed = getInterimTrapSeed(
      player,
      rawChecks["trap:layout"],
    );
    if (migratedSeed !== undefined) progression["trapSeed"] = migratedSeed;
  }

  const states = isRecord(progression["trapStates"])
    ? { ...progression["trapStates"] }
    : {};
  for (const [checkId, record] of Object.entries(rawChecks)) {
    if (!checkId.startsWith("trap:") || checkId === "trap:layout") continue;
    const trapId = checkId.slice("trap:".length);
    if (states[trapId] !== undefined) continue;
    const state = getInterimTrapState(record);
    if (state) states[trapId] = state;
  }
  progression["trapStates"] = states;

  const hadGuidanceItem = player.inventory.some(
    (item) => item.id === "adventurerTrapNotes",
  ) || (Array.isArray(rawInventory) && rawInventory.some((item) =>
    isRecord(item) && item["id"] === "adventurerTrapNotes"
  ));
  if (hadGuidanceItem) {
    progression["trapGuidance"] = true;
    player.inventory = player.inventory.filter(
      (item) => item.id !== "adventurerTrapNotes",
    );
  }

  progression["skillChecks"] = Object.fromEntries(
    Object.entries(rawChecks).filter(([checkId]) => !checkId.startsWith("trap:")),
  );
}

function normalizeTrapSeed(value: unknown): {
  seed: number;
  valid: boolean;
} {
  const valid = typeof value === "number"
    && Number.isInteger(value)
    && value > 0;
  return {
    seed: valid ? value : LEGACY_TRAP_SEED,
    valid,
  };
}

function normalizeTrapStates(value: unknown): Record<string, TrapState> {
  if (!isRecord(value)) return {};
  const trapStates: Record<string, TrapState> = {};
  for (const [trapId, state] of Object.entries(value)) {
    if (isTrapState(state)) trapStates[trapId] = state;
  }
  return trapStates;
}

function isValidMapPosition(mapData: number[][], x: number, y: number): boolean {
  return Number.isInteger(x)
    && Number.isInteger(y)
    && x >= 0
    && x < MAP_WIDTH
    && y >= 0
    && y < MAP_HEIGHT
    && isWalkable(mapData[y][x]);
}

function normalizePlayerLocation(player: PlayerState): void {
  const position = player.position;
  position.x = readInteger(position.x, 3);
  position.y = readInteger(position.y, 3);
  position.chunkX = readInteger(position.chunkX, 4);
  position.chunkY = readInteger(position.chunkY, 2);
  position.inDungeon = readBoolean(position.inDungeon);
  position.dungeonId = readString(position.dungeonId);
  position.dungeonLevel = readInteger(position.dungeonLevel, 0);
  position.inCity = readBoolean(position.inCity);
  position.cityId = readString(position.cityId);
  position.cityChunkIndex = readInteger(position.cityChunkIndex, 0);

  if (position.inDungeon) {
    const dungeon = getDungeon(position.dungeonId);
    if (dungeon) {
      position.inCity = false;
      position.cityId = "";
      position.cityChunkIndex = 0;
      const maxLevel = getDungeonTotalLevels(dungeon) - 1;
      position.dungeonLevel = Math.min(Math.max(position.dungeonLevel, 0), maxLevel);
      const levelMap = getDungeonLevelMap(dungeon, position.dungeonLevel);
      if (!isValidMapPosition(levelMap, position.x, position.y)) {
        const spawn = getDungeonLevelSpawn(dungeon, position.dungeonLevel);
        position.x = spawn.x;
        position.y = spawn.y;
      }
      return;
    }
    position.inDungeon = false;
    position.dungeonId = "";
    position.dungeonLevel = 0;
  }

  if (position.inCity) {
    const island = getIslandForCity(position.cityId);
    const boat = findBoat(player.progression.nautical);
    const requiresBoat = island?.minimumNewGamePlusCycle !== undefined;
    if (!isIslandCityAvailable(position.cityId, player.newGamePlus)
      || (requiresBoat && (!boat || boat.condition <= 0))) {
      debugLog("[save] Recovering an island location without its required NG+ cycle or serviceable boat.");
      Object.assign(position, {
        inCity: false, cityId: "", cityChunkIndex: 0,
        inDungeon: false, dungeonId: "", dungeonLevel: 0,
        chunkX: 4, chunkY: 2, x: 3, y: 3,
      });
      player.progression.nautical.sailing = false;
    }
    const city = getCity(position.cityId);
    if (city) {
      position.inDungeon = false;
      position.dungeonId = "";
      position.dungeonLevel = 0;
      const maxChunkIndex = city.chunks?.length ?? 0;
      position.cityChunkIndex = position.cityChunkIndex > maxChunkIndex
        ? (city.chunks ?? []).filter((chunk) => !chunk.interior).length
        : Math.max(position.cityChunkIndex, 0);
      const chunk = getCityChunk(city, position.cityChunkIndex);
      if (chunk && !isValidMapPosition(chunk.mapData, position.x, position.y)) {
        position.x = chunk.spawnX;
        position.y = chunk.spawnY;
      }
      return;
    }
    position.inCity = false;
    position.cityId = "";
    position.cityChunkIndex = 0;
  }

  position.chunkX = Math.min(Math.max(position.chunkX, 0), WORLD_WIDTH - 1);
  position.chunkY = Math.min(Math.max(position.chunkY, 0), WORLD_HEIGHT - 1);
  const terrain = getTerrainAt(
    position.chunkX,
    position.chunkY,
    position.x,
    position.y,
  );
  const wasSailing = player.progression.nautical.sailing;
  if (wasSailing && terrain === Terrain.Water) {
    const boat = player.progression.nautical.ownedBoats.find(
      (owned) => owned.id === player.progression.nautical.activeBoatId,
    );
    const sea = getSeaZoneAt(
      position.chunkX,
      position.chunkY,
      position.x,
      position.y,
    );
    if (
      boat
      && boat.condition > 0
      && sea
      && (sea.depth === "shallow" || getBoat(boat.id).deepWaterCapable)
    ) {
      return;
    }
    player.progression.nautical.sailing = false;
  }
  if (wasSailing && terrain !== Terrain.Water) {
    player.progression.nautical.sailing = false;
  }
  if (terrain === undefined || !isWalkable(terrain)) {
    if (wasSailing) {
      const discoveredPorts = player.progression.nautical.discoveredPortIds;
      const recoveryPortId =
        discoveredPorts[discoveredPorts.length - 1] ?? "sandportHarbor";
      const recoveryPort = getPort(recoveryPortId);
      position.chunkX = recoveryPort.location.chunkX;
      position.chunkY = recoveryPort.location.chunkY;
      position.x = recoveryPort.location.tileX;
      position.y = recoveryPort.location.tileY;
    } else {
      position.chunkX = 4;
      position.chunkY = 2;
      position.x = 3;
      position.y = 3;
    }
  }
}

/** Normalize one parsed campaign document through every schema migration. */
export function normalizeSaveData(value: unknown): SaveData | null {
  try {
    const parsed = value;
    if (
      !isRecord(parsed)
      || !isRecord(parsed["player"])
      || !hasUsableSavePlayerCore(parsed["player"])
    ) {
      return null;
    }
    if (
      typeof parsed["version"] !== "number"
      || !Number.isInteger(parsed["version"])
      || parsed["version"] < 0
      || parsed["version"] > SAVE_VERSION
    ) {
      return null;
    }
    const sourceVersion = parsed["version"];
    const rawInventory = parsed["player"]["inventory"];
    const rawProgression = parsed["player"]["progression"];
    const activityPreviewWithoutClassOwnership = sourceVersion === 19
      && parsed["player"]["classProgression"] === undefined
      && isRecord(rawProgression) && isRecord(rawProgression["minigames"]);
    const timingPreviewWithoutClassOwnership = sourceVersion === 19
      && parsed["player"]["classProgression"] === undefined
      && isRecord(parsed["player"]["battleTiming"]);
    const difficultyPreviewWithoutClassOwnership = sourceVersion === 19
      && parsed["player"]["classProgression"] === undefined
      && isRecord(parsed["player"]["difficulty"]);
    const heroFields = normalizeHeroProgressionState({
      ...parsed["player"],
      inventory: Array.isArray(rawInventory)
        ? rawInventory.filter((item: unknown) => !isRecord(item) || item["id"] !== "adventurerTrapNotes")
        : rawInventory,
    }, activityPreviewWithoutClassOwnership || timingPreviewWithoutClassOwnership
      || difficultyPreviewWithoutClassOwnership ? 18 : sourceVersion);
    if (!heroFields) return null;
    const data = parsed as unknown as SaveData;
    Object.assign(data.player, heroFields);
    const appearance = normalizeCustomAppearance(parsed["player"]["customAppearance"], getPlayerClass(data.player.appearanceId));
    if (appearance) data.player.customAppearance = appearance;
    else delete data.player.customAppearance;

    // Migration: old saves stored this field as "bestiary" — map to "codex"
    if (!data.codex && parsed["bestiary"]) {
      data.codex = parsed["bestiary"] as CodexData;
      delete parsed["bestiary"];
    }

    data.codex = normalizeCodexData(data.codex, sourceVersion >= 22);
    data.appearanceId = readString(data.appearanceId, "knight");
    data.defeatedBosses = normalizeStringArray(data.defeatedBosses);
    data.player.knownAbilities = normalizeStringArray(data.player.knownAbilities);
    data.player.knownTalents = normalizeStringArray(data.player.knownTalents);

    const playerRecord = data.player as unknown as Record<string, unknown>;
    data.player.difficulty = normalizeCampaignDifficulty(
      playerRecord["difficulty"],
      sourceVersion,
    );
    data.player.battleTiming = sourceVersion < 19
      ? createBattleTimingSettings()
      : normalizeBattleTimingSettings(playerRecord["battleTiming"]);
    const rawDevotion = isRecord(playerRecord["progression"])
      ? playerRecord["progression"]["devotion"]
      : undefined;
    if (!isRecord(playerRecord["position"])) {
      data.player.position = {
        x: readInteger(playerRecord["x"], 3),
        y: readInteger(playerRecord["y"], 3),
        chunkX: readInteger(playerRecord["chunkX"], 4),
        chunkY: readInteger(playerRecord["chunkY"], 2),
        inDungeon: readBoolean(playerRecord["inDungeon"]),
        dungeonId: readString(playerRecord["dungeonId"]),
        dungeonLevel: readInteger(playerRecord["dungeonLevel"], 0),
        inCity: readBoolean(playerRecord["inCity"]),
        cityId: readString(playerRecord["cityId"]),
        cityChunkIndex: 0,
      };
      delete playerRecord["x"];
      delete playerRecord["y"];
      delete playerRecord["chunkX"];
      delete playerRecord["chunkY"];
      delete playerRecord["inDungeon"];
      delete playerRecord["dungeonId"];
      delete playerRecord["dungeonLevel"];
      delete playerRecord["inCity"];
      delete playerRecord["cityId"];
    }

    if (data.player.position.dungeonLevel === undefined) {
      data.player.position.dungeonLevel = 0;
    }
    if (data.player.position.cityChunkIndex === undefined) {
      data.player.position.cityChunkIndex = 0;
    }

    if (!isRecord(playerRecord["progression"])) {
      data.player.progression = {
        openedChests: normalizeStringArray(playerRecord["openedChests"]),
        collectedTreasures: normalizeStringArray(playerRecord["collectedTreasures"]),
        exploredTiles: normalizeExploredTiles(playerRecord["exploredTiles"]),
        discoveredCities: [],
        quests: normalizeQuestLog(playerRecord["quests"]),
        seenCutsceneIds: [],
        pendingCutsceneIds: [],
        skillChecks: {},
        trapSeed: LEGACY_TRAP_SEED,
        trapStates: {},
        trapGuidance: false,
        tutorial: normalizeTutorialProgress(undefined),
        worldEvents: normalizeWorldEventState(undefined),
        social: createSocialState(),
        devotion: createDevotionState(),
        achievements: normalizeAchievementState(undefined, sourceVersion),
        gathering: normalizeGatheringState(undefined, sourceVersion),
        crafting: normalizeCraftingState(undefined, sourceVersion),
        nautical: normalizeNauticalState(undefined, sourceVersion),
        minigames: normalizeMinigameState(undefined, sourceVersion),
        puzzles: {},
        coliseum: createColiseumState(),
        discoveredFeatureIds: [],
        pendingFeatureRevealIds: [],
        debugDiscoveredFeatureIds: [],
        debugSuppressedFeatureIds: [],
      };
      delete playerRecord["openedChests"];
      delete playerRecord["collectedTreasures"];
      delete playerRecord["exploredTiles"];
    }

    data.player.progression.openedChests = normalizeStringArray(
      data.player.progression.openedChests,
    );
    data.player.progression.collectedTreasures = normalizeStringArray(
      data.player.progression.collectedTreasures,
    );
    data.player.progression.exploredTiles = normalizeExploredTiles(
      data.player.progression.exploredTiles,
    );
    migrateInterimTrapProgression(data.player, rawInventory);
    data.player.progression.quests = normalizeQuestLog(
      data.player.progression.quests,
    );
    data.player.progression.seenCutsceneIds = normalizeSeenCutsceneIds(
      data.player.progression.seenCutsceneIds,
    );
    data.player.progression.pendingCutsceneIds = normalizePendingCutsceneIds(
      data.player.progression.pendingCutsceneIds,
      data.player.progression.seenCutsceneIds,
    );
    data.player.progression.skillChecks = normalizeSkillCheckRecords(
      data.player.progression.skillChecks,
    );
    const trapSeed = normalizeTrapSeed(data.player.progression.trapSeed);
    data.player.progression.trapSeed = trapSeed.seed;
    data.player.progression.trapStates = trapSeed.valid
      ? normalizeTrapStates(data.player.progression.trapStates)
      : {};
    data.player.progression.trapGuidance = readBoolean(
      data.player.progression.trapGuidance,
    );
    const tutorialProgress = data.player.progression.tutorial;
    data.player.progression.tutorial = tutorialProgress === undefined
        && sourceVersion < TUTORIAL_SAVE_VERSION
      ? { completed: true }
      : normalizeTutorialProgress(tutorialProgress);
    data.player.progression.worldEvents = normalizeWorldEventState(
      data.player.progression.worldEvents,
    );
    data.player.progression.social = sourceVersion < 12
      ? createSocialState()
      : normalizeSocialState(data.player.progression.social);
    if (sourceVersion < 12) {
      data.player.progression.social.appliedSourceIds.push(
        ...getHistoricalQuestSocialSourceIds(data.player.progression.quests),
      );
    }
    data.player.progression.devotion = normalizeDevotionState(rawDevotion, sourceVersion);
    if (sourceVersion < DEVOTION_PREVIEW_SAVE_VERSION || !isRecord(rawDevotion)) {
      consumeHistoricalDevotionSources(
        data.player.progression.devotion,
        data.player.progression.quests,
        data.player.progression.worldEvents.log,
      );
    }
    data.player.progression.achievements = normalizeAchievementState(
      data.player.progression.achievements,
      sourceVersion,
    );
    data.player.progression.gathering = normalizeGatheringState(
      data.player.progression.gathering,
      sourceVersion,
    );
    data.player.progression.crafting = normalizeCraftingState(
      data.player.progression.crafting,
      sourceVersion,
    );
    data.player.progression.nautical = normalizeNauticalState(
      data.player.progression.nautical,
      sourceVersion,
      data.player.newGamePlus,
    );
    data.player.progression.minigames = normalizeMinigameState(
      data.player.progression.minigames,
      sourceVersion,
    );
    data.player.progression.puzzles = normalizePuzzleStates(data.player.progression.puzzles);
    const featureDiscovery = sourceVersion < 17
      ? normalizeFeatureDiscoveryProgress({})
      : normalizeFeatureDiscoveryProgress(data.player.progression);
    Object.assign(data.player.progression, featureDiscovery);
    data.player.party = normalizePartyState(playerRecord["party"], data.player);
    synchronizeCompanionRecruitment(data.player);
    synchronizeNauticalQuestRewards(data.player);
    ensureLegacyCampaignEpilogueQueued(data.player);

    if (data.player.equippedShield === undefined) data.player.equippedShield = null;
    if (data.player.equippedOffHand === undefined) data.player.equippedOffHand = null;
    data.timestamp = Math.max(0, readInteger(data.timestamp, Date.now()));
    data.playtimeSeconds = Math.max(
      0,
      readInteger(data.playtimeSeconds, 0),
    );
    if (data.timeStep === undefined) data.timeStep = 0;
    if (!data.weatherState) data.weatherState = createWeatherState();
    // Backward compat: last town defaults to Willowdale
    if (data.player.lastTownX === undefined) data.player.lastTownX = 2;
    if (data.player.lastTownY === undefined) data.player.lastTownY = 2;
    if (data.player.lastTownChunkX === undefined) data.player.lastTownChunkX = 4;
    if (data.player.lastTownChunkY === undefined) data.player.lastTownChunkY = 2;
    if (data.player.bankBalance === undefined) data.player.bankBalance = 0;
    if (data.player.lastBankDay === undefined) data.player.lastBankDay = 0;
    // Backward compat: mount system
    if (data.player.mountId === undefined) data.player.mountId = "";
    if (data.player.shortRestsRemaining === undefined) data.player.shortRestsRemaining = 2;
    if (data.player.escapePenalty === undefined) data.player.escapePenalty = 0;
    if (data.player.pendingLevelUps === undefined) data.player.pendingLevelUps = 0;
    const savedEffects: unknown = data.player.activeEffects;
    data.player.activeEffects = normalizeActiveEffects(savedEffects);
    normalizeDevotionBlessing(data.player, savedEffects);

    const validCityIds = new Set(CITIES.filter((city) =>
      isIslandCityAvailable(city.id, data.player.newGamePlus),
    ).map((city) => city.id));
    for (const key of Object.keys(data.player.progression.exploredTiles)) {
      if (key.startsWith("c:") && !isIslandCityAvailable(key.slice(2).split(",")[0], data.player.newGamePlus)) {
        delete data.player.progression.exploredTiles[key];
      }
    }
    if (!Array.isArray(data.player.progression.discoveredCities)) {
      const ids = new Set<string>();
      for (const key of Object.keys(data.player.progression.exploredTiles)) {
        if (key.startsWith("c:")) {
          const cityId = key.split(",")[0].substring(2);
          if (validCityIds.has(cityId)) ids.add(cityId);
        }
      }
      data.player.progression.discoveredCities = [...ids];
    } else {
      data.player.progression.discoveredCities = [
        ...new Set(
          data.player.progression.discoveredCities.filter((cityId) =>
            typeof cityId === "string" && validCityIds.has(cityId)
          ),
        ),
      ];
    }

    normalizePlayerLocation(data.player);
    data.player.progression.coliseum = normalizeColiseumState(
      data.player.progression.coliseum,
      data.player.position,
    );
    validateMinigameRecovery(data.player);
    replayCodexUnlocks(data.codex, data.player);
    reconcileCraftingRecipes(data.player, data.codex);
    reconcileAchievements({
      player: data.player,
      defeatedBosses: new Set(data.defeatedBosses),
      codex: data.codex,
    }, {
      sourceId: sourceVersion < SAVE_VERSION
        ? `migration:v${sourceVersion}:v${SAVE_VERSION}`
        : "load:reconcile",
      unlockedAt: readInteger(data.timestamp, Date.now()),
      notify: false,
    });
    reconcileFeatureDiscovery(data.player, data.codex, { silent: true });
    data.version = SAVE_VERSION;
    return data;
  } catch (error) {
    debugLog("[save] Failed to normalize save", error);
    return null;
  }
}

export function decodeStoredSave(raw: string): SaveData | null {
  try {
    return normalizeSaveData(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function markLegacyMigrationVerified(storage: SaveKeyValueStorage): string | undefined {
  try {
    storage.setItem(SAVE_SLOT_MIGRATION_KEY, "verified");
    return undefined;
  } catch (error: unknown) {
    const warning = `Campaign saved, but legacy migration could not be marked: ${String(error)}`;
    debugLog(`[save] ${warning}`);
    return warning;
  }
}

export function ensureSaveStorageMigrated(
  storage: SaveKeyValueStorage,
  adapter: SaveSlotStorageAdapter,
): void {
  try {
    if (storage.getItem(SAVE_SLOT_MIGRATION_KEY) === "verified") return;
    const legacy = storage.getItem(LEGACY_SAVE_STORAGE_KEY);
    if (legacy === null || decodeStoredSave(legacy) === null) return;
    const result = adapter.write("autosave", legacy, decodeStoredSave);
    if (!result.ok) {
      debugLog(`[save] Legacy autosave verification failed: ${result.error.message}`);
      return;
    }
    markLegacyMigrationVerified(storage);
  } catch (error: unknown) {
    debugLog("[save] Legacy autosave migration failed", error);
  }
}

export function persistSaveData(
  slotId: SaveSlotId,
  data: SaveData,
  overwrite: boolean,
): SaveActionResult {
  const storage = getSaveStorage();
  const adapter = getStorageAdapter();
  if (!storage || !adapter) {
    return reportSaveFailure(
      "unavailable",
      "Local campaign storage is unavailable.",
    );
  }
  ensureSaveStorageMigrated(storage, adapter);
  const existing = adapter.read(slotId, decodeStoredSave);
  if (!overwrite && (existing.ok || existing.present)) {
    return reportSaveFailure(
      "occupied",
      `${slotId} already contains a campaign.`,
    );
  }

  let raw: string;
  try {
    raw = JSON.stringify(data);
  } catch (error: unknown) {
    return reportSaveFailure(
      "invalid",
      `Could not serialize ${slotId}: ${String(error)}`,
    );
  }
  const write = adapter.write(slotId, raw, decodeStoredSave);
  if (!write.ok) {
    return reportSaveFailure(write.error.code, write.error.message);
  }

  const warning = slotId === "autosave"
    ? markLegacyMigrationVerified(storage)
    : undefined;
  clearReportedSaveFailure();

  return {
    ok: true,
    message: `Saved ${data.player.name} to ${slotId}.`,
    ...(warning ? { warning } : {}),
  };
}

export function readSaveSlotData(slotId: SaveSlotId): SaveData | null {
  const storage = getSaveStorage();
  const adapter = getStorageAdapter();
  if (!storage || !adapter) return null;
  ensureSaveStorageMigrated(storage, adapter);
  const result = adapter.read(slotId, decodeStoredSave);
  if (!result.ok) {
    if (result.error.code !== "missing") {
      debugLog(`[save] Failed to load ${slotId}: ${result.error.message}`);
    }
    return null;
  }
  if (result.recoveryError) {
    debugLog(`[save] ${result.recoveryError.message}`);
  } else if (result.recovered) {
    debugLog(`[save] Recovered ${slotId} from ${result.source}.`);
  }
  return result.value;
}

/** Load one campaign slot through the shared schema normalizer. */
export function loadGame(slotId: SaveSlotId = "autosave"): SaveData | null {
  const data = readSaveSlotData(slotId);
  if (data) beginPlaytimeSession(data);
  return data;
}

/** Check whether a valid campaign exists in one slot. */
export function hasSave(slotId: SaveSlotId = "autosave"): boolean {
  return readSaveSlotData(slotId) !== null;
}

/** Delete one slot without touching any other campaign. */
export function deleteSave(slotId: SaveSlotId = "autosave"): SaveActionResult {
  const storage = getSaveStorage();
  const adapter = getStorageAdapter();
  if (!storage || !adapter) {
    return reportSaveFailure(
      "unavailable",
      "Local campaign storage is unavailable.",
    );
  }
  const deleted = adapter.delete(slotId);
  if (!deleted.ok) {
    return reportSaveFailure(deleted.error.code, deleted.error.message);
  }
  if (slotId === "autosave") {
    playtimeSession = null;
    markLegacyMigrationVerified(storage);
  }
  return {
    ok: true,
    message: `${slotId === "autosave" ? "Autosave" : slotId} deleted.`,
  };
}

/** Clear all campaign slots and migration bookkeeping. */
export function deleteAllSaveSlots(): SaveActionResult {
  const storage = getSaveStorage();
  const adapter = getStorageAdapter();
  if (!storage || !adapter) {
    return reportSaveFailure(
      "unavailable",
      "Local campaign storage is unavailable.",
    );
  }
  for (const slotId of SAVE_SLOT_IDS) {
    const result = adapter.delete(slotId);
    if (!result.ok) {
      return reportSaveFailure(result.error.code, result.error.message);
    }
  }
  try {
    storage.removeItem(SAVE_SLOT_MIGRATION_KEY);
    playtimeSession = null;
    return { ok: true, message: "All campaign slots deleted." };
  } catch (error: unknown) {
    return reportSaveFailure(
      "unavailable",
      `Campaign slots were cleared, but migration state could not be reset: ${String(error)}`,
    );
  }
}

/** Get a brief summary of one save for the title screen. */
export function getSaveSummary(slotId: SaveSlotId = "autosave"): string | null {
  const data = readSaveSlotData(slotId);
  if (!data) return null;
  const date = new Date(data.timestamp);
  const dateStr = `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
  const player = data.player;
  return `${player.name} Lv.${player.level} | HP ${player.hp}/${player.maxHp} | Gold ${player.gold} | ${dateStr}`;
}

export {
  LEGACY_SAVE_STORAGE_KEY,
  SAVE_SLOT_IDS,
  type SaveSlotId,
};
