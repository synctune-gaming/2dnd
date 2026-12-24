/**
 * Shared debug utilities for cheat hotkeys and slash commands.
 *
 * Both OverworldScene and BattleScene use the same core cheats (gold, heal,
 * MP, level-up, etc.).  This module extracts the common logic so each scene
 * only registers its scene-specific extras.
 */

import * as Phaser from "phaser";
import { isDebug, debugLog, debugPanelLog, debugPanelClear, debugPanelState, setDebugCommandHandler } from "../config";
import { awardXP, processPendingLevelUps, xpForLevel, type PlayerState } from "./player";
import { ITEMS } from "../data/items";
import { MOUNTS } from "../data/mounts";
import { CITIES, DUNGEONS } from "../data/map";
import { getIslandForCity } from "../data/nautical";
import { isIslandCityAvailable } from "./islandAccess";
import { getNextLevelXP } from "./classProgression";
import { ALL_MONSTERS, findMonster } from "../data/monsters";
import {
  createGroupEncounter,
  getMonsterGroupTemplate,
  type MonsterEncounter,
} from "../data/monsterGroups";
import { SPELLS } from "../data/spells";
import { ABILITIES } from "../data/abilities";
import { PLAYER_CLASSES } from "./classes";
import { TALENTS } from "../data/talents";
import {
  MAIN_QUEST_ID,
  QUEST_IDS,
  QUESTS,
  SIDE_QUEST_ID,
} from "../data/quests";
import {
  advanceQuest,
  setQuestStageById,
  setQuestState,
} from "./questDebug";
import type { QuestId, QuestStatus } from "../data/quests";
import {
  getCompanion,
  recruitCompanion,
  synchronizeCompanionRecruitment,
} from "./party";
import {
  COMPANION_IDS,
  isCompanionId,
} from "../data/companions";
import { formatGambitRule } from "./gambits";
import { executePrestigeDebugCommand, executeProgressionDebugCommand } from "./classProgressionDebug";

// ── Types ──────────────────────────────────────────────────────

/** Callback scenes provide so the shared module can refresh the UI. */
export interface DebugCallbacks {
  /** Refresh the HUD / player stats display after a cheat. */
  updateUI: () => void;
  /** Called when a level-up grants stat points (optional). */
  onLevelUp?: (asiGained: number) => void;
  allowProgressionChanges?: () => boolean;
  onProgressionChanged?: () => void;
  openProgression?: () => void;
}

/** A single scene-specific slash command handler. */
export type CommandHandler = (args: string) => void;

/** Help entry for the /help listing. */
export interface HelpEntry {
  usage: string;
  desc: string;
}

// ── Shared Hotkeys ─────────────────────────────────────────────

/**
 * Register the hotkeys that are common to every scene:
 *   G = +100 gold, H = full heal, O = restore MP, L = level up
 *
 * Returns the key objects so the caller can add more keys.
 */
export function registerSharedHotkeys(
  scene: Phaser.Scene,
  player: PlayerState,
  cb: DebugCallbacks,
  isInputBlocked: () => boolean = () => false,
): void {
  const gKey = scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.G);
  const hKey = scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.H);
  const oKey = scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.O);
  const lKey = scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.L);

  gKey.on("down", () => {
    if (!isDebug() || isInputBlocked()) return;
    player.gold += 100;
    debugLog("CHEAT: +100 gold", { total: player.gold });
    debugPanelLog(`[CHEAT] +100 gold (total: ${player.gold})`, true);
    cb.updateUI();
  });

  hKey.on("down", () => {
    if (!isDebug() || isInputBlocked()) return;
    player.hp = player.maxHp;
    debugLog("CHEAT: Full heal");
    debugPanelLog(`[CHEAT] HP restored to ${player.maxHp}!`, true);
    cb.updateUI();
  });

  oKey.on("down", () => {
    if (!isDebug() || isInputBlocked()) return;
    player.mp = player.maxMp;
    debugLog("CHEAT: Restore MP");
    debugPanelLog(`[CHEAT] MP restored to ${player.maxMp}!`, true);
    cb.updateUI();
  });

  lKey.on("down", () => {
    if (!isDebug() || isInputBlocked()) return;
    const nextLevelXP = getNextLevelXP(player);
    if (nextLevelXP === null) {
      debugPanelLog(`[CHEAT] Already at the campaign level cap (${player.level}).`, true);
      return;
    }
    const needed = nextLevelXP - player.xp;
    awardXP(player, Math.max(needed, 0));
    const xpResult = processPendingLevelUps(player);
    debugLog("CHEAT: Level up", { newLevel: xpResult.newLevel });
    debugPanelLog(`[CHEAT] Level up! Now Lv.${xpResult.newLevel}`, true);
    for (const spell of xpResult.newSpells) {
      debugPanelLog(`[CHEAT] Learned ${spell.name}!`, true);
    }
    if (xpResult.asiGained > 0) {
      debugPanelLog(`[CHEAT] +${xpResult.asiGained} stat points!`, true);
    }
    cb.updateUI();
    if (xpResult.asiGained > 0 && cb.onLevelUp) {
      cb.onLevelUp(xpResult.asiGained);
    }
  });
}

// ── Shared Slash Commands ──────────────────────────────────────

/**
 * Build a map of slash-command handlers that are common to every scene:
 *   /gold, /exp (/xp), /hp, /mp, /heal, /help
 *
 * Scene-specific handlers and extra help entries are merged in by the caller.
 */
export function buildSharedCommands(
  player: PlayerState,
  cb: DebugCallbacks,
): Map<string, CommandHandler> {
  const cmds = new Map<string, CommandHandler>();
  cmds.set("prestige", (args) => {
    for (const line of executePrestigeDebugCommand(player, args)) debugPanelLog(`[PRESTIGE] ${line}`, true);
  });
  cmds.set("class", (args) => {
    const result = executeProgressionDebugCommand(player, args, cb.allowProgressionChanges?.() ?? false);
    for (const message of result.messages) debugPanelLog(`[CLASS] ${message}`, true);
    if (result.openSheet) {
      if (cb.openProgression) cb.openProgression();
      else debugPanelLog("[CLASS] The character sheet is only available during exploration.", true);
    }
    if (result.changed) {
      cb.onProgressionChanged?.();
      cb.updateUI();
      if (result.asiGained > 0) cb.onLevelUp?.(result.asiGained);
    }
  });

  cmds.set("gold", (args) => {
    const val = parseInt(args, 10);
    if (!isNaN(val)) { player.gold = val; cb.updateUI(); debugPanelLog(`[CMD] Gold set to ${val}`, true); }
    else debugPanelLog(`Usage: /gold <amount>`, true);
  });

  const expHandler: CommandHandler = (args) => {
    const val = parseInt(args, 10);
    if (!isNaN(val)) {
      awardXP(player, val);
      const result = processPendingLevelUps(player);
      cb.updateUI();
      debugPanelLog(`[CMD] +${val} XP (now Lv.${result.newLevel})`, true);
      if (result.leveledUp) debugPanelLog(`[CMD] Level up to ${result.newLevel}!`, true);
      if (result.asiGained > 0 && cb.onLevelUp) cb.onLevelUp(result.asiGained);
    } else debugPanelLog(`Usage: /exp <amount>`, true);
  };
  cmds.set("exp", expHandler);
  cmds.set("xp", expHandler);

  cmds.set("hp", (args) => {
    const val = parseInt(args, 10);
    if (!isNaN(val)) { player.hp = Math.min(val, player.maxHp); cb.updateUI(); debugPanelLog(`[CMD] HP set to ${player.hp}`, true); }
    else debugPanelLog(`Usage: /hp <amount>`, true);
  });

  cmds.set("mp", (args) => {
    const val = parseInt(args, 10);
    if (!isNaN(val)) { player.mp = Math.min(val, player.maxMp); cb.updateUI(); debugPanelLog(`[CMD] MP set to ${player.mp}`, true); }
    else debugPanelLog(`Usage: /mp <amount>`, true);
  });

  cmds.set("heal", () => {
    player.hp = player.maxHp;
    player.mp = player.maxMp;
    cb.updateUI();
    debugPanelLog(`[CMD] Fully healed!`, true);
  });

  cmds.set("list", (args) => {
    const category = args.trim().toLowerCase();
    const listMap: Record<string, () => string[]> = {
      item: () => ITEMS.map((i) => i.id),
      items: () => ITEMS.map((i) => i.id),
      weapon: () => ITEMS.filter((i) => i.type === "weapon").map((i) => i.id),
      weapons: () => ITEMS.filter((i) => i.type === "weapon").map((i) => i.id),
      armor: () => ITEMS.filter((i) => i.type === "armor").map((i) => i.id),
      armors: () => ITEMS.filter((i) => i.type === "armor").map((i) => i.id),
      shield: () => ITEMS.filter((i) => i.type === "shield").map((i) => i.id),
      shields: () => ITEMS.filter((i) => i.type === "shield").map((i) => i.id),
      consumable: () => ITEMS.filter((i) => i.type === "consumable").map((i) => i.id),
      consumables: () => ITEMS.filter((i) => i.type === "consumable").map((i) => i.id),
      mount: () => MOUNTS.map((m) => m.id),
      mounts: () => MOUNTS.map((m) => m.id),
      city: () => CITIES.filter((c) => isIslandCityAvailable(c.id, player.newGamePlus)).map((c) => `${c.id} (${c.name})`),
      cities: () => CITIES.filter((c) => isIslandCityAvailable(c.id, player.newGamePlus)).map((c) => `${c.id} (${c.name})`),
      dungeon: () => DUNGEONS.map((d) => `${d.id} (${d.name})`),
      dungeons: () => DUNGEONS.map((d) => `${d.id} (${d.name})`),
      monster: () => ALL_MONSTERS.map((m) => m.id),
      monsters: () => ALL_MONSTERS.map((m) => m.id),
      spell: () => SPELLS.map((s) => `${s.id} (${s.name})`),
      spells: () => SPELLS.map((s) => `${s.id} (${s.name})`),
      ability: () => ABILITIES.map((a) => `${a.id} (${a.name})`),
      abilities: () => ABILITIES.map((a) => `${a.id} (${a.name})`),
      class: () => PLAYER_CLASSES.map((c) => c.id),
      classes: () => PLAYER_CLASSES.map((c) => c.id),
      talent: () => TALENTS.map((t) => `${t.id} (Lv${t.levelRequired}${t.classRestriction ? " — " + t.classRestriction.join("/") : ""})`),
      talents: () => TALENTS.map((t) => `${t.id} (Lv${t.levelRequired}${t.classRestriction ? " — " + t.classRestriction.join("/") : ""})`),
    };
    const available = ["items", "weapons", "armor", "shields", "consumables", "mounts", "cities", "dungeons", "monsters", "spells", "abilities", "classes", "talents"];
    const getter = listMap[category];
    if (getter) {
      const entries = getter();
      debugPanelLog(`── ${category} (${entries.length}) ──`, true);
      for (const entry of entries) {
        debugPanelLog(`  ${entry}`, true);
      }
    } else {
      debugPanelLog(`Usage: /list <${available.join("|")}>`, true);
    }
  });

  return cmds;
}

// ── Help entries shared across scenes ──────────────────────────

export const SHARED_HELP: HelpEntry[] = [
  { usage: "/class list|status|qualify|level|sheet", desc: "Inspect or advance hero class progression" },
  { usage: "/gold <n>", desc: "Set gold amount" },
  { usage: "/exp <n>", desc: "Award XP (alias: /xp)" },
  { usage: "/hp <n>", desc: "Set current HP" },
  { usage: "/mp <n>", desc: "Set current MP" },
  { usage: "/heal", desc: "Restore full HP & MP" },
  { usage: "/list <category>", desc: "List IDs: items, weapons, mounts, cities, monsters, etc." },
];

// ── Command Router ─────────────────────────────────────────────

/**
 * Register the final slash-command router.
 *
 * Merges shared + scene-specific commands, adds /help, and hooks into
 * the global setDebugCommandHandler.
 */
export function registerCommandRouter(
  commands: Map<string, CommandHandler>,
  sceneName: string,
  helpEntries: HelpEntry[],
): void {
  setDebugCommandHandler((cmd, args) => {
    const handler = commands.get(cmd);
    if (handler) {
      handler(args);
    } else if (cmd === "help" || cmd === "h") {
      debugPanelLog(`── Debug Commands (${sceneName}) ──`, true);
      for (const entry of [...helpEntries, { usage: "/jump [phase] [seed]", desc: "Random campaign; any later phase by default" }]) {
        debugPanelLog(`  ${entry.usage.padEnd(24)} ${entry.desc}`, true);
      }
    } else if (cmd === "clear" || cmd === "cls") {
      debugPanelClear();
    } else {
      debugPanelLog(`Unknown command: /${cmd}. Try /help for a list of commands.`, true);
    }
  });
}

// ══════════════════════════════════════════════════════════════════════
// Overworld Debug Command System (merged from debugCommands.ts)
// ══════════════════════════════════════════════════════════════════════

import { WeatherType } from "./weather";
import type { WeatherState } from "./weather";
import { audioEngine } from "./audio";
import { getMount } from "../data/mounts";
import { getItem } from "../data/items";
import {
  getCity,
  getCityChunkMap,
  getChunk,
  isWalkable,
  MAP_WIDTH,
  MAP_HEIGHT,
  WORLD_WIDTH,
  WORLD_HEIGHT,
} from "../data/map";
import type { WorldChunk } from "../data/map";
import { CITY_NPCS, SPECIAL_NPC_DEFS } from "../data/npcs";
import type { SpecialNpcKind } from "../data/npcs";
import type { Monster } from "../data/monsters";
import { recordDefeat, unlockCodexEntries } from "./codex";
import type { CodexData } from "./codex";
import {
  beginAchievementDebugMutation,
  endAchievementDebugMutation,
  executeAchievementDebugCommand,
  markNextBattleAsDebug,
  suppressCurrentlyMetAchievements,
} from "./achievements";
import {
  CODEX_KNOWLEDGE_ENTRIES,
  CODEX_READABLES,
} from "../data/codexKnowledge";
import type { FogOfWar } from "../managers/fogOfWar";
import type { EncounterSystem } from "../managers/encounter";
import { executeSocialDebugCommand } from "./reputation";
import { executeCraftingDebugCommand } from "./crafting";
import { registerNauticalDebugCommands } from "./nauticalDebug";
import { executeFeatureDiscoveryDebugCommand } from "./featureDiscovery";
import { executeDevotionDebugCommand } from "./devotionDebug";
import {
  getHeroCutsceneIds,
  isCutsceneId,
  type CutsceneId,
} from "../data/cutscenes";
import {
  createDebugHeroVisualDescriptor,
  HERO_VISUAL_FIXTURE_IDS,
  HERO_VISUAL_LOADOUT_IDS,
  isHeroVisualFixtureId,
  isHeroVisualLoadoutId,
  type HeroVisualDescriptor,
} from "./heroVisuals";

/** Callbacks the OverworldScene provides so the debug system can trigger UI/game updates. */
export interface OverworldDebugCallbacks {
  updateHUD(): void;
  showStatOverlay(): void;
  showProgressionOverlay(): void;
  renderMap(): void;
  applyDayNightTint(): void;
  createPlayer(): void;
  refreshWorldMap(): void;
  updateWeatherParticles(): void;
  updateAudio(): void;
  startBattle(
    encounter: Monster | MonsterEncounter,
    biomeOverride?: string,
  ): void;
  spawnSpecialNpcs(chunk: WorldChunk): void;
  autoSave(): void;
  restartScene(): void;
  refreshQuestUI(): void;
  refreshPartyActors(): void;
  isInputBlocked(): boolean;
  listWorldEvents(): readonly string[];
  triggerWorldEvent(eventId: string): string;
  resetWorldEvents(): string;
  listGatheringNodes(): readonly string[];
  triggerGathering(discipline: string): string;
  nearGathering(discipline: string): string;
  resolveGathering(success: boolean): string;
  resetGathering(): string;
  gatheringStatus(): readonly string[];
  minigameCommand(args: string): readonly string[];
  startCutsceneView(
    cutsceneId: CutsceneId,
    heroVisual: HeroVisualDescriptor,
  ): boolean;
}

/** Wrapper so a primitive number can be shared by reference between the scene and this system. */
export interface TimeStepRef {
  value: number;
}

/**
 * Encapsulates all overworld debug commands and hotkeys.
 * Extracted from OverworldScene.setupDebug() for maintainability.
 */
export class DebugCommandSystem {
  private readonly scene: Phaser.Scene;
  private readonly player: PlayerState;
  private readonly callbacks: OverworldDebugCallbacks;

  /** Fog-of-war system — set before calling setup(). */
  fogOfWar!: FogOfWar;

  /** Encounter system — set before calling setup(). */
  encounterSystem!: EncounterSystem;

  /** Shared mutable array of pending special NPC spawns. */
  pendingSpecialSpawns!: SpecialNpcKind[];

  /** Mutable weather state — mutations are visible to the scene. */
  weatherState!: WeatherState;

  /** Time-step reference object so primitive changes propagate to the scene. */
  timeStepRef!: TimeStepRef;

  /** Bestiary data — set before calling setup(). */
  codex!: CodexData;

  /** Set of defeated boss IDs — set before calling setup(). */
  defeatedBosses!: Set<string>;

  /** Current timeStep value (delegates to the shared ref). */
  get timeStep(): number {
    return this.timeStepRef.value;
  }
  set timeStep(v: number) {
    this.timeStepRef.value = v;
  }

  constructor(scene: Phaser.Scene, player: PlayerState, callbacks: OverworldDebugCallbacks) {
    this.scene = scene;
    this.player = player;
    this.callbacks = callbacks;
  }

  private suppressDebugAchievements(): void {
    suppressCurrentlyMetAchievements({
      player: this.player,
      defeatedBosses: this.defeatedBosses,
      codex: this.codex,
    });
  }

  /**
   * Register all debug hotkeys and slash commands.
   * Must be called after all public fields (fogOfWar, encounterSystem, etc.) are assigned.
   */
  setup(): void {
    debugPanelLog("── Overworld loaded ──", true);
    debugPanelState("OVERWORLD | Loading...");

    const cb = {
      updateUI: () => this.callbacks.updateHUD(),
      allowProgressionChanges: () => !this.callbacks.isInputBlocked(),
      onProgressionChanged: () => {
        this.suppressDebugAchievements();
        this.callbacks.autoSave();
      },
      openProgression: () => {
        if (this.callbacks.isInputBlocked()) {
          debugPanelLog("[CLASS] Close other overlays before opening the character sheet.", true);
          return;
        }
        this.callbacks.showProgressionOverlay();
      },
      onLevelUp: (_asiGained: number) => {
        this.scene.time.delayedCall(200, () => {
          if (this.player.pendingStatPoints > 0) this.callbacks.showStatOverlay();
        });
      },
    };

    // Shared hotkeys: G=Gold, H=Heal, P=MP, L=LvUp
    registerSharedHotkeys(
      this.scene,
      this.player,
      cb,
      () => this.callbacks.isInputBlocked(),
    );

    // ── Overworld-only hotkeys ──

    const fKey = this.scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.F);
    fKey.on("down", () => {
      if (!isDebug() || this.callbacks.isInputBlocked()) return;
      const newState = !this.encounterSystem.areEncountersEnabled();
      this.encounterSystem.setEncountersEnabled(newState);
      debugLog("CHEAT: Encounters " + (newState ? "ON" : "OFF"));
      debugPanelLog(`[CHEAT] Encounters ${newState ? "ON" : "OFF"}`, true);
    });

    const rKey = this.scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    rKey.on("down", () => {
      if (!isDebug() || this.callbacks.isInputBlocked()) return;
      this.fogOfWar.revealEntireWorld();
      this.player.progression.exploredTiles = this.fogOfWar.getExploredTiles();
      this.suppressDebugAchievements();
      this.callbacks.autoSave();
      this.callbacks.renderMap();
      this.callbacks.applyDayNightTint();
      this.callbacks.createPlayer();
      this.callbacks.refreshWorldMap();
      debugPanelLog(`[CHEAT] Map revealed`, true);
    });

    const vKey = this.scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.V);
    vKey.on("down", () => {
      if (!isDebug() || this.callbacks.isInputBlocked()) return;
      const newState = !this.fogOfWar.isFogDisabled();
      this.fogOfWar.setFogDisabled(newState);
      debugLog("CHEAT: Fog " + (newState ? "OFF" : "ON"));
      debugPanelLog(`[CHEAT] Fog of War ${newState ? "OFF" : "ON"}`, true);
      this.callbacks.renderMap();
      this.callbacks.applyDayNightTint();
      this.callbacks.createPlayer();
    });

    // ── Slash commands: shared + overworld-specific ──

    const cmds = buildSharedCommands(this.player, cb);
    registerNauticalDebugCommands(cmds, this.player, {
      autoSave: () => this.callbacks.autoSave(),
      refreshWorld: () => {
        this.callbacks.renderMap();
        this.callbacks.createPlayer();
        this.callbacks.refreshWorldMap();
      },
      startBattle: (monster) => this.callbacks.startBattle(monster),
    });

    cmds.set("reveal", () => {
      this.fogOfWar.revealEntireWorld();
      this.player.progression.exploredTiles = this.fogOfWar.getExploredTiles();
      this.suppressDebugAchievements();
      this.callbacks.autoSave();
      this.callbacks.renderMap();
      this.callbacks.applyDayNightTint();
      this.callbacks.createPlayer();
      this.callbacks.refreshWorldMap();
      debugPanelLog(`[CMD] Entire world map revealed`, true);
    });

    cmds.set("max_hp", (args) => {
      const val = parseInt(args, 10);
      if (!isNaN(val)) { this.player.maxHp = val; this.player.hp = Math.min(this.player.hp, val); this.callbacks.updateHUD(); debugPanelLog(`[CMD] Max HP set to ${val}`, true); }
      else debugPanelLog(`Usage: /max_hp <amount>`, true);
    });
    cmds.set("maxhp", cmds.get("max_hp")!);

    cmds.set("max_mp", (args) => {
      const val = parseInt(args, 10);
      if (!isNaN(val)) { this.player.maxMp = val; this.player.mp = Math.min(this.player.mp, val); this.callbacks.updateHUD(); debugPanelLog(`[CMD] Max MP set to ${val}`, true); }
      else debugPanelLog(`Usage: /max_mp <amount>`, true);
    });
    cmds.set("maxmp", cmds.get("max_mp")!);

    cmds.set("level", (args) => {
      const arg = args.trim().toLowerCase();
      let targetLevel: number;
      if (arg === "max") {
        targetLevel = 20;
      } else {
        targetLevel = parseInt(arg, 10);
      }
      if (!isNaN(targetLevel) && targetLevel >= 1 && targetLevel <= 20) {
        while (this.player.level + (this.player.pendingLevelUps ?? 0) < targetLevel) {
          const virtualLevel = this.player.level + (this.player.pendingLevelUps ?? 0);
          const needed = xpForLevel(virtualLevel + 1) - this.player.xp;
          awardXP(this.player, Math.max(needed, 0));
        }
        const result = processPendingLevelUps(this.player);
        this.callbacks.updateHUD();
        debugPanelLog(`[CMD] Level set to ${this.player.level}`, true);
        if (result.asiGained > 0 || this.player.pendingStatPoints > 0) {
          this.scene.time.delayedCall(200, () => this.callbacks.showStatOverlay());
        }
      } else debugPanelLog(`Usage: /level <1-20|max>`, true);
    });
    cmds.set("lvl", cmds.get("level")!);

    cmds.set("item", (args) => {
      const itemId = args.trim();
      if (itemId.toLowerCase() === "all") {
        let count = 0;
        for (const item of ITEMS) {
          this.player.inventory.push({ ...item });
          count++;
        }
        debugPanelLog(`[CMD] Added all ${count} items to inventory`, true);
        this.suppressDebugAchievements();
        this.callbacks.autoSave();
      } else if (itemId) {
        const item = getItem(itemId);
        if (item) {
          this.player.inventory.push({ ...item });
          debugPanelLog(`[CMD] Added ${item.name} to inventory`, true);
          this.suppressDebugAchievements();
          this.callbacks.autoSave();
        } else {
          debugPanelLog(`[CMD] Unknown item: ${itemId}`, true);
        }
      } else debugPanelLog(`Usage: /item <itemId|all>`, true);
    });

    cmds.set("weather", (args) => {
      const weatherArg = args.trim().toLowerCase();
      const weatherMap: Record<string, WeatherType> = {
        clear: WeatherType.Clear,
        rain: WeatherType.Rain,
        snow: WeatherType.Snow,
        sandstorm: WeatherType.Sandstorm,
        storm: WeatherType.Storm,
        fog: WeatherType.Fog,
      };
      const wt = weatherMap[weatherArg];
      if (wt) {
        this.weatherState.current = wt;
        this.callbacks.applyDayNightTint();
        this.callbacks.updateWeatherParticles();
        this.callbacks.updateHUD();
        this.callbacks.updateAudio();
        debugPanelLog(`[CMD] Weather set to ${wt}`, true);
      } else {
        debugPanelLog(`Usage: /weather <clear|rain|snow|sandstorm|storm|fog>`, true);
      }
    });

    cmds.set("time", (args) => {
      const timeArg = args.trim().toLowerCase();
      const timeMap: Record<string, number> = {
        dawn: 0,
        day: 45,
        dusk: 220,
        night: 265,
      };
      const step = timeMap[timeArg];
      if (step !== undefined) {
        this.timeStep = step;
        this.callbacks.applyDayNightTint();
        this.callbacks.updateHUD();
        this.callbacks.updateAudio();
        debugPanelLog(`[CMD] Time set to ${timeArg} (step ${step})`, true);
      } else {
        debugPanelLog(`Usage: /time <dawn|day|dusk|night>`, true);
      }
    });

    cmds.set("quest", (args) => {
      const parts = args.trim().split(/\s+/).filter(Boolean);
      const action = parts[0]?.toLowerCase() ?? "list";
      const normalizeQuery = (value: string): string =>
        value.toLowerCase().replace(/[^a-z0-9]/g, "");
      const resolveQuestId = (value: string | undefined): QuestId | undefined => {
        if (!value) return undefined;
        const normalized = normalizeQuery(value);
        if (normalized === "main") return MAIN_QUEST_ID;
        if (normalized === "side") return SIDE_QUEST_ID;
        return QUEST_IDS.find((questId) =>
          normalizeQuery(questId) === normalized
          || normalizeQuery(QUESTS[questId].name) === normalized
        );
      };

      if (action === "list") {
        debugPanelLog("── Quest State ──", true);
        for (const questId of QUEST_IDS) {
          const quest = QUESTS[questId];
          const progress = this.player.progression.quests.quests[questId];
          const stage = quest.stages[progress.stage];
          debugPanelLog(
            `  ${questId}: ${progress.status} ${progress.stage}/${quest.stages.length - 1} (${stage.id}: ${stage.title})`,
            true,
          );
        }
        return;
      }

      const questId = resolveQuestId(parts[1]);
      if (!questId) {
        debugPanelLog(
          `Usage: /quest <list|advance|set> <${QUEST_IDS.join("|")}> [stage|locked|active|completed]`,
          true,
        );
        return;
      }

      let result;
      beginAchievementDebugMutation(this.player);
      try {
        if (action === "advance") {
          result = advanceQuest(this.player, questId, this.defeatedBosses);
        } else if (action === "set") {
          const targetArg = parts[2]?.toLowerCase();
          const statuses: QuestStatus[] = ["locked", "active", "completed"];
          const status = statuses.find((value) => value === targetArg);
          if (status) {
            result = setQuestState(
              this.player,
              questId,
              status,
              this.defeatedBosses,
            );
          } else if (targetArg && /^\d+$/.test(targetArg)) {
            result = setQuestState(
              this.player,
              questId,
              Number.parseInt(targetArg, 10),
              this.defeatedBosses,
            );
          } else if (targetArg) {
            const stageId = QUESTS[questId].stages.find(
              (stage) => stage.id.toLowerCase() === targetArg,
            )?.id;
            result = stageId
              ? setQuestStageById(
                this.player,
                questId,
                stageId,
                this.defeatedBosses,
              )
              : undefined;
            if (!result) {
              debugPanelLog(
                `Unknown stage "${parts[2]}". Available: ${QUESTS[questId].stages.map((stage) => stage.id).join(", ")}`,
                true,
              );
              return;
            }
          } else {
            debugPanelLog(
              `Usage: /quest set ${questId} <stage-number|stage-id|locked|active|completed>`,
              true,
            );
            return;
          }
        } else {
          debugPanelLog(
            `Usage: /quest <list|advance|set> <${QUEST_IDS.join("|")}> [state]`,
            true,
          );
          return;
        }
      } finally {
        endAchievementDebugMutation(this.player);
      }

      debugPanelLog(`[CMD] ${result.line}`, true);
      if (result.rewardText) {
        debugPanelLog(`[CMD] Reward: ${result.rewardText}`, true);
      }
      if (result.changed) {
        this.suppressDebugAchievements();
        const recruitments = synchronizeCompanionRecruitment(this.player);
        for (const recruitment of recruitments) {
          debugPanelLog(`[CMD] ${recruitment.message}`, true);
        }
        this.callbacks.autoSave();
        this.callbacks.renderMap();
        this.callbacks.applyDayNightTint();
        this.callbacks.createPlayer();
        this.callbacks.updateHUD();
        this.callbacks.refreshQuestUI();
        if (recruitments.length > 0) {
          this.callbacks.refreshPartyActors();
        }
      }
    });

    cmds.set("event", (args) => {
      const parts = args.trim().split(/\s+/).filter(Boolean);
      const action = parts[0]?.toLowerCase() ?? "list";
      if (action === "list") {
        debugPanelLog("── World Events ──", true);
        for (const line of this.callbacks.listWorldEvents()) {
          debugPanelLog(`  ${line}`, true);
        }
        return;
      }
      if (action === "trigger" && parts[1]) {
        try {
          debugPanelLog(
            `[CMD] ${this.callbacks.triggerWorldEvent(parts[1])}`,
            true,
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          debugPanelLog(`[CMD] Event trigger failed: ${message}`, true);
        }
        return;
      }
      if (action === "reset") {
        debugPanelLog(`[CMD] ${this.callbacks.resetWorldEvents()}`, true);
        return;
      }
      debugPanelLog("Usage: /event <list|trigger eventId|reset>", true);
    });

    cmds.set("gather", (args) => {
      const parts = args.trim().split(/\s+/).filter(Boolean);
      const action = parts[0]?.toLowerCase() ?? "status";
      if (action === "list") {
        const nodes = this.callbacks.listGatheringNodes();
        debugPanelLog("── Gathering Nodes ──", true);
        if (nodes.length === 0) debugPanelLog("  No reachable nodes.", true);
        for (const line of nodes) debugPanelLog(`  ${line}`, true);
        return;
      }
      if (action === "status") {
        for (const line of this.callbacks.gatheringStatus()) {
          debugPanelLog(`[CMD] ${line}`, true);
        }
        return;
      }
      if (action === "trigger" && parts[1]) {
        debugPanelLog(`[CMD] ${this.callbacks.triggerGathering(parts[1])}`, true);
        return;
      }
      if (action === "near" && parts[1]) {
        debugPanelLog(`[CMD] ${this.callbacks.nearGathering(parts[1])}`, true);
        return;
      }
      if (action === "resolve" && (parts[1] === "success" || parts[1] === "failure")) {
        debugPanelLog(
          `[CMD] ${this.callbacks.resolveGathering(parts[1] === "success")}`,
          true,
        );
        return;
      }
      if (action === "reset") {
        debugPanelLog(`[CMD] ${this.callbacks.resetGathering()}`, true);
        return;
      }
      debugPanelLog(
        "Usage: /gather <list|status|near|trigger fishing|mining|foraging|resolve success|failure|reset>",
        true,
      );
    });

    cmds.set("minigame", (args) => {
      for (const message of this.callbacks.minigameCommand(args)) {
        debugPanelLog(`[MINIGAME] ${message}`, true);
      }
    });

    cmds.set("craft", (args) => {
      const result = executeCraftingDebugCommand(
        this.player,
        this.codex,
        args,
      );
      for (const line of result.lines) {
        debugPanelLog(`[CMD] ${line}`, true);
      }
      if (result.changed) {
        this.suppressDebugAchievements();
        this.callbacks.updateHUD();
        this.callbacks.refreshPartyActors();
        this.callbacks.autoSave();
      }
    });

    const runSocialCommand = (
      domain: "alignment" | "reputation",
      args: string,
    ): void => {
      const result = executeSocialDebugCommand(
        this.player,
        domain,
        args,
        this.codex,
      );
      for (const line of result.lines) {
        debugPanelLog(`[CMD] ${line}`, true);
      }
      if (result.changed) {
        this.suppressDebugAchievements();
        this.callbacks.updateHUD();
        this.callbacks.autoSave();
      }
    };
    cmds.set("alignment", (args) => runSocialCommand("alignment", args));
    cmds.set("reputation", (args) => runSocialCommand("reputation", args));
    cmds.set("rep", cmds.get("reputation")!);

    cmds.set("companion", (args) => {
      const parts = args.trim().split(/\s+/).filter(Boolean);
      const action = parts[0]?.toLowerCase() ?? "list";
      if (action === "list") {
        debugPanelLog("── Companion State ──", true);
        for (const companionId of COMPANION_IDS) {
          const companion = getCompanion(this.player.party, companionId);
          debugPanelLog(
            companion
              ? `  ${companionId}: Lv.${companion.level} ${companion.controlMode} HP ${companion.hp}/${companion.maxHp}`
              : `  ${companionId}: not recruited`,
            true,
          );
        }
        return;
      }
      if (action === "recruit") {
        const query = parts[1]?.toLowerCase();
        const ids = query === "all"
          ? [...COMPANION_IDS]
          : isCompanionId(query) ? [query] : [];
        if (ids.length === 0) {
          debugPanelLog(
            `Usage: /companion recruit <${COMPANION_IDS.join("|")}|all>`,
            true,
          );
          return;
        }
        for (const companionId of ids) {
          debugPanelLog(
            `[CMD] ${recruitCompanion(this.player, companionId).message}`,
            true,
          );
        }
      } else if (action === "mode") {
        const companionId = parts[1]?.toLowerCase();
        const mode = parts[2]?.toLowerCase();
        const companion = isCompanionId(companionId)
          ? getCompanion(this.player.party, companionId)
          : undefined;
        if (!companion || (mode !== "manual" && mode !== "gambit")) {
          debugPanelLog(
            `Usage: /companion mode <${COMPANION_IDS.join("|")}> <manual|gambit>`,
            true,
          );
          return;
        }
        companion.controlMode = mode;
        debugPanelLog(
          `[CMD] ${companion.name} control set to ${mode}`,
          true,
        );
      } else if (action === "heal") {
        this.player.hp = this.player.maxHp;
        this.player.mp = this.player.maxMp;
        for (const companion of this.player.party.companions) {
          companion.hp = companion.maxHp;
          companion.mp = companion.maxMp;
        }
        debugPanelLog("[CMD] Party fully restored", true);
      } else if (action === "gambits") {
        const companionId = parts[1]?.toLowerCase();
        const companion = isCompanionId(companionId)
          ? getCompanion(this.player.party, companionId)
          : undefined;
        if (!companion) {
          debugPanelLog(
            `Usage: /companion gambits <${COMPANION_IDS.join("|")}>`,
            true,
          );
          return;
        }
        debugPanelLog(`── ${companion.name} Gambits ──`, true);
        for (const rule of companion.gambits) {
          debugPanelLog(
            `  ${rule.rank}. ${rule.enabled ? "ON" : "OFF"} ${formatGambitRule(rule)}`,
            true,
          );
        }
      } else {
        debugPanelLog(
          "Usage: /companion <list|recruit|mode|heal|gambits>",
          true,
        );
        return;
      }
      this.suppressDebugAchievements();
      this.callbacks.autoSave();
      this.callbacks.renderMap();
      this.callbacks.createPlayer();
      this.callbacks.updateHUD();
      this.callbacks.refreshPartyActors();
    });

    cmds.set("spawn", (args) => {
      const query = args.trim().toLowerCase();
      if (!query) { debugPanelLog(`Usage: /spawn <monster|traveler|adventurer|merchant|hermit>`, true); return; }

      const specialAliases: Record<string, SpecialNpcKind> = {
        traveler: "traveler",
        traveller: "traveler",
        adventurer: "adventurer",
        merchant: "wanderingMerchant",
        "wandering merchant": "wanderingMerchant",
        wanderingmerchant: "wanderingMerchant",
        hermit: "hermit",
      };
      const specialKind = specialAliases[query];
      if (specialKind) {
        if (this.player.position.inCity || this.player.position.inDungeon) {
          debugPanelLog(`[CMD] Must be on the overworld to spawn special NPCs. Leave the city/dungeon first.`, true);
          return;
        }
        this.pendingSpecialSpawns.push(specialKind);
        const chunk = getChunk(this.player.position.chunkX, this.player.position.chunkY);
        if (chunk) {
          this.callbacks.spawnSpecialNpcs(chunk);
        }
        debugPanelLog(`[CMD] Spawned ${SPECIAL_NPC_DEFS[specialKind].label} on the overworld!`, true);
        return;
      }

      const found = findMonster(query);
      if (found) {
        debugPanelLog(`[CMD] Spawning ${found.name}...`, true);
        markNextBattleAsDebug(this.player);
        this.callbacks.startBattle({ ...found });
      } else {
        debugPanelLog(`[CMD] Unknown: "${args.trim()}". Try a monster name/id, or: traveler, adventurer, merchant, hermit`, true);
      }
    });

    cmds.set("battleview", (args) => {
      const [monsterQuery, biome, timeArg, weatherArg] = args
        .trim()
        .split(/\s+/);
      const monster = monsterQuery ? findMonster(monsterQuery) : undefined;
      const groupTemplate = monsterQuery
        ? getMonsterGroupTemplate(monsterQuery)
        : undefined;
      const encounter = monster ?? (
        groupTemplate ? createGroupEncounter(groupTemplate) : undefined
      );
      const timeSteps: Record<string, number> = {
        dawn: 10,
        day: 100,
        dusk: 235,
        night: 300,
      };
      const weatherTypes: Record<string, WeatherType> = {
        clear: WeatherType.Clear,
        rain: WeatherType.Rain,
        snow: WeatherType.Snow,
        sandstorm: WeatherType.Sandstorm,
        storm: WeatherType.Storm,
        fog: WeatherType.Fog,
      };
      const timeStep = timeArg ? timeSteps[timeArg.toLowerCase()] : undefined;
      const weather = weatherArg
        ? weatherTypes[weatherArg.toLowerCase()]
        : undefined;
      if (!encounter || !biome || timeStep === undefined || weather === undefined) {
        debugPanelLog(
          "Usage: /battleview <monster|group> <biome> "
            + "<dawn|day|dusk|night> "
            + "<clear|rain|snow|sandstorm|storm|fog>",
          true,
        );
        return;
      }
      this.timeStep = timeStep;
      this.weatherState.current = weather;
      markNextBattleAsDebug(this.player);
      debugPanelLog(
        `[CMD] Battle view ${monsterQuery}/${biome}/${timeArg}/${weather}`,
        true,
      );
      this.callbacks.startBattle(encounter, biome);
    });

    cmds.set("cutsceneview", (args) => {
      const [cutsceneArg, fixtureArg, loadoutArg] = args.trim().split(/\s+/);
      if (cutsceneArg === "list") {
        debugPanelLog(
          `Hero cutscenes (${getHeroCutsceneIds().length}):`,
          true,
        );
        for (const cutsceneId of getHeroCutsceneIds()) {
          debugPanelLog(`  ${cutsceneId}`, true);
        }
        debugPanelLog(
          `Fixtures: ${HERO_VISUAL_FIXTURE_IDS.join(", ")}`,
          true,
        );
        debugPanelLog(
          `Loadouts: ${HERO_VISUAL_LOADOUT_IDS.join(", ")}`,
          true,
        );
        return;
      }
      if (
        !cutsceneArg
        || !isCutsceneId(cutsceneArg)
        || !getHeroCutsceneIds().includes(cutsceneArg)
        || !fixtureArg
        || !isHeroVisualFixtureId(fixtureArg)
        || !loadoutArg
        || !isHeroVisualLoadoutId(loadoutArg)
      ) {
        debugPanelLog(
          "Usage: /cutsceneview <hero-cutscene-id> "
          + `<${HERO_VISUAL_FIXTURE_IDS.join("|")}> `
          + `<${HERO_VISUAL_LOADOUT_IDS.join("|")}>`,
          true,
        );
        return;
      }
      const heroVisual = createDebugHeroVisualDescriptor(
        fixtureArg,
        loadoutArg,
      );
      if (!this.callbacks.startCutsceneView(cutsceneArg, heroVisual)) {
        debugPanelLog("[CMD] Cutscene view could not start.", true);
        return;
      }
      debugPanelLog(
        `[CMD] Cutscene view ${cutsceneArg} / ${fixtureArg} / ${loadoutArg}`,
        true,
      );
    });

    cmds.set("teleport", (args) => {
      const parts = args.trim().split(/\s+/);
      const nameArg = args.trim().toLowerCase();
      if (nameArg && (parts.length !== 2 || isNaN(parseInt(parts[0], 10)))) {
        const city = CITIES.find((c) => c.name.toLowerCase() === nameArg || c.id.toLowerCase() === nameArg);
        if (city) {
          const island = getIslandForCity(city.id);
          if (!isIslandCityAvailable(city.id, this.player.newGamePlus)
            || island?.minimumNewGamePlusCycle !== undefined) {
            debugPanelLog("[CMD] Secret islands require NG+ and a boat approach through /island.", true);
            return;
          }
          this.player.position.chunkX = city.chunkX;
          this.player.position.chunkY = city.chunkY;
          this.player.position.x = city.tileX;
          this.player.position.y = city.tileY;
          if (this.player.position.inDungeon) { this.player.position.inDungeon = false; this.player.position.dungeonId = ""; }
          if (this.player.position.inCity) { this.player.position.inCity = false; this.player.position.cityId = ""; }
          this.callbacks.renderMap();
          this.callbacks.createPlayer();
          this.callbacks.updateHUD();
          debugPanelLog(`[CMD] Teleported to city ${city.name}`, true);
          return;
        }
        const dungeon = DUNGEONS.find((d) => d.name.toLowerCase() === nameArg || d.id.toLowerCase() === nameArg);
        if (dungeon) {
          this.player.position.chunkX = dungeon.entranceChunkX;
          this.player.position.chunkY = dungeon.entranceChunkY;
          this.player.position.x = dungeon.entranceTileX;
          this.player.position.y = dungeon.entranceTileY;
          if (this.player.position.inDungeon) { this.player.position.inDungeon = false; this.player.position.dungeonId = ""; }
          if (this.player.position.inCity) { this.player.position.inCity = false; this.player.position.cityId = ""; }
          this.callbacks.renderMap();
          this.callbacks.createPlayer();
          this.callbacks.updateHUD();
          debugPanelLog(`[CMD] Teleported to dungeon ${dungeon.name}`, true);
          return;
        }
        const allNames = [
          ...CITIES.filter((c) => isIslandCityAvailable(c.id, this.player.newGamePlus))
            .map((c) => ({ label: c.name, type: "city" })),
          ...DUNGEONS.map((d) => ({ label: d.name, type: "dungeon" })),
        ];
        const match = allNames.find((n) => n.label.toLowerCase().includes(nameArg));
        if (match) {
          cmds.get("teleport")!(match.label);
          return;
        }
        debugPanelLog(`[CMD] No city or dungeon matching "${args.trim()}". Use /tp <name> or /tp <x> <y>`, true);
        return;
      }
      if (parts.length !== 2) { debugPanelLog(`Usage: /teleport <chunkX> <chunkY> or /teleport <cityName>`, true); return; }
      const cx = parseInt(parts[0], 10);
      const cy = parseInt(parts[1], 10);
      if (isNaN(cx) || isNaN(cy) || cx < 0 || cx >= WORLD_WIDTH || cy < 0 || cy >= WORLD_HEIGHT) {
        debugPanelLog(`[CMD] Invalid chunk coords. Range: 0-${WORLD_WIDTH - 1} x 0-${WORLD_HEIGHT - 1}`, true);
        return;
      }
      const chunk = getChunk(cx, cy);
      if (!chunk) { debugPanelLog(`[CMD] No chunk at (${cx}, ${cy})`, true); return; }
      this.player.position.chunkX = cx;
      this.player.position.chunkY = cy;
      this.player.position.x = Math.floor(MAP_WIDTH / 2);
      this.player.position.y = Math.floor(MAP_HEIGHT / 2);
      if (this.player.position.inDungeon) {
        this.player.position.inDungeon = false;
        this.player.position.dungeonId = "";
      }
      this.callbacks.renderMap();
      this.callbacks.createPlayer();
      this.callbacks.updateHUD();
      debugPanelLog(`[CMD] Teleported to chunk (${cx}, ${cy}) — ${chunk.name}`, true);
    });
    cmds.set("tp", cmds.get("teleport")!);

    cmds.set("near", (args) => {
      const query = args.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
      if (!query) {
        debugPanelLog("Usage: /near <questNpcId>", true);
        return;
      }
      if (!this.player.position.inCity) {
        debugPanelLog("[CMD] Enter a city before using /near.", true);
        return;
      }
      const city = getCity(this.player.position.cityId);
      if (!city || this.player.position.cityChunkIndex !== 0) {
        debugPanelLog("[CMD] Quest NPC positioning is only available in a city's primary district.", true);
        return;
      }
      const cityNpcs = CITY_NPCS[city.id] ?? [];
      const target = cityNpcs.find((npc) =>
        npc.questNpcId?.toLowerCase().replace(/[^a-z0-9]/g, "") === query
      );
      if (!target?.questNpcId) {
        debugPanelLog(`[CMD] No quest NPC matching "${args.trim()}" in ${city.name}.`, true);
        return;
      }
      const occupied = new Set(
        cityNpcs
          .filter((npc) => npc !== target)
          .map((npc) => `${npc.x},${npc.y}`),
      );
      const cityMap = getCityChunkMap(city, 0);
      const adjacent = [
        { x: target.x, y: target.y + 1 },
        { x: target.x, y: target.y - 1 },
        { x: target.x + 1, y: target.y },
        { x: target.x - 1, y: target.y },
      ].find(({ x, y }) => {
        const terrain = cityMap[y]?.[x];
        return terrain !== undefined
          && isWalkable(terrain)
          && !occupied.has(`${x},${y}`);
      });
      if (!adjacent) {
        debugPanelLog(`[CMD] No walkable tile beside ${target.questNpcId}.`, true);
        return;
      }
      this.player.position.x = adjacent.x;
      this.player.position.y = adjacent.y;
      this.callbacks.createPlayer();
      this.callbacks.updateHUD();
      debugPanelLog(`[CMD] Positioned beside ${target.questNpcId}.`, true);
    });

    cmds.set("readable", (args) => {
      const query = args.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
      const readable = CODEX_READABLES.find((candidate) =>
        candidate.id.toLowerCase().replace(/[^a-z0-9]/g, "") === query
      );
      if (!readable) {
        debugPanelLog(`Usage: /readable <${CODEX_READABLES.map(
          (candidate) => candidate.id,
        ).join("|")}>`, true);
        return;
      }
      if (
        !this.player.position.inCity
        || this.player.position.cityId !== readable.cityId
        || this.player.position.cityChunkIndex !== readable.cityChunkIndex
      ) {
        debugPanelLog(
          `[CMD] Enter ${readable.cityId} district ${readable.cityChunkIndex} first.`,
          true,
        );
        return;
      }
      const city = getCity(readable.cityId);
      if (!city) return;
      const cityMap = getCityChunkMap(city, readable.cityChunkIndex);
      const adjacent = [
        { x: readable.x + 1, y: readable.y },
        { x: readable.x - 1, y: readable.y },
        { x: readable.x, y: readable.y + 1 },
        { x: readable.x, y: readable.y - 1 },
      ].find(({ x, y }) => {
        const terrain = cityMap[y]?.[x];
        return terrain !== undefined && isWalkable(terrain);
      });
      if (!adjacent) {
        debugPanelLog(`[CMD] No walkable tile beside ${readable.id}.`, true);
        return;
      }
      this.player.position.x = adjacent.x;
      this.player.position.y = adjacent.y;
      this.callbacks.createPlayer();
      this.callbacks.updateHUD();
      debugPanelLog(`[CMD] Positioned beside readable ${readable.id}.`, true);
    });

    cmds.set("audio", (args) => {
      const sub = args.trim().toLowerCase();
      if (sub === "play" || sub === "demo") {
        debugPanelLog(`[CMD] Playing audio demo... (each sound ~3s)`, true);
        audioEngine.init();
        audioEngine.playAllSounds().then(() => {
          debugPanelLog(`[CMD] Audio demo complete.`, true);
          this.callbacks.updateAudio();
        });
      } else if (sub === "mute") {
        const muted = audioEngine.toggleMute();
        debugPanelLog(`[CMD] Audio ${muted ? "muted" : "unmuted"}`, true);
      } else if (sub === "stop") {
        audioEngine.stopAll();
        debugPanelLog(`[CMD] Audio stopped`, true);
      } else {
        debugPanelLog(`Usage: /audio <play|mute|stop>`, true);
      }
    });

    cmds.set("mount", (args) => {
      const id = args.trim().toLowerCase();
      if (!id || id === "none" || id === "off") {
        this.player.mountId = "";
        debugPanelLog(`[CMD] Dismounted`, true);
      } else {
        const mount = getMount(id);
        if (mount) {
          this.player.mountId = mount.id;
          const mountItemId = `mount${mount.id.charAt(0).toUpperCase()}${mount.id.slice(1)}`;
          const mountItem = getItem(mountItemId);
          if (mountItem && !this.player.inventory.some((i) => i.id === mountItemId)) {
            this.player.inventory.push({ ...mountItem });
            debugPanelLog(`[CMD] Spawned ${mount.name} item & mounted (speed ×${mount.speedMultiplier})`, true);
          } else {
            debugPanelLog(`[CMD] Mounted ${mount.name} (speed ×${mount.speedMultiplier})`, true);
          }
        } else {
          debugPanelLog(`Unknown mount: ${id}. Available: donkey, horse, warHorse, shadowSteed`, true);
        }
      }
      this.callbacks.createPlayer();
      this.callbacks.updateHUD();
      this.callbacks.autoSave();
    });

    cmds.set("codex", (_args) => {
      let count = 0;
      for (const m of ALL_MONSTERS) {
        if (!(m.id in this.codex.entries)) {
          recordDefeat(this.codex, m, true, []);
          count++;
        }
      }
      const knowledge = unlockCodexEntries(
        this.codex,
        CODEX_KNOWLEDGE_ENTRIES.map((entry) => entry.id),
      );
      debugPanelLog(
        `[CMD] Discovered ${count} monsters and ${knowledge.unlockedIds.length} knowledge entries`,
        true,
      );
      this.suppressDebugAchievements();
      this.callbacks.autoSave();
    });

    cmds.set("achievement", (args) => {
      const result = executeAchievementDebugCommand({
        player: this.player,
        defeatedBosses: this.defeatedBosses,
        codex: this.codex,
      }, args);
      for (const line of result.lines) {
        debugPanelLog(`[CMD] ${line}`, true);
      }
      if (result.changed) this.callbacks.autoSave();
    });
    cmds.set("achievements", cmds.get("achievement")!);

    cmds.set("feature", (args) => {
      const result = executeFeatureDiscoveryDebugCommand(this.player, args);
      for (const line of result.lines) {
        debugPanelLog(`[CMD] ${line}`, true);
      }
      if (result.changed) this.callbacks.autoSave();
    });
    cmds.set("features", cmds.get("feature")!);
    cmds.set("devotion", (args) => {
      if (this.callbacks.isInputBlocked()) {
        debugPanelLog("[CMD] Close the current overlay before devotion debug commands.", true);
        return;
      }
      const result = executeDevotionDebugCommand(this.player, args);
      result.lines.forEach((line) => debugPanelLog(`[CMD] ${line}`, true));
      if (result.relocated) this.callbacks.restartScene();
      if (result.changed) this.callbacks.autoSave();
    });

    const helpEntries: HelpEntry[] = [
      ...SHARED_HELP,
      { usage: "/reveal", desc: "Reveal entire world map" },
      { usage: "/max_hp <n>", desc: "Set max HP (alias: /maxhp)" },
      { usage: "/max_mp <n>", desc: "Set max MP (alias: /maxmp)" },
      { usage: "/level <1-20|max>", desc: "Set level (alias: /lvl)" },
      { usage: "/item <id|all>", desc: "Add item (or all) to inventory" },
      { usage: "/weather <w>", desc: "Set weather (clear|rain|snow|sandstorm|storm|fog)" },
      { usage: "/time <t>", desc: "Set time (dawn|day|dusk|night)" },
      { usage: "/quest <cmd>", desc: "Quest: list | advance <id> | set <id> <state>" },
      { usage: "/event <cmd>", desc: "World events: list | trigger <id> | reset" },
      { usage: "/gather <cmd>", desc: "Gathering: list|status|trigger|resolve|reset" },
      { usage: "/craft <cmd>", desc: "Crafting: list|unlock|lock|craft|material|status|reset" },
      { usage: "/minigame <cmd>", desc: "Activities: list|status|near|play; debug play grants no rewards" },
      { usage: "/alignment <cmd>", desc: "Alignment: list|explain|set|adjust" },
      { usage: "/reputation <cmd>", desc: "Reputation: list|explain|set|adjust (alias: /rep)" },
      { usage: "/spawn <name>", desc: "Spawn monster or NPC (traveler/adventurer/merchant/hermit)" },
      {
        usage: "/battleview <monster> <biome> <time> <weather>",
        desc: "Launch a deterministic backdrop test battle",
      },
      {
        usage: "/cutsceneview <id> <fixture> <loadout>",
        desc: "Launch any hero cutscene with deterministic hero visuals",
      },
      { usage: "/audio <cmd>", desc: "Audio: play (demo all) | mute | stop" },
      { usage: "/teleport <x> <y>", desc: "Teleport to chunk or /tp <name>" },
      { usage: "/near <questNpcId>", desc: "Stand beside a quest NPC in the current city" },
      { usage: "/readable <id>", desc: "Stand beside a Codex readable in the current city" },
      { usage: "/mount <id>", desc: "Mount: donkey|horse|warHorse|shadowSteed|none" },
      { usage: "/codex all", desc: "Discover all codex entries" },
      { usage: "/achievement <cmd>", desc: "Achievements: list|unlock|reset|progress|explain" },
      { usage: "/feature <cmd>", desc: "Features: list|reveal|hide|reset|explain" },
      { usage: "/devotion <cmd>", desc: "Devotion: list|status|near <temple>|source <source> (no natural points)" },
      { usage: "/companion <cmd>", desc: "Companions: list|recruit|mode|heal|gambits" },
      { usage: "/boat <cmd>", desc: "Boats: list|status|<id>" },
      { usage: "/port <cmd>", desc: "Ports: list|<id>" },
      { usage: "/route <cmd>", desc: "Routes: list|<id>" },
      { usage: "/sail on|off", desc: "Toggle validated debug sailing" },
      { usage: "/sea <cmd>", desc: "Sea: status|<monsterId>" },
      { usage: "/kraken", desc: "Start the Kraken encounter" },
      { usage: "/island <cmd>", desc: "Islands: list|<id>" },
    ];

    registerCommandRouter(cmds, "Overworld", helpEntries);
  }
}
