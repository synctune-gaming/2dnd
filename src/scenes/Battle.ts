/**
 * Turn-based battle scene with D&D dice mechanics.
 */

import * as Phaser from "phaser";
import { getNextLevelXP } from "../systems/classProgression";
import { installSceneLayoutAudit, registerLayoutGroup } from "../managers/layout";
import type { Monster, MonsterAbility } from "../data/monsters";
import { getMonsterTextureKey } from "../data/monsterFamilies";
import {
  createSoloEncounter,
  type MonsterEncounter,
} from "../data/monsterGroups";
import {
  getSpell,
  getSpellTargetType,
  type Spell,
} from "../data/spells";
import {
  getAbility,
  getAbilityRange,
  getAbilityTargetType,
  getAbilityPhysicalDamageType,
  type Ability,
} from "../data/abilities";
import { getItem, getItemDescription, getWeaponPhysicalDamageType, type Item } from "../data/items";
import { getTargetableBodyParts, type BodyPart, type BodyPartId } from "../data/anatomy";
import type { PhysicalDamageType } from "../data/damageTypes";
import { discoverCraftingRecipes } from "../systems/crafting";
import type { PlayerState } from "../systems/player";
import {
  getArmorClass,
  useItem,
  xpForLevel,
} from "../systems/player";
import {
  playerAttack,
  playerOffHandAttack,
  playerCastSpellAtTargets,
  playerUseAbility,
  monsterAttackTarget,
  monsterUseAbilityTarget,
  attemptFlee,
} from "../systems/combat";
import type { CombatResult, HealingTarget } from "../systems/combat";
import {
  getEscapeInitiativeMalus,
  getInitiativeEscapeBonus,
  isEncounterEscapable,
  registerEscape,
  resetEscapePenalty,
} from "../systems/escape";
import {
  createBattleActionEconomy,
  createPlayerBattleActionSource,
  consumeBattleActionEconomy,
  executeValidatedBattleAction,
  validateBattleAction,
  type BattleActionSource,
  type BattleActionEconomyState,
  type BattleActionExecutionContext,
  type BattleActionPlan,
  type ResolvedBattleAction,
} from "../systems/battleActions";
import {
  executeTimedBattleTimeout,
  type BattleTimedDecision,
} from "../systems/battleTiming";
import {
  createBattleTimingSettings,
  resolveBattleTimingSettings,
} from "../systems/battleTimingSettings";
import type { BattleTimingAdjustment, BattleTimingSettings } from "../data/battleTiming";
import { abilityModifier } from "../systems/dice";
import { captureDamageApplication, captureEffectAdjustment, captureEffectApplication } from "../systems/effectRolls";
import { getActorAbilityRejection } from "../systems/classProgression";
import {
  isDebug,
  debugLog,
  debugPanelLog,
  debugPanelState,
  setDebugCommandHandler,
} from "../config";
import type { CodexData } from "../systems/codex";
import {
  discoverAC,
  discoverElement,
  discoverPhysical,
  replayCodexUnlocks,
} from "../systems/codex";
import type {
  Element,
  ElementalInteraction,
} from "../data/elements";
import { type WeatherState, WeatherType, createWeatherState, getWeatherAccuracyPenalty, getMonsterWeatherBoost, WEATHER_LABEL } from "../systems/weather";
import type { SavedSpecialNpc } from "../data/npcs";
import { registerSharedHotkeys, buildSharedCommands, registerCommandRouter, SHARED_HELP, type HelpEntry } from "../systems/debug";
import { getTimePeriod, TimePeriod } from "../systems/daynight";
import { audioEngine } from "../systems/audio";
import {
  applyBattleActorTint,
  BattleBackdropRenderer,
} from "../renderers/battleBackdrop";
import {
  BATTLE_DEPTH, DEFAULT_BATTLE_STAGE, getBattleBackdropLayout, getBattleFormation, getBattlePartyPlacement,
} from "../renderers/battleDepth";
import { resolveHeroVisualDescriptor } from "../systems/heroVisuals";
import {
  acquireHeroTexture,
  type HeroTextureLease,
} from "../renderers/heroTextures";
import { BattlePartyRenderer } from "../renderers/battleParty";
import { BattleHudRenderer } from "../renderers/battleHud";
import { BattleCommandRenderer, type BattleCommand } from "../renderers/battleCommands";
import { BattleTurnOrderRenderer } from "../renderers/battleTurnOrder";
import { BattleLogManager } from "../managers/battleLog";
import { BattleDecisionMenu, type BattleDecisionMenuRow } from "../managers/battleDecisionMenu";
import { getBattleDecisionVisibility, getTargetHealthView } from "../systems/battleCinematic";
import { inputAvailability, inputSource } from "../systems/input";
import type { PortraitVisual } from "../systems/portraitArt";
import { createEnemyHudView, type BattleHudActionId, type BattleHudAlly } from "../systems/battleHud";
import { BattlePartyManager } from "../managers/battleParty";
import { BattleBodyTargetManager } from "../managers/battleBodyTarget";
import { getActiveWeaponSprite } from "../systems/classes";
import { BattlePresentationDirector, type BattleActionPresentation } from "../managers/battlePresentation";
import { BattleTimingManager } from "../managers/battleTiming";
import { BattleHeroDecisionManager } from "../managers/battleHeroDecision";
import {
  BattleDicePresenter,
  type ResolvedAttackDiceTarget,
  type ResolvedHealingDiceTarget,
} from "../managers/battleDice";
import { clearDicePresentation, resetDicePresentation } from "../managers/dicePresentation";
import { redactSavingThrowMessage, type DiceRollCategory } from "../systems/dicePresentation";
import {
  createActorTextureFamily,
  resolveMonsterTextureFamily,
} from "../renderers/actorTextures";
import { SceneTransitionManager } from "../managers/sceneTransition";
import {
  installSceneAccessibility,
  getAccessibilityPreferences,
} from "../systems/accessibility";
import {
  moveGridSelection,
  BATTLE_SIDEBAR_WIDTH,
  type GridNavigationDirection,
} from "../systems/layout";
import { CAMPAIGN_EPILOGUE_CUTSCENE_ID } from "../data/cutscenes";
import {
  applyPartyDefeat,
  createPartyActionSources,
  distributePartyVictory,
  type PartyDefeatResult,
} from "../systems/party";
import {
  clearAllEffects,
  getActiveEffectNames,
  getEffectACModifier,
  processEndOfTurn as processStatusEndOfTurn,
  processStartOfTurn as processStatusStartOfTurn,
} from "../systems/statusEffects";
import type { ActiveStatusEffect } from "../systems/statusEffects";
import {
  recordMonsterDefeats,
  type QuestUpdate,
} from "../systems/quests";
import {
  captureCutsceneTriggerSnapshot,
  collectNewlyTriggeredCutsceneIds,
  getNextPendingCutscene,
  queueCutscenes,
} from "../systems/cutscenes";
import { saveGame } from "../systems/save";
import { createSharedSceneState } from "../systems/sceneState";
import {
  consumeNextBattleDebugFlag,
  nextBattleAchievementSourceId,
  reconcileAchievements,
  recordAchievementEvent,
  isOneHitDefeat,
} from "../systems/achievements";
import {
  countAliveCombatants,
  createBattleResult,
  createGroupCombatants,
  createHeroCombatant,
  deriveMonsterStats,
  findLowestHpAllyIndex,
  getAttackRangeForWeapon,
  getBattleTargetIds,
  getCombatantById,
  getFormationAttackPenalty,
  getMonsterDefendChance,
  getSelectableTargetIndices,
  getSynergyACBonus,
  getSynergyAttackBonus,
  getSynergyDamageBonus,
  isCombatantActive,
  isPartyDefeated,
  isSynergyActive,
  recordGroupDefeats,
  resolveBattleRewards,
  rollBattleInitiative,
  selectMonsterTarget,
  type AttackRange,
  type BattleCombatantState,
  type BattleOutcome,
  type BattleResolutionHooks,
  type BattleReward,
  type BattleTurn,
  type CompanionTurnContext,
  type GroupCombatant,
  type PartyCombatant,
} from "../systems/groupCombat";
import { CodexDiscoveryManager } from "../managers/codexDiscovery";
import type { CodexKnowledgeEntry } from "../data/codexKnowledge";
import {
  STANDARD_DIFFICULTY_RULES,
  getCampaignDifficultyRules,
  getDifficultyTimingAdjustment,
  scaleEnemyDamage,
  type DifficultyRules,
} from "../systems/difficulty";
import { getEnemyAbilityChance } from "../systems/enemyTactics";

type BattlePhase = "init" | "playerTurn" | "monsterTurn" | "victory" | "defeat" | "fled";

interface PendingTargetAction {
  label: string;
  range: AttackRange;
  validIndices: number[];
  physicalType?: PhysicalDamageType;
  execute(targetIndex: number, bodyPartId?: BodyPartId): void;
}

export interface BattleSceneData {
  player: PlayerState;
  encounter?: MonsterEncounter;
  /** Legacy solo input retained for callers during scene-contract migration. */
  monster?: Monster;
  defeatedBosses: Set<string>;
  codex: CodexData;
  timeStep?: number;
  weatherState?: WeatherState;
  biome?: string;
  savedSpecialNpcs?: SavedSpecialNpc[];
  /** Additional accessor-backed party members supplied by companion systems. */
  partyCombatants?: PartyCombatant[];
  /** Runtime-only extension hooks; never persisted in save data. */
  battleHooks?: BattleResolutionHooks;
  battleTimingAdjustment?: BattleTimingAdjustment;
  codexDiscoveryIds?: string[];
}

export class BattleScene extends Phaser.Scene {
  private readonly sceneTransitions = new SceneTransitionManager(this);
  private player!: PlayerState;
  private difficultyRules: DifficultyRules = STANDARD_DIFFICULTY_RULES;
  private encounter!: MonsterEncounter;
  private combatants: GroupCombatant[] = [];
  private heroCombatant!: PartyCombatant;
  private partyCombatants: PartyCombatant[] = [];
  private partyActionSources: BattleActionSource[] = [];
  private battlePartyManager!: BattlePartyManager;
  private bodyTargetManager!: BattleBodyTargetManager;
  private battlePartyRenderer!: BattlePartyRenderer;
  private battleHud!: BattleHudRenderer;
  private battleOrder: BattleTurnOrderRenderer | null = null;
  private battleCommands: BattleCommandRenderer | null = null;
  private battleLog: BattleLogManager | null = null;
  private battlePresentation!: BattlePresentationDirector;
  private battleTiming: BattleTimingManager | null = null;
  private heroDecisions: BattleHeroDecisionManager | null = null;
  private timingSettings: BattleTimingSettings = createBattleTimingSettings();
  private battleDice!: BattleDicePresenter;
  private battleHooks: BattleResolutionHooks | undefined;
  private battleResultReported = false;
  private defeatResult: PartyDefeatResult | null = null;
  private playerEconomy!: BattleActionEconomyState;
  private defeatedBosses!: Set<string>;
  private codex!: CodexData;
  private timeStep = 0;
  private weatherState: WeatherState = createWeatherState();
  private savedSpecialNpcs: SavedSpecialNpc[] = [];
  private questUpdates: QuestUpdate[] = [];
  private codexDiscoveryIds: string[] = [];
  private codexDiscovery!: CodexDiscoveryManager;
  private battleHookCodexEntries: CodexKnowledgeEntry[] = [];
  private achievementBattleSourceId = "";
  private achievementBattleDebug = false;
  private oneHitDefeatIds = new Set<string>();
  private phase: BattlePhase = "init";
  private monsterSprites: Phaser.GameObjects.Sprite[] = [];
  private monsterShadows: Phaser.GameObjects.Ellipse[] = [];
  private synergyStatus = "";
  private hoveredEnemyId: string | null = null;
  private focusedEnemyId: string | null = null;
  private pointerSelection: { id: string; confirm(): void } | null = null;
  private targetCursor!: Phaser.GameObjects.Text;
  private targetHint!: Phaser.GameObjects.Text;
  private bodyAimButton!: Phaser.GameObjects.Text;
  private playerSprite!: Phaser.GameObjects.Sprite;
  private heroShadow: Phaser.GameObjects.Ellipse | undefined;
  private heroTextureLease: HeroTextureLease | null = null;
  private readonly partyPresentationKeys = new Map<string, string>();
  private actionDefinitions: BattleCommand[] = [];
  private actionButtonStateKey = "";
  private actionButtonActions: Array<() => void> = [];
  private selectedActionIndex = 0;
  private spellMenu: BattleDecisionMenu | null = null;
  private itemMenu: BattleDecisionMenu | null = null;
  private abilityMenu: BattleDecisionMenu | null = null;
  private battleItemPage = 0;
  private pendingTargetAction: PendingTargetAction | null = null;
  private selectedTargetIndex = 0;
  private turnOrder: BattleTurn[] = [];
  private currentTurnIndex = 0;
  private activeMonsterIndex: number | null = null;
  private warCryCombatants = new Set<number>();
  private inSurpriseRound = false;
  private surpriseQueue: number[] = [];
  private surpriseCursor = 0;

  private battleBackdrop!: BattleBackdropRenderer;
  private biome = "grass";
  private isReturningToOverworld = false;

  constructor() {
    super({ key: "BattleScene" });
  }

  private get targetCombatant(): GroupCombatant {
    const combatant = this.combatants[this.selectedTargetIndex];
    if (!combatant) {
      throw new Error(
        `[BattleScene] Invalid target index ${this.selectedTargetIndex}`,
      );
    }
    return combatant;
  }

  private get primaryMonster(): Monster {
    const monster = this.combatants[0]?.monster;
    if (!monster) throw new Error("[BattleScene] Encounter has no monsters");
    return monster;
  }

  private get monster(): Monster {
    return this.targetCombatant.monster;
  }

  private get monsterEffects(): ActiveStatusEffect[] {
    return this.targetCombatant.effects;
  }

  private get monsterDefending(): boolean {
    return this.targetCombatant.isDefending;
  }

  private get monsterSprite(): Phaser.GameObjects.Sprite {
    const sprite = this.monsterSprites[this.selectedTargetIndex];
    if (!sprite) throw new Error("[BattleScene] Target sprite is unavailable");
    return sprite;
  }

  private get allCombatants(): BattleCombatantState[] {
    return [...this.partyCombatants, ...this.combatants];
  }

  private get playerDefending(): boolean {
    return this.heroCombatant?.isDefending ?? false;
  }

  private set playerDefending(value: boolean) {
    if (this.heroCombatant) this.heroCombatant.isDefending = value;
  }

  private get bonusActionUsed(): boolean {
    return this.playerEconomy.bonusActionUsed;
  }

  private set bonusActionUsed(value: boolean) {
    this.playerEconomy = Object.freeze({
      ...this.playerEconomy,
      bonusActionUsed: value,
    });
  }

  private heroInitiative = 0;

  private get turnActionUsed(): boolean {
    return this.playerEconomy.actionUsed;
  }

  private set turnActionUsed(value: boolean) {
    this.playerEconomy = Object.freeze({
      ...this.playerEconomy,
      actionUsed: value,
    });
  }

  private get itemsUsedThisTurn(): number {
    return this.playerEconomy.itemsUsed;
  }

  private set itemsUsedThisTurn(value: number) {
    this.playerEconomy = Object.freeze({
      ...this.playerEconomy,
      itemsUsed: value,
    });
  }

  init(data: BattleSceneData): void {
    this.player = data.player;
    this.battleLog?.destroy();
    this.battleLog = null;
    this.battleCommands = null;
    this.hoveredEnemyId = null;
    this.focusedEnemyId = null;
    this.pointerSelection = null;
    this.synergyStatus = "";
    this.partyPresentationKeys.clear();
    this.difficultyRules = getCampaignDifficultyRules(this.player);
    this.battleTiming?.destroy();
    this.battleTiming = null;
    this.heroDecisions = null;
    this.timingSettings = resolveBattleTimingSettings(
      this.player.battleTiming,
      data.battleTimingAdjustment ?? getDifficultyTimingAdjustment(this.player.difficulty.selection),
    );
    if (!data.encounter && !data.monster) {
      throw new Error("[BattleScene] Missing encounter data");
    }
    this.encounter = data.encounter ?? createSoloEncounter(data.monster!);
    this.achievementBattleSourceId = nextBattleAchievementSourceId(
      this.player,
      this.encounter.id,
    );
    this.achievementBattleDebug = consumeNextBattleDebugFlag(this.player)
      || this.encounter.id.includes("debug:");
    this.oneHitDefeatIds = new Set();
    this.combatants = createGroupCombatants(this.encounter, this.difficultyRules);
    debugLog("Battle difficulty rules", this.difficultyRules);
    this.heroCombatant = createHeroCombatant(this.player);
    this.partyCombatants = [
      this.heroCombatant,
      ...(data.partyCombatants ?? []).filter(
        (combatant) => combatant.id !== this.heroCombatant.id,
      ),
    ];
    this.partyActionSources = [
      createPlayerBattleActionSource(this.player, this.heroCombatant),
      ...createPartyActionSources(
        this.player.party,
        this.partyCombatants.filter(
          (combatant) => combatant.actorKind === "companion",
        ),
      ),
    ];
    this.bodyTargetManager = new BattleBodyTargetManager(this, {
      accepts: () => this.acceptsBattleDecisionInput(),
      resume: () => this.battleTiming?.resumeIfPaused() ?? false,
    });
    this.battlePartyManager = new BattlePartyManager(
      this,
      this.player.party,
      this.partyActionSources,
      {
        refresh: () => {
          this.updateMonsterDisplay();
          this.updatePlayerStats();
          this.battlePartyRenderer?.update(
            this.partyCombatants,
            this.partyActionSources,
          );
        },
        present: (result) => this.presentResolvedBattleAction(result),
        afterAction: (previouslyAliveEnemyIds) =>
          this.afterPartyAction(previouslyAliveEnemyIds),
        acceptsInput: () => this.acceptsBattleDecisionInput(),
        ...(this.timingSettings.mode === "timed" ? {
          timing: {
            acceptsInput: () => this.acceptsBattleDecisionInput(),
            beginTurn: (combatant: PartyCombatant) =>
              this.battleTiming?.beginTurn(combatant.id, combatant.label),
          },
        } : {}),
        aim: (targetId, part) => {
          const index = this.combatants.findIndex((target) => target.id === targetId);
          if (index >= 0) this.showPartCursor(index, part);
        },
      },
      this.bodyTargetManager,
    );
    this.battlePartyRenderer = new BattlePartyRenderer(this);
    this.battleHud = new BattleHudRenderer(this, (id) => {
      const index = this.combatants.findIndex((combatant) => combatant.id === id);
      if (index >= 0) this.handleMonsterPointer(index);
    }, (id) => {
      this.focusedEnemyId = id;
      this.updateTargetHealth();
    });
    this.battleOrder = null;
    this.playerEconomy = createBattleActionEconomy(this.heroCombatant.id);
    this.battleHooks = data.battleHooks;
    this.battleResultReported = false;
    this.defeatResult = null;
    this.defeatedBosses = data.defeatedBosses;
    this.codex = data.codex;
    this.timeStep = data.timeStep ?? 0;
    this.weatherState = data.weatherState ?? createWeatherState();
    this.biome = data.biome ?? "grass";
    this.savedSpecialNpcs = data.savedSpecialNpcs ?? [];
    this.codexDiscoveryIds = data.codexDiscoveryIds ?? [];
    this.battleHookCodexEntries = [];
    this.questUpdates = [];
    this.phase = "init";
    this.actionDefinitions = [];
    this.actionButtonActions = [];
    this.selectedActionIndex = 0;
    this.spellMenu = null;
    this.itemMenu = null;
    this.abilityMenu = null;
    this.pendingTargetAction = null;
    this.selectedTargetIndex = 0;
    this.turnOrder = [];
    this.currentTurnIndex = 0;
    this.activeMonsterIndex = null;
    this.warCryCombatants = new Set<number>();
    this.inSurpriseRound = false;
    this.surpriseQueue = [];
    this.surpriseCursor = 0;
    this.playerDefending = false;
    for (const combatant of this.combatants) {
      const entry = this.codex.entries[combatant.monster.id];
      combatant.hpRevealed = (entry?.timesDefeated ?? 0) >= 1;
      combatant.acDiscovered = entry?.acDiscovered ?? false;
      combatant.elementalDiscoveries = new Set(
        entry?.discoveredElements ?? [],
      );
      combatant.physicalDiscoveries = [...(entry?.discoveredPhysical ?? [])];
    }
    this.isReturningToOverworld = false;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0a0a1a);
    this.sceneTransitions.prepare(300);
    installSceneAccessibility(this, installSceneLayoutAudit);
    this.battlePresentation = new BattlePresentationDirector(this);
    this.codexDiscovery = new CodexDiscoveryManager(this);
    this.battleBackdrop = new BattleBackdropRenderer(this);
    this.battleBackdrop.render({
      biome: this.getInitialBackdropBiome(),
      timeStep: this.timeStep,
      weather: this.weatherState.current,
      primaryMonster: this.primaryMonster,
    });

    this.drawBattleUI();
    this.battleDice = new BattleDicePresenter(this, (message, event) =>
      this.addLog(message, event.presentation.category));
    this.battlePartyRenderer.render(
      this.partyCombatants,
      this.partyActionSources,
    );
    for (const combatant of this.partyCombatants) {
      if (combatant.actorKind !== "companion") continue;
      const sprite = this.battlePartyRenderer.getSprite(combatant.id);
      if (sprite) {
        this.battleBackdrop.addActorShadow(
          combatant.id,
          sprite.x,
          sprite.y + 20,
          14,
          5,
        );
      }
    }
    this.registerBattlePresentationActors();
    this.battlePresentation.syncCombatants(this.allCombatants);
    if (this.timingSettings.mode === "timed") {
      this.battleTiming = new BattleTimingManager(this, this.timingSettings, {
        controlledActorId: () => this.controlledTimingActorId,
        acceptsInput: () => this.controlledTimingActorId !== null
          && !this.battleLog?.isOpen && this.input.enabled && this.input.keyboard?.enabled !== false,
        animationActive: () => this.battlePresentation.isBusy,
        transitionActive: () => this.sceneTransitions.isPending
          || this.cameras.main.fadeEffect.isRunning,
        timeout: (decision) => this.handleTimedBattleTimeout(decision),
        toggleHistory: () => this.battleLog?.toggle(),
      });
      this.heroDecisions = new BattleHeroDecisionManager(
        this,
        this.partyActionSources[0]!,
        {
          acceptsInput: () => this.acceptsBattleDecisionInput(),
          economy: () => this.playerEconomy,
          context: () => this.heroExecutionContext,
          chooseEnemy: (label, range, confirm, physicalType) => this.beginTargetSelection(
            label, range, (index, bodyPartId) => confirm(this.combatants[index]!.id, bodyPartId),
            physicalType,
          ),
          execute: (plan) => this.executeTimedHeroPlan(plan),
          swapWeapon: (item) => this.doBattleWeaponSwap(item),
          addLog: (message) => this.addLog(message),
        },
      );
    }
    this.setupDebug();
    this.applyDayNightTint();

    // ESC cancels targeting first, then closes any open sub-menu.
    const bind = (code: number, activate: () => void): void => {
      this.input.keyboard!.addKey(code).on("down", (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent) => {
        if (!this.bodyTargetManager.ownsKey(event)) activate();
      });
    };
    bind(Phaser.Input.Keyboard.KeyCodes.ESC, () => {
      if (this.battleLog?.close()) return;
      if (this.bodyTargetManager.isOpen) return;
      if (this.battleTiming?.resumeIfPaused()) return;
      if (!this.acceptsBattleDecisionInput()) return;
      if (this.battlePartyManager.cancel() || this.heroDecisions?.cancel() || this.itemMenu?.cancel()
        || this.spellMenu?.cancel() || this.abilityMenu?.cancel()) return;
      if (this.pendingTargetAction) this.cancelTargetSelection();
      else if (!this.hasOpenBattleSubMenu()) this.battleLog?.toggle();
      else this.closeAllSubMenus();
    });
    bind(Phaser.Input.Keyboard.KeyCodes.J, () => {
      if (!inputAvailability.get().textEntryActive) this.battleLog?.toggle();
    });
    bind(Phaser.Input.Keyboard.KeyCodes.U, () => {
      if (!inputAvailability.get().textEntryActive && !this.battleLog?.isOpen) this.battleHud?.toggleVitals();
    });
    const navigateHorizontal = (direction: -1 | 1): void => {
      if (this.bodyTargetManager.isOpen) return;
      if (!this.acceptsBattleDecisionInput()) return;
      const navigation = direction < 0 ? "left" : "right";
      if (this.battlePartyManager.navigate(navigation) || this.heroDecisions?.navigate(navigation)) return;
      if (this.pendingTargetAction) this.cycleTarget(direction);
      else if (!this.battleMenuPageChange(direction)) {
        this.cycleActionSelection(direction < 0 ? "left" : "right");
      }
    };
    const navigateVertical = (direction: -1 | 1): void => {
      if (this.bodyTargetManager.isOpen) return;
      if (!this.acceptsBattleDecisionInput()) return;
      const navigation = direction < 0 ? "up" : "down";
      if (this.battlePartyManager.navigate(navigation) || this.heroDecisions?.navigate(navigation)
        || this.itemMenu?.navigate(navigation) || this.spellMenu?.navigate(navigation)
        || this.abilityMenu?.navigate(navigation)) return;
      if (this.pendingTargetAction) {
        if (!this.openBodyTargetSelection()) this.cycleTarget(direction);
      }
      else if (!this.hasOpenBattleSubMenu()) {
        this.cycleActionSelection(direction < 0 ? "up" : "down");
      }
    };
    bind(Phaser.Input.Keyboard.KeyCodes.LEFT, () => navigateHorizontal(-1));
    bind(Phaser.Input.Keyboard.KeyCodes.RIGHT, () => navigateHorizontal(1));
    bind(Phaser.Input.Keyboard.KeyCodes.UP, () => navigateVertical(-1));
    bind(Phaser.Input.Keyboard.KeyCodes.DOWN, () => navigateVertical(1));
    bind(Phaser.Input.Keyboard.KeyCodes.A, () => navigateHorizontal(-1));
    bind(Phaser.Input.Keyboard.KeyCodes.D, () => navigateHorizontal(1));
    bind(Phaser.Input.Keyboard.KeyCodes.W, () => navigateVertical(-1));
    bind(Phaser.Input.Keyboard.KeyCodes.S, () => navigateVertical(1));
    bind(Phaser.Input.Keyboard.KeyCodes.ENTER, () => this.confirmBattleSelection());
    bind(Phaser.Input.Keyboard.KeyCodes.SPACE, () => this.confirmBattleSelection());
    const unsubscribePointerGuard = inputAvailability.subscribe((state) => {
      if (!state.windowFocused || !state.pageVisible || state.textEntryActive) this.pointerSelection = null;
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubscribePointerGuard();
      this.pointerSelection = null;
      this.battleTiming?.destroy();
      this.heroDecisions?.clear();
      this.battleLog?.destroy();
      this.bodyTargetManager?.close();
      this.battlePartyManager?.clear();
      this.battlePresentation?.cleanup();
      this.battlePartyRenderer?.clear();
      this.battleBackdrop?.destroy();
      this.codexDiscovery.clear();
      this.playerSprite?.destroy();
      this.heroShadow = undefined;
      this.heroTextureLease?.release();
      this.heroTextureLease = null;
      delete this.game.canvas.dataset.battleCommandsVisible;
      delete this.game.canvas.dataset.battleCommandsEnabled;
      delete this.game.canvas.dataset.battlePresentationActive;
    });

    this.rollForInitiative();
    this.battleLog?.clearNotice();

    // Start battle or boss music
    if (audioEngine.initialized) {
      const boss = this.combatants.find((combatant) => combatant.monster.isBoss);
      if (boss) {
        audioEngine.playBossMusic(boss.monster.id);
      } else {
        audioEngine.playBattleMusic();
      }
      audioEngine.setBattleMusicPressure(this.partyCombatants);
    }
  }

  update(_time = 0, delta = 0): void {
    this.battleTiming?.update(delta);
    this.battleLog?.update(delta);
    this.updateBattleOrder();
    this.updateDebugPanel();
    this.updateButtonStates();
    this.updateTargetHealth();
  }

  private drawBattleUI(): void {
    const w = this.cameras.main.width;
    const h = this.cameras.main.height;
    this.battleHud.create();
    this.battleOrder = new BattleTurnOrderRenderer(this, (id) => this.getBattlePortrait(id),
      () => this.battleHud.portraitRevision);
    this.battleLog = new BattleLogManager(this, {
      canOpen: () => !this.isReturningToOverworld && !this.sceneTransitions.isPending
        && this.controlledTimingActorId !== null && !this.battlePresentation?.isBusy,
      openChanged: (open) => {
        this.battleTiming?.setLogReading(open);
        this.bodyTargetManager.setSuspended(open);
        if (open) resetDicePresentation(this);
        this.updateButtonStates();
        this.updateTargetSelectionDisplay();
        this.updateTargetHealth();
      },
    });

    // --- Monsters in front/back formation ---
    this.monsterSprites = [];
    this.monsterShadows = [];
    const battlefield = getBattleBackdropLayout(w, h);
    const hasCompanions = this.partyCombatants.some((combatant) => combatant.actorKind === "companion");
    const formation = getBattleFormation(battlefield, this.combatants.map((combatant) => ({
      position: combatant.position, size: combatant.monster.size, isBoss: combatant.monster.isBoss,
    })), {
      left: DEFAULT_BATTLE_STAGE.left,
      right: hasCompanions ? (w - BATTLE_SIDEBAR_WIDTH + 24) / w : DEFAULT_BATTLE_STAGE.right,
    });

    for (const [index, combatant] of this.combatants.entries()) {
      const { x, y, scale } = formation[index]!;
      const textureKey = getMonsterTextureKey(combatant.monster);
      const sprite = this.add.sprite(x, y, textureKey).setOrigin(0.5, 1);
      sprite.setScale(scale);
      sprite.setDepth(
        combatant.position === "front"
          ? BATTLE_DEPTH.frontActors
          : BATTLE_DEPTH.backActors,
      );
      sprite.setInteractive({ useHandCursor: true });
      sprite.on("pointerdown", () => this.beginMonsterPointer(index));
      sprite.on("pointerup", () => {
        const pressed = this.pointerSelection;
        this.pointerSelection = null;
        if (pressed?.id === combatant.id && this.acceptsBattleDecisionInput()) pressed.confirm();
      });
      sprite.on("pointerover", () => { this.hoveredEnemyId = combatant.id; this.updateTargetHealth(); });
      sprite.on("pointerout", () => {
        if (this.pointerSelection?.id === combatant.id) this.pointerSelection = null;
        if (this.hoveredEnemyId === combatant.id) this.hoveredEnemyId = null;
        this.updateTargetHealth();
      });
      this.monsterSprites.push(sprite);
      this.monsterShadows.push(this.battleBackdrop.addActorShadow(
        combatant.id,
        x,
        y,
        Math.round(18 * scale),
        Math.round(5 * scale),
      ));

    }

    this.targetCursor = this.add
      .text(0, 0, "▼", {
        fontSize: "18px",
        color: "#ffd700",
      })
      .setOrigin(0.5, 1)
      .setDepth(BATTLE_DEPTH.uiOverlay)
      .setVisible(false);
    this.targetHint = this.add
      .text(14, 82, "", {
        fontSize: "9px",
        fontFamily: "monospace",
        color: "#ffd700",
        wordWrap: { width: 270 },
      })
      .setData("layoutId", "battle-target-hint")
      .setDepth(BATTLE_DEPTH.uiOverlay)
      .setVisible(false);
    this.bodyAimButton = this.add.text(14, 116, "Aim parts", {
      fontSize: "9px", fontFamily: "monospace", color: "#ffd700",
      backgroundColor: "#25304a", padding: { x: 3, y: 3 },
      wordWrap: { width: 160 },
    }).setData("layoutId", "battle-aim-parts")
      .setDepth(BATTLE_DEPTH.uiOverlay).setVisible(false)
      .setInteractive({ useHandCursor: true });
    this.bodyAimButton.on("pointerdown", () => this.openBodyTargetSelection());
    const targetingUi = this.add.container(0, 0).setDepth(BATTLE_DEPTH.uiOverlay);
    targetingUi.add([this.targetHint, this.bodyAimButton]);
    registerLayoutGroup(this, "battle-targeting", targetingUi, {
      x: 8, y: 76, width: 286, height: 120,
    });
    this.updateMonsterDisplay();

    // --- Player (foreground, lower-left) ---
    this.heroTextureLease = acquireHeroTexture(
      this,
      resolveHeroVisualDescriptor(this.player),
      "side",
    );
    const heroPlacement = getBattlePartyPlacement(battlefield, "hero");
    this.playerSprite = this.add.sprite(heroPlacement.x, heroPlacement.footY, this.heroTextureLease.key)
      .setOrigin(0.5, 1)
      .setScale(heroPlacement.scale)
      .setFlipX(false)
      .setDepth(BATTLE_DEPTH.frontActors + 1);
    this.heroShadow = this.battleBackdrop.addActorShadow(
      this.heroCombatant.id,
      this.playerSprite.x,
      heroPlacement.footY,
      Math.round(heroPlacement.scale * 10),
      Math.round(heroPlacement.scale * 3),
    );

    this.updatePlayerStats();

    this.createActionButtons();
  }

  private createActionButtons(): void {
    this.battleCommands?.destroy();
    this.actionButtonActions = [];
    this.actionButtonStateKey = "";
    this.closeAllSubMenus();
    const hasAbilities = (this.player.knownAbilities ?? []).length > 0;

    const actions: { id: BattleHudActionId; label: string; action: () => void }[] = [
      { id: "attack", label: "Attack", action: () => this.doPlayerAttack() },
    ];
    actions.push({ id: "defend", label: "Defend", action: () => this.doDefend() });
    if (hasAbilities) {
      actions.push({ id: "abilities", label: "Abilities", action: () => this.showAbilityMenu() });
    }
    actions.push(
      { id: "spells", label: "Spells", action: () => this.showSpellMenu() },
      { id: "items", label: "Items", action: () => this.showItemMenu() },
      { id: "flee", label: "Flee", action: () => this.doFlee() },
    );

    this.actionDefinitions = actions.map((act) => {
      const activate = (): void => {
        if (
          this.phase === "playerTurn" && !this.pendingTargetAction
          && !this.hasOpenBattleSubMenu() && this.acceptsBattleDecisionInput()
        ) {
          act.action();
        }
      };
      this.battleHud.bindCommand(act.id, act.label, activate);
      this.actionButtonActions.push(act.action);
      return { id: act.id, label: act.label, activate };
    });
    this.battleCommands = new BattleCommandRenderer(this, this.actionDefinitions, (index) => {
      this.selectedActionIndex = index;
      this.updateButtonStates();
    });
    this.updateButtonStates();
  }

  /** Presentation never offers an action while another action is still being shown. */
  private updateButtonStates(): void {
    if (!this.battleHud) return;
    const presentationActive = this.battlePresentation?.isBusy ?? false;
    const canvas = this.game?.canvas;
    if (canvas && canvas.dataset.battlePresentationActive !== String(presentationActive)) {
      canvas.dataset.battlePresentationActive = String(presentationActive);
    }
    const visibility = getBattleDecisionVisibility({
      controlledDecision: this.controlledTimingActorId !== null,
      animationActive: presentationActive,
      blocked: !this.acceptsBattleDecisionInput(),
      submenuOpen: this.hasOpenBattleSubMenu() || this.bodyTargetManager.isOpen,
      targeting: this.pendingTargetAction !== null,
    });
    this.battlePartyManager?.setPresentationVisible(visibility.decision);
    this.heroDecisions?.setPresentationVisible(visibility.decision);
    for (const menu of [this.spellMenu, this.itemMenu, this.abilityMenu]) menu?.setPresentationVisible(visibility.decision);
    const visible = this.phase === "playerTurn" && visibility.commands;
    const enabled = this.phase === "playerTurn" && visibility.commandsEnabled;
    const contrast = getAccessibilityPreferences().highContrast;
    const key = `${visible}:${enabled}:${this.selectedActionIndex}:${contrast}`;
    if (key === this.actionButtonStateKey) return;
    this.actionButtonStateKey = key;
    this.battleHud?.setCommandsEnabled(enabled, visible);
    this.battleCommands?.setState(visible, this.selectedActionIndex, enabled);
    if (canvas && canvas.dataset.battleCommandsVisible !== String(visible)) {
      canvas.dataset.battleCommandsVisible = String(visible);
    }
    if (canvas && canvas.dataset.battleCommandsEnabled !== String(enabled)) {
      canvas.dataset.battleCommandsEnabled = String(enabled);
    }
  }

  private cycleActionSelection(direction: GridNavigationDirection): void {
    if (
      this.phase !== "playerTurn"
      || !this.acceptsBattleDecisionInput()
      || this.pendingTargetAction
      || this.actionButtonActions.length === 0
    ) {
      return;
    }
    this.selectedActionIndex = moveGridSelection(
      this.selectedActionIndex,
      this.actionButtonActions.length,
      2,
      direction,
    );
    this.updateButtonStates();
  }

  private confirmBattleSelection(): void {
    if (this.battleLog?.close()) return;
    if (this.bodyTargetManager.isOpen) return;
    if (this.battleTiming?.resumeIfPaused()) return;
    if (!this.acceptsBattleDecisionInput()) return;
    if (this.battlePartyManager.confirm() || this.heroDecisions?.confirm() || this.itemMenu?.confirm()
      || this.spellMenu?.confirm() || this.abilityMenu?.confirm()) return;
    if (this.pendingTargetAction) {
      this.confirmTargetSelection();
      return;
    }
    if (this.phase !== "playerTurn") return;
    this.actionButtonActions[this.selectedActionIndex]?.();
  }

  /** Start a player turn, including status ticks, saves, and skipped turns. */
  private startPlayerTurn(): void {
    if (
      this.phase === "victory"
      || this.phase === "defeat"
      || this.phase === "fled"
    ) {
      return;
    }
    this.battleTiming?.endTurn();
    this.playerEconomy = createBattleActionEconomy(this.heroCombatant.id);
    this.playerDefending = false;
    this.activeMonsterIndex = null;
    this.pendingTargetAction = null;
    this.phase = "playerTurn";
    this.updateMonsterDisplay();
    this.updateButtonStates();

    const statusResult = processStatusStartOfTurn(
      this.player.activeEffects,
      this.player.stats,
      { adjustDamage: (damage) => scaleEnemyDamage(damage, this.difficultyRules) },
    );
    const hpBeforeStatus = this.player.hp;
    for (const message of statusResult.messages) {
      this.addLog(`${this.player.name}: ${message}`);
    }
    this.updatePlayerStats();
    if (statusResult.tickDamage > 0) {
      this.player.hp = Math.max(0, this.player.hp - statusResult.tickDamage);
      this.updatePlayerStats();
    }
    this.battleDice.presentStatusTurn(this.heroCombatant, statusResult, hpBeforeStatus - this.player.hp);
    if (this.player.hp <= 0) {
      this.battlePresentation.presentFaint(this.heroCombatant.id, 0);
      if (this.handlePartyDefeatIfNeeded()) return;
      this.addLog(`${this.player.name} is knocked out!`);
      this.advanceTurn(0);
      return;
    }
    if (statusResult.skipTurn) {
      this.addLog(`${this.player.name} cannot act this turn!`);
      this.closeAllSubMenus();
      this.finishPlayerTurn();
      return;
    }
    this.battleTiming?.beginTurn(this.heroCombatant.id, this.heroCombatant.label);
  }

  private finishPlayerTurn(delay = 800): void {
    this.battleTiming?.endTurn();
    const statusResult = processStatusEndOfTurn(this.player.activeEffects);
    for (const message of statusResult.messages) {
      this.addLog(`${this.player.name}: ${message}`);
    }
    this.phase = "monsterTurn";
    this.updatePlayerStats();
    this.updateButtonStates();
    this.advanceTurn(delay);
  }

  private startCompanionTurn(combatant: PartyCombatant): void {
    this.battleTiming?.endTurn();
    this.heroDecisions?.clear();
    this.phase = "monsterTurn";
    combatant.isDefending = false;
    this.updateButtonStates();
    const statusResult = processStatusStartOfTurn(
      combatant.effects,
      combatant.stats,
      { adjustDamage: (damage) => scaleEnemyDamage(damage, this.difficultyRules) },
    );
    const hpBeforeStatus = combatant.currentHp;
    for (const message of statusResult.messages) {
      this.addLog(`${combatant.label}: ${message}`);
    }
    if (statusResult.tickDamage > 0) {
      combatant.currentHp -= statusResult.tickDamage;
    }
    this.battleDice.presentStatusTurn(combatant, statusResult, hpBeforeStatus - combatant.currentHp);
    if (!isCombatantActive(combatant)) {
      this.addLog(`${combatant.label} is knocked out!`);
      this.battlePresentation.presentFaint(combatant.id, 0);
      if (this.handlePartyDefeatIfNeeded()) return;
      this.advanceTurn(0);
      return;
    }
    if (statusResult.skipTurn) {
      this.addLog(`${combatant.label} cannot act this turn!`);
      this.finishCompanionTurn(combatant);
      return;
    }

    let completed = false;
    const completeTurn = (): void => {
      if (completed) return;
      completed = true;
      this.finishCompanionTurn(combatant);
    };
    const context: CompanionTurnContext = {
      combatant,
      actors: this.allCombatants,
      enemies: this.combatants,
      weatherPenalty: getWeatherAccuracyPenalty(this.weatherState.current),
      getEnemyDefenseBonus: (targetId: string): number => {
        const targetIndex = this.combatants.findIndex(
          (enemy) => enemy.id === targetId,
        );
        return targetIndex >= 0
          ? getSynergyACBonus(
              this.encounter.synergy,
              this.combatants,
              targetIndex,
            )
          : 0;
      },
      recordElementalInteraction: (
        targetId,
        interaction,
        element,
      ): void => {
        const targetIndex = this.combatants.findIndex(
          (enemy) => enemy.id === targetId,
        );
        if (targetIndex >= 0) {
          this.recordElementalDiscovery(
            interaction,
            element,
            targetIndex,
          );
        }
      },
      recordPhysicalInteraction: (targetId, interaction, damageType, bodyPartId): void => {
        const index = this.combatants.findIndex((enemy) => enemy.id === targetId);
        if (index >= 0) this.recordPhysicalDiscovery({
          physicalLabel: interaction, physicalType: damageType, bodyPartId,
        }, index);
      },
      addLog: (message: string): void => this.addLog(message),
      completeTurn,
    };
    try {
      this.battlePartyManager.startTurn(combatant, context);
    } catch (error) {
      this.handleError("startCompanionTurn", error);
      completeTurn();
    }
  }

  private finishCompanionTurn(combatant: PartyCombatant): void {
    this.battleTiming?.endTurn();
    this.battlePartyManager.clear();
    const statusResult = processStatusEndOfTurn(combatant.effects);
    for (const message of statusResult.messages) {
      this.addLog(`${combatant.label}: ${message}`);
    }
    this.advanceTurn();
  }

  private finishMonsterTurn(combatantIndex: number): void {
    const combatant = this.combatants[combatantIndex];
    if (!combatant) {
      this.handleError(
        "finishMonsterTurn",
        new Error(`Missing combatant ${combatantIndex}`),
      );
      return;
    }
    const statusResult = processStatusEndOfTurn(combatant.effects);
    for (const message of statusResult.messages) {
      this.addLog(`${combatant.label}: ${message}`);
    }
    this.activeMonsterIndex = null;
    this.updateMonsterDisplay();
    this.updatePlayerStats();
    if (this.inSurpriseRound) {
      this.advanceSurpriseRound();
    } else {
      this.advanceTurn();
    }
  }

  private getActorSprite(id: string): Phaser.GameObjects.Sprite | null {
    if (id === this.heroCombatant.id) return this.playerSprite;
    return this.battlePartyRenderer.getSprite(id)
      ?? this.monsterSprites[this.combatants.findIndex((combatant) => combatant.id === id)] ?? null;
  }

  private beginCurrentTurn(): void {
    if (
      this.phase === "victory"
      || this.phase === "defeat"
      || this.phase === "fled"
    ) {
      return;
    }
    const turn = this.turnOrder[this.currentTurnIndex];
    if (!turn) {
      this.handleError("beginCurrentTurn", new Error("Initiative order is empty"));
      return;
    }
    const actor = getCombatantById(this.allCombatants, turn.combatantId);
    if (!actor || !isCombatantActive(actor)) {
      this.advanceTurn(0);
      return;
    }
    this.battleBackdrop.setActiveActor(this.getActorSprite(actor.id));
    if (actor.actorKind === "hero") {
      this.startPlayerTurn();
      return;
    }
    if (actor.actorKind === "companion") {
      this.startCompanionTurn(actor as PartyCombatant);
      return;
    }
    const combatantIndex = this.combatants.findIndex(
      (combatant) => combatant.id === actor.id,
    );
    if (combatantIndex < 0) {
      this.handleError(
        "beginCurrentTurn",
        new Error(`Enemy combatant ${actor.id} is unavailable`),
      );
      return;
    }
    this.doMonsterTurn(combatantIndex);
  }

  private advanceTurn(delay = 550): void {
    this.battleTiming?.endTurn();
    this.time.delayedCall(delay, () => {
      if (
        this.phase === "victory"
        || this.phase === "defeat"
        || this.phase === "fled"
      ) {
        return;
      }
      for (let attempts = 0; attempts < this.turnOrder.length; attempts++) {
        this.currentTurnIndex =
          (this.currentTurnIndex + 1) % this.turnOrder.length;
        const turn = this.turnOrder[this.currentTurnIndex];
        const actor = turn
          ? getCombatantById(this.allCombatants, turn.combatantId)
          : undefined;
        if (actor && isCombatantActive(actor)) {
          this.beginCurrentTurn();
          return;
        }
      }
      if (countAliveCombatants(this.combatants) === 0) {
        this.checkBattleEnd(false);
      } else if (isPartyDefeated(this.partyCombatants)) {
        this.handlePartyDefeatIfNeeded();
      } else {
        this.handleError(
          "advanceTurn",
          new Error("No active combatant found in initiative order"),
        );
      }
    });
  }

  private startSurpriseRound(): void {
    this.surpriseQueue = this.combatants.flatMap((combatant, index) =>
      combatant.isAlive ? [index] : []
    );
    this.surpriseCursor = 0;
    this.inSurpriseRound = this.surpriseQueue.length > 0;
    if (!this.inSurpriseRound) {
      this.beginCurrentTurn();
      return;
    }
    this.addLog("Ambush! The monsters gain a surprise round!");
    this.phase = "monsterTurn";
    this.updateButtonStates();
    this.time.delayedCall(700, () => {
      const first = this.surpriseQueue[0];
      if (first !== undefined) this.doMonsterTurn(first);
    });
  }

  private advanceSurpriseRound(delay = 350): void {
    this.time.delayedCall(delay, () => {
      this.surpriseCursor++;
      while (
        this.surpriseCursor < this.surpriseQueue.length
        && !this.combatants[this.surpriseQueue[this.surpriseCursor]!]?.isAlive
      ) {
        this.surpriseCursor++;
      }
      const next = this.surpriseQueue[this.surpriseCursor];
      if (next !== undefined) {
        this.doMonsterTurn(next);
        return;
      }
      this.inSurpriseRound = false;
      this.currentTurnIndex = 0;
      this.beginCurrentTurn();
    });
  }

  private closeAllSubMenus(): void {
    this.heroDecisions?.clear();
    this.spellMenu?.clear();
    this.itemMenu?.clear();
    this.abilityMenu?.clear();
  }

  private handleMonsterPointer(targetIndex: number): void {
    if (!this.acceptsBattleDecisionInput()) return;
    const combatant = this.combatants[targetIndex];
    if (!combatant?.isAlive) return;
    if (this.battlePartyManager.confirmEnemyTarget(combatant.id)) return;
    if (this.pendingTargetAction) {
      if (!this.pendingTargetAction.validIndices.includes(targetIndex)) {
        this.addLog(`${combatant.label} is protected by the front row!`);
        return;
      }
      this.selectedTargetIndex = targetIndex;
      this.confirmTargetSelection();
      return;
    }
    this.selectedTargetIndex = targetIndex;
    this.updateMonsterDisplay();
  }

  private beginMonsterPointer(targetIndex: number): void {
    this.pointerSelection = null;
    if (!this.acceptsBattleDecisionInput()) return;
    const enemy = this.combatants[targetIndex];
    if (!enemy || !isCombatantActive(enemy)) return;
    const pending = this.pendingTargetAction;
    const manual = this.battlePartyManager.captureEnemyTarget(enemy.id);
    if (pending && !pending.validIndices.includes(targetIndex)) {
      this.handleMonsterPointer(targetIndex);
      return;
    }
    if (!pending && !manual) {
      this.handleMonsterPointer(targetIndex);
      return;
    }
    this.selectedTargetIndex = targetIndex;
    this.hoveredEnemyId = enemy.id;
    this.pointerSelection = {
      id: enemy.id,
      confirm: manual ?? (() => {
        if (this.pendingTargetAction === pending) this.handleMonsterPointer(targetIndex);
      }),
    };
    this.updateMonsterDisplay();
  }

  private beginTargetSelection(
    label: string,
    range: AttackRange,
    execute: (targetIndex: number, bodyPartId?: BodyPartId) => void,
    physicalType?: PhysicalDamageType,
  ): void {
    if (!this.acceptsBattleDecisionInput()) return;
    this.pointerSelection = null;
    const validIndices = getSelectableTargetIndices(this.combatants, range);
    if (validIndices.length === 0) {
      this.addLog("No valid targets!");
      return;
    }
    this.closeAllSubMenus();
    if (!validIndices.includes(this.selectedTargetIndex)) {
      this.selectedTargetIndex = validIndices[0]!;
    }
    this.pendingTargetAction = {
      label,
      range,
      validIndices,
      execute,
      physicalType,
    };
    this.battleLog?.clearNotice();
    this.updateButtonStates();
    this.updateMonsterDisplay();
  }

  private cycleTarget(direction: number): void {
    this.pointerSelection = null;
    const pending = this.pendingTargetAction;
    if (!pending || pending.validIndices.length === 0) return;
    const current = pending.validIndices.indexOf(this.selectedTargetIndex);
    const next = (Math.max(0, current) + direction + pending.validIndices.length)
      % pending.validIndices.length;
    this.selectedTargetIndex = pending.validIndices[next]!;
    this.updateMonsterDisplay();
  }

  private confirmTargetSelection(): void {
    if (!this.acceptsBattleDecisionInput()) return;
    const pending = this.pendingTargetAction;
    if (!pending || !pending.validIndices.includes(this.selectedTargetIndex)) {
      return;
    }
    const targetIndex = this.selectedTargetIndex;
    this.pointerSelection = null;
    this.pendingTargetAction = null;
    this.updateButtonStates();
    this.updateMonsterDisplay();
    pending.execute(targetIndex);
  }

  private openBodyTargetSelection(): boolean {
    if (!this.acceptsBattleDecisionInput()) return false;
    if (this.bodyTargetManager.isOpen) return true;
    const pending = this.pendingTargetAction;
    if (!pending) return false;
    const targetIndex = this.selectedTargetIndex;
    const target = this.combatants[targetIndex];
    if (!target || !pending.validIndices.includes(targetIndex)) return false;
    if (pending.physicalType && getTargetableBodyParts(target.monster).length > 0) {
      this.bodyTargetManager.open({
        monster: target.monster, label: pending.label, damageType: pending.physicalType,
        targetId: target.id, targetLabel: target.label,
        discoveries: target.physicalDiscoveries,
        select: () => this.updateTargetSelectionDisplay(),
        confirm: (bodyPartId) => {
          this.pendingTargetAction = null;
          this.updateButtonStates();
          this.updateMonsterDisplay();
          pending.execute(targetIndex, bodyPartId);
        },
        cancel: () => {
          this.updateButtonStates();
          this.updateMonsterDisplay();
        },
      });
      return true;
    }
    return false;
  }

  private cancelTargetSelection(): void {
    if (!this.pendingTargetAction) return;
    this.pointerSelection = null;
    this.pendingTargetAction = null;
    this.addLog("Targeting cancelled.");
    this.updateButtonStates();
    this.updateMonsterDisplay();
  }

  private updateTargetSelectionDisplay(): void {
    const pending = this.pendingTargetAction;
    for (const [index, sprite] of this.monsterSprites.entries()) {
      const combatant = this.combatants[index];
      if (!combatant?.isAlive) {
        sprite.setAlpha(0.3);
      } else if (pending) {
        sprite.setAlpha(
          pending.validIndices.includes(index)
            ? index === this.selectedTargetIndex ? 1 : 0.75
            : 0.35,
        );
      } else if (this.activeMonsterIndex !== null) {
        sprite.setAlpha(index === this.activeMonsterIndex ? 1 : 0.72);
      } else {
        sprite.setAlpha(1);
      }
    }

    if (!pending || this.battleLog?.isOpen || !this.acceptsBattleDecisionInput()) {
      this.targetCursor.setVisible(false);
      this.targetHint.setVisible(false);
      this.bodyAimButton.setVisible(false);
      return;
    }
    const sprite = this.monsterSprites[this.selectedTargetIndex];
    const combatant = this.combatants[this.selectedTargetIndex];
    if (!sprite || !combatant) return;
    const penalty = getFormationAttackPenalty(
      this.combatants,
      this.selectedTargetIndex,
      pending.range,
    );
    this.showPartCursor(this.selectedTargetIndex, this.bodyTargetManager.selectedPart);
    if (this.bodyTargetManager.isOpen) {
      this.targetHint.setVisible(false);
      this.bodyAimButton.setVisible(false);
      return;
    }
    this.bodyAimButton.setVisible(Boolean(pending.physicalType)
      && getTargetableBodyParts(combatant.monster).length > 0 && !this.bodyTargetManager.isOpen);
    this.targetHint
      .setText(
        `${combatant.label} | ${pending.label}: whole`
        + (penalty > 0 ? ` (-${penalty} melee penalty)` : "")
        + " | Confirm",
      )
      .setVisible(true);
    this.bodyAimButton.setY(this.targetHint.y + this.targetHint.displayHeight + 8);
  }

  private showPartCursor(targetIndex: number, part?: BodyPart): void {
    const sprite = this.monsterSprites[targetIndex];
    if (!sprite) return;
    const x = part?.anchor.x ?? 0.5;
    const y = part?.anchor.y ?? 0;
    const bounds = sprite.getBounds();
    this.targetCursor.setPosition(
      bounds.x + (sprite.flipX ? 1 - x : x) * bounds.width,
      bounds.y + y * bounds.height - 2,
    ).setVisible(true);
    const marker = this.targetCursor.getBounds();
    this.game.canvas.dataset.bodyTargetMarker = JSON.stringify({
      x: marker.x, y: marker.y, width: marker.width, height: marker.height,
    });
  }

  private hasOpenBattleSubMenu(): boolean {
    return this.heroDecisions?.isOpen === true
      || this.spellMenu?.isOpen === true
      || this.abilityMenu?.isOpen === true
      || this.itemMenu?.isOpen === true;
  }

  /** Handle A/D or Left/Right paging in open battle sub-menus. */
  private battleMenuPageChange(dir: number): boolean {
    if (this.spellMenu?.isOpen) {
      this.spellMenu.changePage(dir);
    } else if (this.abilityMenu?.isOpen) {
      this.abilityMenu.changePage(dir);
    } else if (this.itemMenu?.isOpen) {
      this.battleItemPage += dir;
      this.showItemMenu(true);
    } else {
      return false;
    }
    return true;
  }

  private showSpellMenu(keepPage = false): void {
    if (this.heroDecisions) {
      this.heroDecisions.show("spells");
      return;
    }
    if (this.spellMenu?.isOpen && !keepPage) {
      this.spellMenu.clear();
      return;
    }
    this.closeAllSubMenus();

    const spells = this.player.knownSpells
      .map((id) => getSpell(id))
      .filter((s): s is Spell => s !== undefined && s.type !== "utility");

    if (spells.length === 0) { this.addLog("No spells known!"); return; }

    this.spellMenu ??= new BattleDecisionMenu(this, "battle-spell-menu",
      () => this.acceptsBattleDecisionInput(), "battle-spell");
    this.spellMenu.show("Spells", spells.map((spell) => ({
        id: spell.id, label: `${spell.name} (${spell.mpCost} MP)\n${spell.description}`,
        enabled: this.player.mp >= spell.mpCost,
        action: () => { this.closeAllSubMenus(); this.doPlayerSpell(spell.id); },
      })), () => this.closeAllSubMenus());
  }

  private showAbilityMenu(keepPage = false): void {
    if (this.heroDecisions) {
      this.heroDecisions.show("abilities");
      return;
    }
    if (this.abilityMenu?.isOpen && !keepPage) {
      this.abilityMenu.clear();
      return;
    }
    this.closeAllSubMenus();

    const abilities = (this.player.knownAbilities ?? [])
      .map((id) => getAbility(id))
      .filter((a): a is Ability => a !== undefined && a.type !== "utility");

    if (abilities.length === 0) { this.addLog("No abilities known!"); return; }

    this.abilityMenu ??= new BattleDecisionMenu(this, "battle-ability-menu",
      () => this.acceptsBattleDecisionInput(), "battle-ability");
    this.abilityMenu.show("Abilities", abilities.map((ability) => ({
        id: ability.id,
        label: `${ability.name}${ability.bonusAction ? " [BA]" : ""} (${ability.mpCost} MP)\n`
          + (getActorAbilityRejection(this.player, ability.id) ?? ability.description),
        enabled: this.player.mp >= ability.mpCost && !getActorAbilityRejection(this.player, ability.id),
        action: () => { this.closeAllSubMenus(); this.doPlayerAbility(ability.id); },
      })), () => this.closeAllSubMenus());
  }

  private doPlayerAbility(abilityId: string): void {
    if (this.phase !== "playerTurn") return;
    const ability = getAbility(abilityId);
    if (!ability) {
      this.addLog("Unknown ability!");
      return;
    }
    const rejection = getActorAbilityRejection(this.player, abilityId);
    if (rejection) {
      this.addLog(rejection);
      return;
    }

    if (ability.bonusAction) {
      if (this.bonusActionUsed) {
        this.addLog("Bonus action already used this turn!");
        return;
      }
    } else {
      if (this.turnActionUsed) {
        this.addLog("Turn action already used!");
        return;
      }
    }
    if (this.player.mp < ability.mpCost) {
      this.addLog("Not enough MP!");
      return;
    }

    const targetType = getAbilityTargetType(ability);
    if (
      targetType === "self"
      || targetType === "single_ally"
      || targetType === "all_allies"
      || targetType === "all_party"
    ) {
      const targetIds = getBattleTargetIds(
        this.allCombatants,
        this.heroCombatant.id,
        targetType,
      );
      const healingTargets = targetIds.flatMap((targetId) => {
        const target = getCombatantById(this.partyCombatants, targetId);
        return target ? [target] : [];
      });
      const fallback = this.combatants.findIndex((combatant) => combatant.isAlive);
      if (fallback >= 0) {
        this.performPlayerAbility(abilityId, fallback, healingTargets);
      }
      return;
    }
    const range = getAbilityRange(ability);
    this.beginTargetSelection(
      ability.name,
      range,
      (targetIndex, bodyPartId) => this.performPlayerAbility(abilityId, targetIndex, undefined, bodyPartId),
      getAbilityPhysicalDamageType(abilityId, this.player.equippedWeapon),
    );
  }

  private performPlayerAbility(
    abilityId: string,
    targetIndex: number,
    healingTargets?: PartyCombatant[],
    bodyPartId?: BodyPartId,
  ): void {
    if (!this.acceptsBattleDecisionInput()) return;
    if (this.phase !== "playerTurn") return;
    this.selectedTargetIndex = targetIndex;
    const ability = getAbility(abilityId);
    if (!ability) {
      this.addLog("Unknown ability!");
      return;
    }
    const validation = validateBattleAction(this.allCombatants, {
      actorId: this.heroCombatant.id, kind: "ability", actionId: abilityId,
      preferredTargetId: healingTargets?.[0]?.id ?? this.targetCombatant.id,
      bodyPartId,
    }, {
      mp: this.player.mp, inventory: this.player.inventory, economy: this.playerEconomy,
      knownAbilityIds: this.player.knownAbilities, actorState: this.player,
    });
    if (!validation.valid) {
      this.addLog(validation.message);
      return;
    }

    try {
      const range = getAbilityRange(ability);
      const formationPenalty = ability.type === "damage"
        ? getFormationAttackPenalty(this.combatants, targetIndex, range)
        : 0;
      const targetProtection = ability.type === "damage"
        ? (this.monsterDefending ? 2 : 0)
          + getSynergyACBonus(
            this.encounter.synergy,
            this.combatants,
            targetIndex,
          )
        : 0;
      const weatherPenalty = getWeatherAccuracyPenalty(this.weatherState.current)
        + formationPenalty
        + targetProtection;
      const result = playerUseAbility(
        this.player,
        abilityId,
        this.monster,
        weatherPenalty,
        this.monsterEffects,
        healingTargets,
        bodyPartId,
      );
      debugLog("Player ability", { abilityId, roll: result.roll, hit: result.hit, damage: result.damage, mpUsed: result.mpUsed });
      if (result.roll !== undefined) {
        debugPanelLog(
          `  ↳ [Player Ability ${abilityId} → ${this.targetCombatant.label}] d20=${result.roll} +${result.attackMod ?? 0} = ${result.totalRoll ?? 0} vs AC ${result.targetAC ?? this.monster.ac} → ${result.hit ? (result.critical ? "CRIT" : "HIT") : "MISS"} dmg=${result.damage} mp=${result.mpUsed}`,
          false, "roll-detail"
        );
      }
      this.recordPlayerAttackEvidence(result.roll, result.totalRoll ?? 0, result.hit, targetIndex, result.targetAC);
      this.addLog(result.message);
      for (const healingResult of result.healingResults ?? []) {
        const target = getCombatantById(
          this.partyCombatants,
          healingResult.targetId,
        );
        if (target) {
          this.addLog(`${target.label} recovers ${healingResult.healing} HP!`);
        }
      }
      if (result.mpUsed === 0 && !result.hit) {
        this.updatePlayerStats();
        return;
      }

      this.playerDefending = false;
      if (ability.bonusAction) {
        this.bonusActionUsed = true;
      } else {
        this.turnActionUsed = true;
        this.phase = "monsterTurn";
      }

      this.recordElementalDiscovery(
        result.elementalLabel,
        ability.element,
        targetIndex,
      );
      this.recordPhysicalDiscovery(result, targetIndex);
      const appliedDamage = this.applyPartyDamageToEnemy(targetIndex, result.damage);
      this.updateMonsterDisplay();
      this.battleDice.presentAttack(
        this.heroCombatant, this.targetCombatant, captureDamageApplication(result, appliedDamage),
        ability.name, abilityId,
      );
      const healingDiceTargets: ResolvedHealingDiceTarget[] = [];
      for (const healingResult of result.healingResults ?? []) {
        const target = getCombatantById(this.partyCombatants, healingResult.targetId);
        if (target) healingDiceTargets.push({ target, result: healingResult });
      }
      this.battleDice.presentHealings(
        this.heroCombatant, healingDiceTargets, ability.name, abilityId, result,
      );
      this.battlePresentation.presentAction({
        actorId: this.heroCombatant.id,
        kind: "ability",
        effect: { type: "ability", id: abilityId },
        title: ability.name,
        successful: result.mpUsed > 0 || result.hit,
        critical: result.critical,
        targets: [
          ...(result.damage > 0
            ? [{
                targetId: this.targetCombatant.id,
                hit: result.hit,
                damage: result.damage,
                healing: 0,
              }]
            : []),
          ...(result.healingResults ?? []).map((healingResult) => ({
            targetId: healingResult.targetId,
            hit: true,
            damage: 0,
            healing: healingResult.healing,
          })),
          ...(ability.type === "buff" && result.hit ? [{
            targetId: this.heroCombatant.id, hit: true, damage: 0, healing: 0,
          }] : []),
        ],
      });
      this.updatePlayerStats();

      this.checkBattleEnd(!ability.bonusAction);

      // For bonus action abilities, add a log hint if player still has actions
      if (ability.bonusAction && this.phase === "playerTurn") {
        this.addLog("(Bonus action — you can still act this turn)");
        this.closeAllSubMenus();
      }
    } catch (err) {
      this.handleError("doPlayerAbility", err);
    }
  }

  private showItemMenu(keepPage = false): void {
    if (this.heroDecisions) {
      this.heroDecisions.show("items");
      return;
    }
    if (this.itemMenu?.isOpen && !keepPage) {
      this.itemMenu.clear();
      return;
    }
    this.closeAllSubMenus();
    if (!keepPage) this.battleItemPage = 0;

    const TOTAL_PAGES = 3;
    const PAGE_LABELS = ["Consumables", "Weapons", "Defense"];
    this.battleItemPage = Math.max(0, Math.min(this.battleItemPage, TOTAL_PAGES - 1));

    // Build rows for current page
    interface MenuRow { id?: string; label: string; interactive: boolean; action?: () => void }
    const rows: MenuRow[] = [];

    if (this.battleItemPage === 0) {
      // --- Page 1: Consumables ---
      const consumables = this.player.inventory.filter((item) => item.type === "consumable" && item.id !== "chimaeraWing");
      type StackEntry = { item: Item; count: number };
      const stacks: StackEntry[] = [];
      const seen = new Map<string, number>();
      for (const item of consumables) {
        const existing = seen.get(item.id);
        if (existing !== undefined) { stacks[existing].count++; }
        else { seen.set(item.id, stacks.length); stacks.push({ item, count: 1 }); }
      }
      if (stacks.length === 0) {
        rows.push({ label: "No consumables", interactive: false });
      }
      for (const stack of stacks) {
        const countLabel = stack.count > 1 ? ` x${stack.count}` : "";
        rows.push({
          id: `use-${stack.item.id}`, label: `${stack.item.name}${countLabel}\n${getItemDescription(stack.item)}`,
          interactive: true,
          action: () => {
            const realIndex = this.player.inventory.findIndex(it => it.id === stack.item.id && it.type === "consumable");
            this.closeAllSubMenus();
            if (realIndex >= 0) this.doUseItem(realIndex);
            else this.addLog("That item is no longer available.");
          },
        });
      }
    } else if (this.battleItemPage === 1) {
      // --- Page 2: Weapons ---
      const inventoryWeapons = this.player.inventory.filter((item) => item.type === "weapon");
      if (this.player.equippedWeapon) {
        const eq = this.player.equippedWeapon;
        rows.push({ label: `${eq.name} (+${eq.effect} dmg) [main]`, interactive: false });
      }
      if (this.player.equippedOffHand) {
        const oh = this.player.equippedOffHand;
        rows.push({ label: `${oh.name} (+${oh.effect} dmg) [off]`, interactive: false });
      }
      let hasUnequipped = false;
      for (const wpn of inventoryWeapons) {
        if (wpn.id === this.player.equippedWeapon?.id) continue;
        if (wpn.id === this.player.equippedOffHand?.id) continue;
        hasUnequipped = true;
        rows.push({
          id: `equip-${wpn.id}`, label: `${wpn.name} (+${wpn.effect} dmg) [equip]`,
          interactive: true,
          action: () => { this.doBattleWeaponSwap(wpn); },
        });
      }
      if (rows.length === 0 && !hasUnequipped) {
        rows.push({ label: "No weapons", interactive: false });
      }
    } else {
      // --- Page 3: Defense ---
      if (this.player.equippedArmor) {
        const arm = this.player.equippedArmor;
        rows.push({ label: `${arm.name} (+${arm.effect} AC) [eq]`, interactive: false });
      }
      if (this.player.equippedShield) {
        const sh = this.player.equippedShield;
        rows.push({ label: `${sh.name} (+${sh.effect} AC) [eq]`, interactive: false });
      }
      if (rows.length === 0) {
        rows.push({ label: "No armor or shield", interactive: false });
      }
    }

    this.itemMenu ??= new BattleDecisionMenu(this, "battle-item-menu",
      () => this.acceptsBattleDecisionInput(), "battle-item");
    const categories: BattleDecisionMenuRow[] = [];
    if (this.battleItemPage > 0) categories.push({
      id: "category-previous", label: `Previous: ${PAGE_LABELS[this.battleItemPage - 1]}`, enabled: true,
      action: () => { this.battleItemPage--; this.showItemMenu(true); },
    });
    if (this.battleItemPage < TOTAL_PAGES - 1) categories.push({
      id: "category-next", label: `Next: ${PAGE_LABELS[this.battleItemPage + 1]}`, enabled: true,
      action: () => { this.battleItemPage++; this.showItemMenu(true); },
    });
    this.itemMenu.show(PAGE_LABELS[this.battleItemPage]!, rows.map((row, index) => ({
      id: row.id ?? `info-${this.battleItemPage}-${index}`, label: row.label,
      enabled: row.interactive && row.action !== undefined, informational: !row.interactive,
      action: () => { if (row.action && this.acceptsBattleDecisionInput()) row.action(); },
    })), () => this.closeAllSubMenus(), categories);
  }

  /** Swap main-hand weapon during battle (bonus action). */
  private doBattleWeaponSwap(newWeapon: Item): void {
    if (!this.acceptsBattleDecisionInput()) return;
    if (this.phase !== "playerTurn") return;
    if (this.bonusActionUsed) {
      this.addLog("Bonus action already used this turn!");
      return;
    }

    const oldWeapon = this.player.equippedWeapon;
    this.player.equippedWeapon = newWeapon;

    // If new weapon is two-handed, clear shield and off-hand
    if (newWeapon.twoHanded) {
      this.player.equippedShield = null;
      this.player.equippedOffHand = null;
    }
    // If new weapon is not light, clear off-hand
    if (!newWeapon.light || newWeapon.twoHanded) {
      this.player.equippedOffHand = null;
    }

    this.bonusActionUsed = true;
    const swapMsg = oldWeapon
      ? `Swapped ${oldWeapon.name} → ${newWeapon.name}!`
      : `Equipped ${newWeapon.name}!`;
    this.addLog(swapMsg + " (bonus action)");
    debugPanelLog(`  ↳ [Weapon Swap] ${swapMsg}`, false, "roll-detail");

    // Regenerate player sprite texture to reflect new weapon
    this.refreshBattlePlayerSprite();
    this.updatePlayerStats();

    this.closeAllSubMenus();
  }

  /** Regenerate the player equipped texture and update the battle sprite. */
  private refreshBattlePlayerSprite(): void {
    const nextLease = acquireHeroTexture(
      this,
      resolveHeroVisualDescriptor(this.player),
      "side",
    );
    this.playerSprite.setTexture(nextLease.key);
    this.heroTextureLease?.release();
    this.heroTextureLease = nextLease;
    this.registerPartyPresentationActor(this.heroCombatant);
  }

  private updateMonsterDisplay(): void {
    this.battleHud?.setEnemies(this.combatants.map((combatant) => createEnemyHudView(combatant, false)));
    this.updateBattleOrder();

    const synergy = this.encounter.synergy;
    if (synergy) {
      const names: Record<typeof synergy.type, string> = {
        pack_tactics: "Pack Tactics",
        shield_wall: "Shield Wall",
        war_cry: "War Cry",
        healer_support: "Healer Support",
        elemental_combo: "Elemental Combo",
      };
      const active = isSynergyActive(synergy, this.combatants);
      const warCry = this.warCryCombatants.size > 0
        ? ` | ${this.warCryCombatants.size} enraged`
        : "";
      const state = `${names[synergy.type]} ${active ? "active" : "broken"}${warCry}`;
      if (state !== this.synergyStatus) {
        this.synergyStatus = state;
        this.addLog(`${state}. ${active ? synergy.description : ""}`.trim());
      }
    }
    this.updateTargetSelectionDisplay();
    this.updateTargetHealth();
  }

  private updatePlayerStats(): void {
    const p = this.player;
    audioEngine.setBattleMusicPressure(this.partyCombatants);
    const defendTag = this.playerDefending ? " [DEF]" : "";
    const effectLine = p.activeEffects.length > 0
      ? ` | ${this.getStatusSummary(p.activeEffects)}`
      : "";
    const allies: BattleHudAlly[] = [{
      id: this.heroCombatant.id, name: p.name, level: p.level, portrait: resolveHeroVisualDescriptor(p),
      details: `AC ${getArmorClass(p)}${this.playerDefending ? "+2" : ""}${defendTag}${effectLine}`,
      health: { current: p.hp, maximum: p.maxHp }, mana: { current: p.mp, maximum: p.maxMp },
    }];
    for (const combatant of this.partyCombatants) {
      if (combatant.actorKind !== "companion") continue;
      const source = this.partyActionSources.find((candidate) => candidate.combatant.id === combatant.id);
      if (!source) throw new Error(`[battle-hud] Missing party source ${combatant.id}.`);
      allies.push({
        id: combatant.id, name: combatant.label, level: source.state.level,
        portrait: resolveHeroVisualDescriptor(source.state),
        accessibleDetails: getActiveEffectNames(combatant.effects).join(", "),
        health: { current: combatant.currentHp, maximum: combatant.maxHp },
        mana: { current: source.state.mp, maximum: source.state.maxMp },
      });
    }
    this.battleHud?.setParty(allies);
    this.updateBattleOrder();
    this.battlePartyRenderer?.update(
      this.partyCombatants,
      this.partyActionSources,
    );
  }

  private updateBattleOrder(): void {
    this.battleOrder?.update(
      this.turnOrder, this.allCombatants, this.currentTurnIndex,
      this.inSurpriseRound ? this.surpriseQueue.slice(this.surpriseCursor).map((index) => {
        const combatant = this.combatants[index];
        if (!combatant) throw new Error(`[battle-order] Missing surprise actor ${index}.`);
        return combatant.id;
      }) : undefined,
      this.isReturningToOverworld || this.phase === "victory" || this.phase === "defeat" || this.phase === "fled",
    );
  }

  private getBattlePortrait(id: string): PortraitVisual {
    const party = this.battleHud.getPartyPortrait(id);
    if (party) return party;
    const enemy = this.combatants.find((candidate) => candidate.id === id);
    if (enemy) return { kind: "monster", monster: enemy.baseMonster };
    throw new Error(`[battle-order] Missing portrait for ${id}.`);
  }

  private updateTargetHealth(): void {
    if (!this.battleHud) return;
    const companion = this.battlePartyManager.targetFocus;
    const ids = this.pendingTargetAction
      ? this.pendingTargetAction.validIndices.map((index) => this.combatants[index]!.id)
      : companion.ids;
    const targeting = ids.length > 0 && this.acceptsBattleDecisionInput();
    this.battleHud.setTargets(targeting ? ids : []);
    const source = inputSource.get();
    const focusedId = source === "keyboard" || source === "gamepad" || source === "touch"
      ? this.focusedEnemyId ?? companion.focusedId ?? this.combatants[this.selectedTargetIndex]?.id ?? null
      : null;
    const view = getTargetHealthView(this.combatants, {
      targeting, targetIds: ids, hoveredId: this.hoveredEnemyId, focusedId,
    });
    const index = view ? this.combatants.findIndex(({ id }) => id === view.id) : -1;
    const bounds = index >= 0 ? this.monsterSprites[index]?.getBounds() : undefined;
    this.battleHud.setTargetHealth(view, bounds
      ? { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height } : null,
    this.bodyTargetManager.panelBounds);
  }

  private getStatusSummary(effects: ActiveStatusEffect[]): string {
    const names = getActiveEffectNames(effects);
    const visibleNames = names.slice(0, 3);
    if (names.length > visibleNames.length) {
      visibleNames.push(`+${names.length - visibleNames.length} more`);
    }
    return visibleNames.join(", ");
  }

  private addLog(msg: string, category?: DiceRollCategory): void {
    if (!this.battleLog) throw new Error("[battle] Log feedback was requested before presentation creation.");
    this.battleLog.append(msg, category);
    debugPanelLog(msg, msg.startsWith("[DEBUG]"));
  }

  // --- Debug ---

  private setupDebug(): void {
    debugPanelLog(`── Battle: ${this.player.name} vs ${this.encounter.name} ──`, true);

    const cb = { updateUI: () => this.updatePlayerStats() };

    // Shared hotkeys: G=Gold, H=Heal, P=MP, L=LvUp
    registerSharedHotkeys(this, this.player, cb);

    // Battle-only hotkeys
    const kKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.K);
    kKey.on("down", () => {
      if (!isDebug()) return;
      debugLog("CHEAT: Kill encounter");
      debugPanelLog("[CHEAT] Encounter defeated!", true);
      this.defeatEncounterForDebug();
    });

    // Slash commands: shared + battle-specific
    const cmds = buildSharedCommands(this.player, cb);

    cmds.set("kill", () => {
      this.defeatEncounterForDebug();
      debugPanelLog(`[CMD] Encounter defeated!`, true);
    });
    cmds.set("defeat", () => {
      this.defeatPartyForDebug();
      debugPanelLog("[CMD] Party defeated!", true);
    });
    cmds.set("backdrop", (args) => this.handleBackdropDebugCommand(args));

    // Help entries
    const helpEntries: HelpEntry[] = [
      { usage: "/kill", desc: "Defeat the encounter instantly" },
      { usage: "/defeat", desc: "Defeat the active party instantly" },
      {
        usage: "/backdrop <inspect|labels|set>",
        desc: "Inspect or set biome/time/weather layers",
      },
      ...SHARED_HELP,
    ];

    registerCommandRouter(cmds, "Battle", helpEntries);
  }

  private defeatEncounterForDebug(): void {
    if (
      this.phase === "victory"
      || this.phase === "defeat"
      || this.phase === "fled"
    ) {
      return;
    }
    for (const [index, combatant] of this.combatants.entries()) {
      if (combatant.isAlive) this.setCombatantHp(index, 0);
    }
    this.updateMonsterDisplay();
    this.checkBattleEnd(false);
  }

  private defeatPartyForDebug(): void {
    if (
      this.phase === "victory"
      || this.phase === "defeat"
      || this.phase === "fled"
    ) {
      return;
    }
    for (const combatant of this.partyCombatants) {
      combatant.currentHp = 0;
    }
    this.updatePlayerStats();
    this.battlePartyRenderer.update(
      this.partyCombatants,
      this.partyActionSources,
    );
    this.handlePartyDefeatIfNeeded();
  }

  private updateDebugPanel(): void {
    const p = this.player;
    const defInfo = this.playerDefending ? " [DEF+2]" : "";
    const selectedAction = this.actionDefinitions[
      this.selectedActionIndex
    ]?.label ?? "-";
    const monsters = this.combatants
      .map((combatant) =>
        `${combatant.label} ${combatant.currentHp}/${combatant.monster.hp}`
        + ` [${combatant.monster.family}:${getMonsterTextureKey(combatant.monster)}]`
        + (combatant.isDefending ? "[DEF]" : "")
      )
      .join(" | ");
    debugPanelState(
      `BATTLE | Phase: ${this.phase} | ` +
      `Anim: ${this.battlePresentation?.debugState ?? "init"} | ` +
      `Backdrop: ${this.biome}/${getTimePeriod(this.timeStep)}/${this.weatherState.current} | ` +
      `Action: ${selectedAction} | ` +
      `[TARGET:${this.pendingTargetAction?.label ?? "-"}]`
      + ` [ECONOMY:${this.turnActionUsed ? "main-used" : "main-ready"}:`
      + `${this.bonusActionUsed ? "bonus-used" : "bonus-ready"}:items-${this.itemsUsedThisTurn}] | ` +
      `${this.battleTiming?.debugState ?? ""}${this.heroDecisions?.debugState ?? ""}`
      + `${this.battlePartyManager.debugState} | ` +
      `Aim: ${this.bodyTargetManager.isOpen ? this.bodyTargetManager.selectedPart?.id ?? "whole" : "-"} | ` +
      `Monsters: ${monsters} | ` +
      `Player: HP ${p.hp}/${p.maxHp} MP ${p.mp}/${p.maxMp} AC ${getArmorClass(p)}${defInfo} | ` +
      `Lv.${p.level} XP ${p.xp}/${getNextLevelXP(p) ?? "MAX"} Gold ${p.gold}\n` +
      `Cheats: K=Kill H=Heal P=MP G=+100Gold L=LvUp X=MaxXP`
    );
  }

  private handleBackdropDebugCommand(args: string): void {
    const [action = "inspect", biomeArg, timeArg, weatherArg] = args
      .trim()
      .toLowerCase()
      .split(/\s+/);
    if (action === "inspect") {
      debugPanelLog(
        `[BACKDROP] ${this.battleBackdrop.getInspectionReport()}`,
        true,
      );
      return;
    }

    if (action === "labels") {
      const visible = biomeArg !== "off";
      this.battleBackdrop.setInspectionLabels(visible);
      debugPanelLog(`[BACKDROP] Labels ${visible ? "on" : "off"}`, true);
      return;
    }
    if (action !== "set" || !biomeArg || !timeArg || !weatherArg) {
      debugPanelLog(
        "Usage: /backdrop set <biome> <dawn|day|dusk|night> "
          + "<clear|rain|snow|sandstorm|storm|fog>",
        true,
      );
      return;
    }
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
    const timeStep = timeSteps[timeArg];
    const weather = weatherTypes[weatherArg];
    if (timeStep === undefined || weather === undefined) {
      debugPanelLog("[BACKDROP] Unknown time or weather value", true);
      return;
    }
    this.biome = biomeArg;
    this.timeStep = timeStep;
    this.weatherState.current = weather;
    this.battleBackdrop.render({
      biome: this.biome,
      timeStep: this.timeStep,
      weather,
      primaryMonster: this.primaryMonster,
    });
    this.applyDayNightTint();
    debugPanelLog(
      `[BACKDROP] Set ${this.biome}/${timeArg}/${weather}`,
      true,
    );
  }

  private getInitialBackdropBiome(): string {
    const bossBiome: Record<string, string> = {
      troll: "dungeon",
      cryptLich: "dungeon",
      frostWarden: "tundra",
      infernoForgemaster: "volcanic",
      kraken: "sea",
    };
    return bossBiome[this.primaryMonster.id] ?? this.biome;
  }

  // --- Combat Flow ---

  private rollForInitiative(): void {
    try {
      const result = rollBattleInitiative(
        this.allCombatants,
        (combatant) => {
          if (combatant.side === "party") {
            if (
              this.achievementBattleDebug
              && combatant.id === this.heroCombatant.id
            ) {
              return 1_000;
            }
            return abilityModifier((combatant as PartyCombatant).stats.dexterity)
              - getEscapeInitiativeMalus(this.player);
          }
          const enemy = combatant as GroupCombatant;
          return enemy.monster.attackBonus
            + getMonsterWeatherBoost(
              enemy.monster.id,
              this.weatherState.current,
            ).initiativeBonus;
        },
      );
      this.turnOrder = result.order;
      this.currentTurnIndex = 0;
      const playerRoll = result.rolls[this.heroCombatant.id] ?? 0;
      this.heroInitiative = playerRoll;
      const escapeMalus = getEscapeInitiativeMalus(this.player);
      if (escapeMalus > 0) {
        this.addLog(`Winded from fleeing: initiative -${escapeMalus}.`);
      }
      const monsterRolls = this.combatants.map(
        (combatant) => result.rolls[combatant.id] ?? 0,
      );
      debugLog("Group initiative", {
        playerRoll,
        monsterRolls,
        order: result.order,
      });
      debugPanelLog(
        `  ↳ [Initiative] Party=${this.partyCombatants.map((combatant) => `${combatant.label}:${result.rolls[combatant.id] ?? 0}`).join(", ")}; Monsters=${monsterRolls.join(", ")}`,
        false, "roll-detail"
      );
      this.addLog(
        `⚔ ${this.encounter.name} appears (${this.combatants.length} foe${this.combatants.length === 1 ? "" : "s"})!`
      );
      this.battleDice.presentInitiative(this.allCombatants, result);

      // Announce weather effects and monster boost
      const weatherPenalty = getWeatherAccuracyPenalty(this.weatherState.current);
      if (this.weatherState.current !== WeatherType.Clear) {
        this.addLog(`${WEATHER_LABEL[this.weatherState.current]} — attacks are harder to land (penalty: ${weatherPenalty})`);
      }
      const boosted = this.combatants.filter((combatant) =>
        getMonsterWeatherBoost(
          combatant.monster.id,
          this.weatherState.current,
        ).attackBonus > 0
      );
      if (boosted.length > 0) {
        this.addLog(
          `${boosted.map((combatant) => combatant.label).join(", ")} thrive in this weather!`,
        );
      }

      if (this.encounter.surpriseRound) {
        this.startSurpriseRound();
        return;
      }
      const first = this.turnOrder[0];
      const firstActor = first
        ? getCombatantById(this.allCombatants, first.combatantId)
        : undefined;
      this.addLog(
        firstActor?.actorKind === "hero"
          ? "You act first!"
          : `${firstActor?.label ?? "A combatant"} acts first!`,
      );
      this.time.delayedCall(700, () => this.beginCurrentTurn());
    } catch (err) {
      this.handleError("rollForInitiative", err);
    }
  }

  private doPlayerAttack(): void {
    if (this.heroDecisions) {
      this.heroDecisions.prepareRequest({
        actorId: this.heroCombatant.id, kind: "attack",
        attackRange: getAttackRangeForWeapon(this.player.equippedWeapon),
      }, "Attack");
      return;
    }
    if (this.phase !== "playerTurn") return;
    if (this.turnActionUsed) {
      this.addLog("Turn action already used!");
      return;
    }
    const range = getAttackRangeForWeapon(this.player.equippedWeapon);
    this.beginTargetSelection(
      "Attack",
      range,
      (targetIndex, bodyPartId) => this.performPlayerAttack(targetIndex, range, bodyPartId),
      getWeaponPhysicalDamageType(this.player.equippedWeapon),
    );
  }

  private performPlayerAttack(
    targetIndex: number,
    range: AttackRange,
    bodyPartId?: BodyPartId,
  ): void {
    if (!this.acceptsBattleDecisionInput()) return;
    if (this.phase !== "playerTurn" || this.turnActionUsed) return;
    this.selectedTargetIndex = targetIndex;
    const validation = validateBattleAction(this.allCombatants, {
      actorId: this.heroCombatant.id, kind: "attack", preferredTargetId: this.targetCombatant.id,
      attackRange: range, bodyPartId,
    }, {
      mp: this.player.mp, inventory: this.player.inventory,
      economy: this.playerEconomy, actorState: this.player,
    });
    if (!validation.valid) {
      this.addLog(validation.message);
      return;
    }
    this.closeAllSubMenus();
    this.playerDefending = false; // reset defend on new action
    this.turnActionUsed = true;
    this.phase = "monsterTurn"; // prevent double actions

    try {
      const monsterDefBonus = (this.monsterDefending ? 2 : 0)
        + getSynergyACBonus(
          this.encounter.synergy,
          this.combatants,
          targetIndex,
        );
      const weatherPenalty = getWeatherAccuracyPenalty(this.weatherState.current)
        + getFormationAttackPenalty(this.combatants, targetIndex, range);
      const result = playerAttack(
        this.player,
        this.monster,
        monsterDefBonus,
        weatherPenalty,
        this.monsterEffects,
        bodyPartId,
      );
      debugLog("Player attack", { target: this.targetCombatant.label, roll: result.roll, hit: result.hit, critical: result.critical, damage: result.damage, monsterAC: this.monster.ac });
      debugPanelLog(
        `  ↳ [Player Attack → ${this.targetCombatant.label}] d20=${result.roll} +${result.attackMod} = ${result.totalRoll} vs AC ${result.targetAC} → ${result.hit ? (result.critical ? "CRIT" : "HIT") : "MISS"} dmg=${result.damage}`,
        false, "roll-detail"
      );
      this.recordPlayerAttackEvidence(result.roll, result.totalRoll, result.hit, targetIndex, result.targetAC);
      this.addLog(result.message);
      this.recordElementalDiscovery(
        result.elementalLabel,
        this.player.equippedWeapon?.element,
        targetIndex,
      );
      this.recordPhysicalDiscovery(result, targetIndex);
      const appliedDamage = this.applyPartyDamageToEnemy(targetIndex, result.damage);
      this.updateMonsterDisplay();
      this.battleDice.presentAttack(
        this.heroCombatant, this.targetCombatant, captureDamageApplication(result, appliedDamage),
      );
      this.battlePresentation.presentAction({
        actorId: this.heroCombatant.id,
        kind: "attack",
        effect: { type: "weapon", id: getActiveWeaponSprite(this.player.appearanceId, this.player.equippedWeapon) },
        element: this.player.equippedWeapon?.element,
        ranged: getAttackRangeForWeapon(this.player.equippedWeapon) === "ranged",
        successful: true,
        critical: result.critical,
        targets: [{
          targetId: this.targetCombatant.id,
          hit: result.hit,
          damage: result.damage,
          healing: 0,
          elementalLabel: result.elementalLabel,
          physicalLabel: result.physicalLabel,
        }],
      });

      // Off-hand bonus action: if player has an off-hand weapon and bonus action is unused,
      // automatically follow up with an off-hand attack (no ability mod bonus per D&D 5e TWF)
      if (
        this.player.equippedOffHand
        && !this.bonusActionUsed
        && countAliveCombatants(this.combatants) > 0
      ) {
        this.bonusActionUsed = true;
        const offHandTargets = getSelectableTargetIndices(
          this.combatants,
          "melee",
        );
        const offHandTarget = offHandTargets.includes(targetIndex)
          ? targetIndex
          : offHandTargets[0];
        if (offHandTarget === undefined) {
          this.checkBattleEnd();
          return;
        }
        this.selectedTargetIndex = offHandTarget;
        const offHandDefendBonus = (this.monsterDefending ? 2 : 0)
          + getSynergyACBonus(
            this.encounter.synergy,
            this.combatants,
            offHandTarget,
          );
        const offHandPenalty = getFormationAttackPenalty(
          this.combatants,
          offHandTarget,
          "melee",
        );
        const offResult = playerOffHandAttack(
          this.player,
          this.monster,
          offHandDefendBonus,
          getWeatherAccuracyPenalty(this.weatherState.current) + offHandPenalty,
          this.monsterEffects,
          offHandTarget === targetIndex ? bodyPartId : undefined,
        );
        debugLog("Player off-hand attack (bonus action)", { roll: offResult.roll, hit: offResult.hit, critical: offResult.critical, damage: offResult.damage });
        debugPanelLog(
          `  ↳ [Off-Hand → ${this.targetCombatant.label}] d20=${offResult.roll} +${offResult.attackMod} = ${offResult.totalRoll} vs AC ${offResult.targetAC} → ${offResult.hit ? (offResult.critical ? "CRIT" : "HIT") : "MISS"} dmg=${offResult.damage}`,
          false, "roll-detail"
        );
        this.recordPlayerAttackEvidence(offResult.roll, offResult.totalRoll, offResult.hit, offHandTarget, offResult.targetAC);
        this.addLog(offResult.message);
        this.recordElementalDiscovery(
          offResult.elementalLabel,
          this.player.equippedOffHand?.element,
          offHandTarget,
        );
        this.recordPhysicalDiscovery(offResult, offHandTarget);
        const offHandAppliedDamage = this.applyPartyDamageToEnemy(offHandTarget, offResult.damage);
        this.updateMonsterDisplay();
        this.battleDice.presentAttack(
          this.heroCombatant, this.targetCombatant,
          captureDamageApplication(offResult, offHandAppliedDamage), "off-hand attack", "offHandAttack",
        );
        this.battlePresentation.presentAction({
          actorId: this.heroCombatant.id,
          kind: "attack",
          effect: { type: "weapon", id: getActiveWeaponSprite(this.player.appearanceId, this.player.equippedOffHand) },
          successful: true,
          critical: offResult.critical,
          targets: [{
            targetId: this.targetCombatant.id,
            hit: offResult.hit,
            damage: offResult.damage,
            healing: 0,
            elementalLabel: offResult.elementalLabel,
            physicalLabel: offResult.physicalLabel,
          }],
        });
      }

      this.checkBattleEnd();
    } catch (err) {
      this.handleError("doPlayerAttack", err);
    }
  }

  private doDefend(): void {
    if (!this.acceptsBattleDecisionInput()) return;
    if (this.phase !== "playerTurn") return;
    if (this.turnActionUsed) {
      this.addLog("Turn action already used!");
      return;
    }
    this.closeAllSubMenus();
    this.playerDefending = true;
    this.turnActionUsed = true;
    this.phase = "monsterTurn";
    const hasShield = !!this.player.equippedShield && !this.player.equippedWeapon?.twoHanded;
    const shieldNote = hasShield ? ", shield -1 dmg" : "";
    this.addLog(`${this.player.name} takes a defensive stance! (+2 AC${shieldNote})`);
    debugPanelLog(`  ↳ [Defend] AC ${getArmorClass(this.player)} → ${getArmorClass(this.player) + 2}${shieldNote}`, false, "roll-detail");
    this.battlePresentation.presentAction({
      actorId: this.heroCombatant.id,
      kind: "defend",
      successful: true,
      targets: [{
        targetId: this.heroCombatant.id,
        hit: true,
        damage: 0,
        healing: 0,
      }],
    });
    this.updatePlayerStats();
    this.finishPlayerTurn();
  }

  private doPlayerSpell(spellId: string): void {
    if (this.phase !== "playerTurn") return;
    if (this.turnActionUsed) {
      this.addLog("Turn action already used!");
      return;
    }
    const spell = getSpell(spellId);
    if (!spell) {
      this.addLog("Unknown spell!");
      return;
    }
    if (this.player.mp < spell.mpCost) {
      this.addLog("Not enough MP!");
      return;
    }
    const targetType = getSpellTargetType(spell);
    if (targetType === "single" || targetType === "single_enemy") {
      this.beginTargetSelection(
        spell.name,
        "ranged",
        (targetIndex) => this.performPlayerSpell(
          spellId,
          [this.combatants[targetIndex]!.id],
        ),
      );
      return;
    }
    const targetIds = getBattleTargetIds(
      this.allCombatants,
      this.heroCombatant.id,
      targetType,
    );
    if (targetIds.length === 0) {
      this.addLog("No valid targets!");
      return;
    }
    this.performPlayerSpell(spellId, targetIds);
  }

  private performPlayerSpell(
    spellId: string,
    targetIds: string[],
  ): void {
    if (!this.acceptsBattleDecisionInput()) return;
    if (this.phase !== "playerTurn" || this.turnActionUsed) return;
    const spell = getSpell(spellId);
    if (!spell) {
      this.addLog("Unknown spell!");
      return;
    }
    if (spell.progressionScope === "track") {
      const validation = validateBattleAction(this.allCombatants, {
        actorId: this.heroCombatant.id, kind: "spell", actionId: spellId,
        preferredTargetId: targetIds[0],
      }, {
        mp: this.player.mp, inventory: this.player.inventory, economy: this.playerEconomy,
        knownSpellIds: this.player.knownSpells, actorState: this.player,
      });
      if (!validation.plan) {
        this.addLog(validation.message);
        return;
      }
      targetIds = [...validation.plan.targetIds];
    }
    if (this.player.mp < spell.mpCost) {
      this.addLog("Not enough MP!");
      return;
    }
    const isDamageSpell = spell.type === "damage";
    const enemyTargets = targetIds.flatMap((targetId) => {
      const index = this.combatants.findIndex(
        (combatant) => combatant.id === targetId,
      );
      return index >= 0
        ? [{ combatant: this.combatants[index]!, index }]
        : [];
    });
    const healingTargets = targetIds.flatMap((targetId) => {
      const combatant = getCombatantById(this.partyCombatants, targetId);
      return combatant ? [combatant as HealingTarget] : [];
    });
    if (isDamageSpell && enemyTargets.length === 0) {
      this.addLog("No valid targets!");
      return;
    }
    const weatherPenalty = getWeatherAccuracyPenalty(this.weatherState.current);
    const targets = enemyTargets.map(({ combatant, index }) => {
      return {
        monster: combatant.monster,
        monsterEffects: combatant.effects,
        weatherPenalty,
        acPenalty: (combatant.isDefending ? 2 : 0)
          + getSynergyACBonus(
            this.encounter.synergy,
            this.combatants,
            index,
          ),
      };
    });

    this.playerDefending = false;
    this.turnActionUsed = true;
    this.phase = "monsterTurn";

    try {
      const result = playerCastSpellAtTargets(
        this.player,
        spellId,
        targets,
        healingTargets,
      );
      debugLog("Player group spell", {
        spellId,
        targetIds,
        hit: result.hit,
        damage: result.damage,
        mpUsed: result.mpUsed,
      });
      this.addLog(result.message);

      const attackDiceTargets: ResolvedAttackDiceTarget[] = [];
      for (const targetResult of result.results) {
        const target = enemyTargets[targetResult.targetIndex];
        if (!target) continue;
        const combatantIndex = target.index;
        const combatant = target.combatant;
        if (!targetResult.autoHit) this.recordPlayerAttackEvidence(
          targetResult.roll, targetResult.totalRoll ?? 0, targetResult.hit, combatantIndex, targetResult.targetAC,
        );
        this.addLog(
          targetResult.message.replace(
            combatant.monster.name,
            combatant.label,
          ),
        );
        debugPanelLog(
          `  ↳ [Player Spell ${spellId} → ${combatant.label}] ${targetResult.autoHit ? "AUTO-HIT" : targetResult.hit ? "HIT" : "MISS"} dmg=${targetResult.damage} mp=${result.mpUsed}`,
          false, "roll-detail"
        );
        this.recordElementalDiscovery(
          targetResult.elementalLabel,
          spell.element,
          combatantIndex,
        );
        const appliedDamage = this.applyPartyDamageToEnemy(combatantIndex, targetResult.damage);
        attackDiceTargets.push({
          target: combatant, result: captureDamageApplication(targetResult, appliedDamage),
        });
      }
      this.battleDice.presentAttacks(this.heroCombatant, attackDiceTargets, spell.name, spellId, result);
      const healingDiceTargets: ResolvedHealingDiceTarget[] = [];
      for (const healingResult of result.healingResults) {
        const target = getCombatantById(
          this.partyCombatants,
          healingResult.targetId,
        );
        if (!target) continue;
        this.addLog(`${target.label} recovers ${healingResult.healing} HP!`);
        healingDiceTargets.push({ target, result: healingResult });
      }
      this.battleDice.presentHealings(this.heroCombatant, healingDiceTargets, spell.name, spellId, result);

      this.updateMonsterDisplay();
      this.updatePlayerStats();
      this.battlePresentation.presentAction({
        actorId: this.heroCombatant.id,
        kind: "spell",
        effect: { type: "spell", id: spellId },
        title: spell.name,
        element: spell.element,
        successful: result.mpUsed > 0,
        targets: [
          ...result.results.flatMap((targetResult) => {
            const target = enemyTargets[targetResult.targetIndex];
            return target
              ? [{
                  targetId: target.combatant.id,
                  hit: targetResult.hit,
                  damage: targetResult.damage,
                  healing: 0,
                  elementalLabel: targetResult.elementalLabel,
                  physicalLabel: targetResult.physicalLabel,
                }]
              : [];
          }),
          ...result.healingResults.map((healingResult) => ({
            targetId: healingResult.targetId,
            hit: true,
            damage: 0,
            healing: healingResult.healing,
          })),
          ...(result.effectResults ?? []).map((effectResult) => ({
            targetId: effectResult.targetId, hit: true, damage: 0, healing: 0,
          })),
        ],
      });

      this.checkBattleEnd();
    } catch (err) {
      this.handleError("performPlayerSpell", err);
    }
  }

  private doUseItem(itemIndex: number): void {
    if (this.phase !== "playerTurn") return;

    // Items are bonus actions: 1st item is free, 2nd item sacrifices turn action
    if (this.itemsUsedThisTurn >= 2) {
      this.addLog("Cannot use more than 2 items per turn!");
      return;
    }
    if (this.itemsUsedThisTurn === 0 && this.bonusActionUsed) {
      this.addLog("Bonus action already used this turn!");
      return;
    }
    if (this.itemsUsedThisTurn === 1 && this.turnActionUsed) {
      this.addLog("No actions remaining this turn!");
      return;
    }

    try {
      const result = useItem(this.player, itemIndex);
      this.addLog(result.message);
      this.updatePlayerStats();

      if (result.used) {
        this.battlePresentation.presentAction({
          actorId: this.heroCombatant.id,
          kind: "item",
          successful: true,
          targets: [{
            targetId: this.heroCombatant.id,
            hit: true,
            damage: 0,
            healing: 0,
          }],
        });
        this.itemsUsedThisTurn++;
        if (this.itemsUsedThisTurn === 1) {
          // First item: bonus action used, player still has turn action
          this.bonusActionUsed = true;
          this.addLog("(Bonus action — you can still act this turn)");
          this.closeAllSubMenus();
        } else {
          // Second item: sacrifices turn action, end turn
          this.turnActionUsed = true;
          this.addLog("(Used 2 items — turn action spent)");
          this.closeAllSubMenus();
          this.finishPlayerTurn();
        }
      }
    } catch (err) {
      this.handleError("doUseItem", err);
    }
  }

  private doFlee(): void {
    if (!this.acceptsBattleDecisionInput()) return;
    if (this.phase !== "playerTurn") return;
    if (this.turnActionUsed) {
      this.addLog("Turn action already used!");
      return;
    }

    if (!isEncounterEscapable(this.encounter)) {
      this.addLog("There is no escape from this battle!");
      return;
    }

    this.closeAllSubMenus();
    this.turnActionUsed = true;
    this.phase = "monsterTurn";
    try {
      const dexMod = abilityModifier(this.player.stats.dexterity);
      const aliveCount = countAliveCombatants(this.combatants);
      const initiativeBonus = getInitiativeEscapeBonus(this.heroInitiative);
      const result = attemptFlee(dexMod, aliveCount, this.difficultyRules, initiativeBonus);
      debugLog("Flee attempt", {
        success: result.success, dexMod, initiativeBonus, aliveCount,
      });
      debugPanelLog(
        `  ↳ [Flee] dexMod=${dexMod} initBonus=${initiativeBonus} → ${result.success ? "ESCAPED" : "FAILED"}`,
        false, "roll-detail"
      );
      this.addLog(result.message);
      this.battlePresentation.presentAction({
        actorId: this.heroCombatant.id,
        kind: "flee",
        successful: result.success,
        targets: [],
      });
      this.battleDice.presentFlee(this.heroCombatant, result);

      if (result.success) {
        registerEscape(this.player);
        this.phase = "fled";
        this.battleTiming?.endTurn();
        this.reportBattleResult("fled");
        this.clearBattleActorEffects();
        saveGame(
          this.player,
          this.defeatedBosses,
          this.codex,
          this.player.appearanceId,
          this.timeStep,
          this.weatherState,
        );
        this.time.delayedCall(1000, () => this.returnToOverworld());
      } else {
        this.finishPlayerTurn();
      }
    } catch (err) {
      this.handleError("doFlee", err);
    }
  }

  private doMonsterTurn(combatantIndex: number): void {
    if (this.phase === "victory" || this.phase === "defeat" || this.phase === "fled")
      return;

    try {
      const combatant = this.combatants[combatantIndex];
      if (!combatant?.isAlive) {
        if (this.inSurpriseRound) this.advanceSurpriseRound(0);
        else this.advanceTurn(0);
        return;
      }
      this.phase = "monsterTurn";
      this.activeMonsterIndex = combatantIndex;
      combatant.isDefending = false;
      this.updateButtonStates();
      this.updateMonsterDisplay();
      const statusResult = processStatusStartOfTurn(
        combatant.effects,
        deriveMonsterStats(combatant.monster.attackBonus),
      );
      for (const message of statusResult.messages) {
        this.addLog(`${combatant.label}: ${
          redactSavingThrowMessage(message, statusResult.savingThrows, false)
        }`);
      }
      this.updateMonsterDisplay();
      const hpBeforeStatus = combatant.currentHp;
      if (statusResult.tickDamage > 0) {
        this.setCombatantHp(
          combatantIndex,
          combatant.currentHp - statusResult.tickDamage,
        );
        this.updateMonsterDisplay();
      }
      this.battleDice.presentStatusTurn(combatant, statusResult, hpBeforeStatus - combatant.currentHp);
      if (!combatant.isAlive) {
        this.checkBattleEnd(false);
        if (countAliveCombatants(this.combatants) > 0) {
          if (this.inSurpriseRound) this.advanceSurpriseRound(0);
          else this.advanceTurn(0);
        }
        return;
      }
      if (statusResult.skipTurn) {
        this.addLog(`${combatant.label} cannot act this turn!`);
        this.finishMonsterTurn(combatantIndex);
        return;
      }

      const supportAbility = isSynergyActive(
        this.encounter.synergy,
        this.combatants,
      ) && this.encounter.synergy?.type === "healer_support"
        && combatant.position === "back"
        ? combatant.monster.abilities?.find(
            (ability) =>
              ability.type === "heal"
              && this.combatants.some(
                (ally) =>
                  ally.isAlive && ally.currentHp < ally.monster.hp,
              ),
          )
        : undefined;
      if (supportAbility) {
        this.executeMonsterAbility(
          combatantIndex,
          supportAbility,
          this.heroCombatant,
        );
        return;
      }

      const defendChance = getMonsterDefendChance(
        this.encounter.synergy,
        this.combatants,
        combatantIndex,
        this.difficultyRules,
      );
      if (Math.random() < defendChance) {
        combatant.isDefending = true;
        this.addLog(`${combatant.label} takes a defensive stance!`);
        const statusAC = getEffectACModifier(combatant.effects);
        const synergyAC = getSynergyACBonus(
          this.encounter.synergy,
          this.combatants,
          combatantIndex,
        );
        debugPanelLog(`  ↳ [Monster Defend] ${combatant.label} AC ${combatant.monster.ac + statusAC + synergyAC} → ${combatant.monster.ac + statusAC + synergyAC + 2}`, false, "roll-detail");
        this.battlePresentation.presentAction({
          actorId: combatant.id,
          kind: "defend",
          successful: true,
          targets: [{
            targetId: combatant.id,
            hit: true,
            damage: 0,
            healing: 0,
          }],
        });
        this.updateMonsterDisplay();
        this.finishMonsterTurn(combatantIndex);
        return;
      }

      const partyTarget = selectMonsterTarget(this.partyCombatants, Math.random, this.difficultyRules);
      if (!partyTarget) {
        this.handlePartyDefeatIfNeeded();
        return;
      }

      // Check for monster ability use
      if (combatant.monster.abilities) {
        for (const ability of combatant.monster.abilities) {
          if (Math.random() < getEnemyAbilityChance(
            ability, combatant.currentHp, combatant.maxHp, this.difficultyRules,
          )) {
            this.executeMonsterAbility(combatantIndex, ability, partyTarget);
            return;
          }
        }
      }

      // Normal attack — target one living party combatant.
      const defendBonus = partyTarget.isDefending ? 2 : 0;
      const weatherPenalty = getWeatherAccuracyPenalty(this.weatherState.current);
      const boost = getMonsterWeatherBoost(combatant.monster.id, this.weatherState.current);
      const warCryActive = this.warCryCombatants.has(combatantIndex);
      const synergyAttackBonus = getSynergyAttackBonus(
        this.encounter.synergy,
        this.combatants,
        combatantIndex,
        warCryActive,
      );
      const synergyDamageBonus = getSynergyDamageBonus(
        this.encounter.synergy,
        this.combatants,
        combatantIndex,
      );
      const hpBeforeAttack = partyTarget.currentHp;
      const result = monsterAttackTarget(
        combatant.monster,
        partyTarget,
        defendBonus,
        weatherPenalty,
        boost.attackBonus,
        combatant.effects,
        synergyAttackBonus,
        synergyDamageBonus,
        this.difficultyRules,
      );
      if (warCryActive) this.warCryCombatants.delete(combatantIndex);

      // Shield defend bonus: reduce incoming damage by 1 when defending with a shield equipped
      const partyTargetSource = this.partyActionSources.find(
        (source) => source.combatant.id === partyTarget.id,
      );
      const shieldDefendReduction = (
        partyTarget.isDefending
        && partyTargetSource?.state.equippedShield
        && !partyTargetSource.state.equippedWeapon?.twoHanded
      ) ? 1 : 0;
      let damageRoll = result.damageRoll;
      if (shieldDefendReduction > 0 && result.hit && result.damage > 0) {
        const reduced = Math.min(shieldDefendReduction, result.damage);
        result.damage -= reduced;
        result.message += ` Shield reduces damage to ${result.damage}.`;
        if (damageRoll) {
          damageRoll = captureEffectAdjustment(damageRoll, `Shield defend -${reduced}`, result.damage);
        }
        partyTarget.currentHp = Math.max(0, hpBeforeAttack - result.damage);
      }
      const appliedAttack = captureDamageApplication(
        { ...result, damageRoll }, hpBeforeAttack - partyTarget.currentHp,
      );

      debugLog("Monster attack", {
        monster: combatant.label,
        naturalRoll: result.roll,
        attackBonus: result.attackBonus,
        totalRoll: result.totalRoll,
        targetAC: result.targetAC,
        hit: result.hit,
        critical: result.critical,
        damage: result.damage,
        target: partyTarget.id,
        targetHP: partyTarget.currentHp,
        targetDefending: partyTarget.isDefending,
        shieldDefendReduction,
      });
      debugPanelLog(
        `  ↳ [Monster Attack ${combatant.label} → ${partyTarget.label}] d20=${result.roll} +=${result.attackBonus} = ${result.totalRoll} vs AC ${result.targetAC}${partyTarget.isDefending ? " (DEF+2)" : ""}${shieldDefendReduction ? " (shield -1)" : ""} → ${result.hit ? (result.critical ? "CRIT" : "HIT") : "MISS"} dmg=${result.damage} → HP ${partyTarget.currentHp}`,
        false, "roll-detail"
      );
      // Enemy modifiers and totals stay hidden in the dice projection.
      this.addLog(
        result.message.replace(combatant.monster.name, combatant.label),
      );
      this.battleDice.presentAttack(combatant, partyTarget, appliedAttack);

      this.battlePresentation.presentAction({
        actorId: combatant.id,
        kind: "attack",
        effect: { type: "strike", id: combatant.monster.family },
        successful: true,
        critical: result.critical,
        targets: [{
          targetId: partyTarget.id,
          hit: result.hit,
          damage: result.damage,
          healing: 0,
          physicalLabel: result.physicalLabel,
        }],
      });
      if (!isCombatantActive(partyTarget)) {
        this.battlePresentation.presentFaint(partyTarget.id);
      }

      if (this.handlePartyDefeatIfNeeded()) return;

      this.finishMonsterTurn(combatantIndex);
    } catch (err) {
      this.handleError("doMonsterTurn", err);
    }
  }

  private executeMonsterAbility(
    combatantIndex: number,
    ability: MonsterAbility,
    partyTarget: PartyCombatant,
  ): void {
    const combatant = this.combatants[combatantIndex];
    if (!combatant?.isAlive) return;
    const result = monsterUseAbilityTarget(
      ability,
      combatant.monster,
      partyTarget,
      combatant.effects,
      getSynergyDamageBonus(
        this.encounter.synergy,
        this.combatants,
        combatantIndex,
      ),
      this.difficultyRules,
    );
    debugLog("Monster ability", {
      monster: combatant.label,
      name: ability.name,
      damage: result.damage,
      healing: result.healing,
    });
    debugPanelLog(
      `  ↳ [Monster Ability ${combatant.label}] ${ability.name} → dmg=${result.damage} heal=${result.healing}`,
      false, "roll-detail"
    );

    if (result.healing > 0) {
      const supportHealing = ability.type === "heal"
        && this.encounter.synergy?.type === "healer_support"
        && isSynergyActive(this.encounter.synergy, this.combatants);
      const healTargetIndex = supportHealing
        ? (findLowestHpAllyIndex(this.combatants) ?? combatantIndex)
        : combatantIndex;
      const healTarget = this.combatants[healTargetIndex]!;
      const hpBeforeHealing = healTarget.currentHp;
      this.setCombatantHp(
        healTargetIndex,
        Math.min(
          healTarget.monster.hp,
          healTarget.currentHp + result.healing,
        ),
      );
      const appliedHealing = healTarget.currentHp - hpBeforeHealing;
      this.battleDice.presentMonsterAbility(combatant, partyTarget, {
        ...result,
        healingRoll: result.healingRoll
          ? captureEffectApplication(result.healingRoll, appliedHealing, "Maximum HP")
          : undefined,
      }, healTarget, appliedHealing);
      this.addLog(
        healTargetIndex === combatantIndex
          ? result.message.replace(combatant.monster.name, combatant.label)
          : `${combatant.label} uses ${ability.name}! ${healTarget.label} recovers ${result.healing} HP!`,
      );
      this.battlePresentation.presentAction({
        actorId: combatant.id,
        kind: "ability",
        effect: { type: "monster", id: ability.name },
        title: ability.name,
        successful: true,
        targets: [{
          targetId: healTarget.id,
          hit: true,
          damage: 0,
          healing: result.healing,
        }],
      });
    } else {
      this.battleDice.presentMonsterAbility(combatant, partyTarget, result);
      this.addLog(
        result.message.replace(combatant.monster.name, combatant.label),
      );
      this.battlePresentation.presentAction({
        actorId: combatant.id,
        kind: "ability",
        effect: { type: "monster", id: ability.name },
        title: ability.name,
        successful: true,
        targets: [{
          targetId: partyTarget.id,
          hit: result.damage > 0,
          damage: result.damage,
          healing: 0,
        }],
      });
    }
    if (result.damage > 0 && !isCombatantActive(partyTarget)) {
      this.battlePresentation.presentFaint(partyTarget.id);
    }

    this.updateMonsterDisplay();
    this.updatePlayerStats();
    if (this.handlePartyDefeatIfNeeded()) return;
    this.finishMonsterTurn(combatantIndex);
  }

  private handlePartyDefeatIfNeeded(): boolean {
    if (!isPartyDefeated(this.partyCombatants)) return false;
    if (this.phase === "defeat") return true;
    this.phase = "defeat";
    this.updateButtonStates();
    this.addLog("Your party has been defeated...");
    this.battlePresentation.syncCombatants(this.partyCombatants);
    this.time.delayedCall(2000, () => this.handleDefeat());
    return true;
  }

  private handleEnemyDefeat(
    combatantIndex: number,
    synergyWasActive: boolean,
  ): void {
    const combatant = this.combatants[combatantIndex];
    if (!combatant) return;
    combatant.isAlive = false;
    combatant.isKnockedOut = true;
    combatant.isDefending = false;
    this.warCryCombatants.delete(combatantIndex);
    this.addLog(`${combatant.label} is defeated!`);
    this.battlePresentation.presentFaint(combatant.id);
    this.battleHooks?.onCombatantDefeated?.(combatant);

    if (
      this.encounter.synergy?.type === "war_cry"
      && synergyWasActive
    ) {
      for (const [index, ally] of this.combatants.entries()) {
        if (ally.isAlive) this.warCryCombatants.add(index);
      }
      if (this.warCryCombatants.size > 0) {
        this.addLog("War Cry! Each survivor gains +2 on its next attack.");
      }
    }

    const synergyIsActive = isSynergyActive(
      this.encounter.synergy,
      this.combatants,
    );
    if (this.encounter.synergy && synergyWasActive && !synergyIsActive) {
      this.addLog(`${this.encounter.synergy.description} The synergy breaks!`);
    }

    if (this.selectedTargetIndex === combatantIndex) {
      const next = this.combatants.findIndex((ally) => ally.isAlive);
      if (next >= 0) this.selectedTargetIndex = next;
    }
  }

  private afterPartyAction(
    previouslyAliveEnemyIds: ReadonlySet<string>,
  ): boolean {
    const synergyWasActive = this.encounter.synergy
      ? this.combatants.length - previouslyAliveEnemyIds.size
        < this.encounter.synergy.breakThreshold
      : false;
    for (const [index, combatant] of this.combatants.entries()) {
      if (
        previouslyAliveEnemyIds.has(combatant.id)
        && !isCombatantActive(combatant)
      ) {
        this.handleEnemyDefeat(index, synergyWasActive);
      }
    }
    this.updateMonsterDisplay();
    this.updatePlayerStats();
    this.battlePartyRenderer.update(
      this.partyCombatants,
      this.partyActionSources,
    );
    if (countAliveCombatants(this.combatants) === 0) {
      this.handleVictory();
      return true;
    }
    return false;
  }

  private setCombatantHp(combatantIndex: number, value: number): void {
    const combatant = this.combatants[combatantIndex];
    if (!combatant) {
      throw new Error(`[BattleScene] Missing combatant ${combatantIndex}`);
    }
    if (!combatant.isAlive && value > 0) return;

    const wasAlive = combatant.isAlive;
    const synergyWasActive = isSynergyActive(
      this.encounter.synergy,
      this.combatants,
    );
    combatant.currentHp = Phaser.Math.Clamp(
      value,
      0,
      combatant.monster.hp,
    );
    if (combatant.currentHp > 0 || !wasAlive) return;

    this.handleEnemyDefeat(combatantIndex, synergyWasActive);
  }

  private checkBattleEnd(endPlayerTurn = true): void {
    try {
      if (countAliveCombatants(this.combatants) === 0) {
        this.handleVictory();
      } else if (endPlayerTurn) {
        this.finishPlayerTurn();
      }
    } catch (err) {
      this.handleError("checkBattleEnd", err);
    }
  }

  private handleVictory(): void {
    if (this.phase === "victory") return;
    const cutsceneSnapshot = captureCutsceneTriggerSnapshot(
      this.player,
      this.defeatedBosses,
    );
    this.phase = "victory";
    resetEscapePenalty(this.player);
    this.battleTiming?.endTurn();
    this.pendingTargetAction = null;
    this.updateButtonStates();
    this.updateMonsterDisplay();
    this.addLog(`${this.encounter.name} is defeated!`);

    const droppedItems: Item[] = [];
    for (const combatant of this.combatants) {
      for (const drop of combatant.monster.drops ?? []) {
        if (Math.random() >= drop.chance) continue;
        const item = getItem(drop.itemId);
        if (!item) continue;
        droppedItems.push({ ...item });
        combatant.droppedItemIds.push(drop.itemId);
      }
    }

    const rewards = resolveBattleRewards(this.encounter, this.battleHooks, this.difficultyRules);
    const battleResult = this.reportBattleResult(
      "victory",
      rewards,
      this.combatants.flatMap((combatant) => combatant.droppedItemIds),
    );
    const distribution = distributePartyVictory(this.player, battleResult);
    this.addLog(
      `Party gained ${rewards.xp} XP and ${rewards.gold} gold!`,
    );
    for (const combatantId of distribution.penalizedIds) {
      const combatant = getCombatantById(this.partyCombatants, combatantId);
      if (combatant) {
        this.addLog(`${combatant.label} was knocked out and lost current-level XP.`);
      }
    }

    for (const item of droppedItems) {
      this.player.inventory.push(item);
      discoverCraftingRecipes(this.player, {
        type: "item",
        itemId: item.id,
      });
      this.addLog(`🌟 Found: ${item.name}!`);
    }
    for (const combatant of this.combatants) {
      if (combatant.monster.isBoss && !this.encounter.exhibition) {
        this.defeatedBosses.add(combatant.monster.id);
      }
    }
    const questResult = recordMonsterDefeats(
      this.player,
      this.defeatedBosses,
      this.encounter.exhibition ? [] : this.combatants.map((combatant) => combatant.monster.id),
    );
    this.questUpdates = questResult.updates;
    if (!this.encounter.exhibition) recordGroupDefeats(this.codex, this.combatants);
    const codexUnlocks = replayCodexUnlocks(this.codex, this.player);
    reconcileAchievements({
      player: this.player,
      defeatedBosses: this.defeatedBosses,
      codex: this.codex,
    }, {
      sourceId: this.achievementBattleSourceId,
    });
    queueCutscenes(
      this.player.progression,
      collectNewlyTriggeredCutsceneIds(
        cutsceneSnapshot,
        captureCutsceneTriggerSnapshot(this.player, this.defeatedBosses),
      ),
    );
    this.clearBattleActorEffects();
    saveGame(
      this.player,
      this.defeatedBosses,
      this.codex,
      this.player.appearanceId,
      this.timeStep,
      this.weatherState,
    );
    if (questResult.changed) {
      this.addLog("Quest progress recorded.");
    }
    this.codexDiscovery.show([
      ...codexUnlocks.entries,
      ...this.battleHookCodexEntries,
    ]);
    if (audioEngine.initialized) {
      audioEngine.playVictoryJingle();
    }
    this.battlePresentation.presentVictory(
      this.partyCombatants
        .filter(isCombatantActive)
        .map((combatant) => combatant.id),
    );
    this.updatePlayerStats();
    this.time.delayedCall(2500, () => this.returnToOverworld());
  }

  private reportBattleResult(
    outcome: BattleOutcome,
    rewards: BattleReward = { xp: 0, gold: 0 },
    droppedItemIds: string[] = [],
  ): ReturnType<typeof createBattleResult> {
    const result = createBattleResult(
      outcome,
      this.partyCombatants,
      this.combatants,
      rewards,
      droppedItemIds,
    );
    if (!this.battleResultReported) {
      this.battleResultReported = true;
      recordAchievementEvent(this.player, {
        type: "battleResolved",
        sourceId: this.achievementBattleSourceId,
        outcome,
        oneHitDefeats: this.oneHitDefeatIds.size,
        debug: this.achievementBattleDebug,
      });
      const feedback = this.battleHooks?.onBattleResolved?.(result);
      for (const message of feedback?.messages ?? []) {
        this.addLog(message);
      }
      this.battleHookCodexEntries.push(...(feedback?.codexEntries ?? []));
      this.clearBattleActorEffects();
    }
    return result;
  }

  private handleDefeat(): void {
    if (this.defeatResult) return;
    const result = this.reportBattleResult("defeat");
    this.defeatResult = applyPartyDefeat(
      this.player,
      result.knockedOutPartyIds,
    );
    reconcileAchievements({
      player: this.player,
      defeatedBosses: this.defeatedBosses,
      codex: this.codex,
    }, {
      sourceId: this.achievementBattleSourceId,
    });
    this.clearBattleActorEffects();
    saveGame(
      this.player,
      this.defeatedBosses,
      this.codex,
      this.player.appearanceId,
      this.timeStep,
      this.weatherState,
    );
    this.returnToDefeatResult();
  }

  /**
   * Keep authoritative AC evidence immediate; visible dice arithmetic is revealed after settling.
   * Crits (nat 20) and fumbles (nat 1) don't reveal AC info.
   */
  private recordPlayerAttackEvidence(
    naturalRoll: number | undefined,
    total: number,
    hit: boolean,
    targetIndex: number = this.selectedTargetIndex,
    effectiveTargetAC?: number,
  ): void {
    if (naturalRoll === undefined || naturalRoll === 20 || naturalRoll === 1) return;
    const combatant = this.combatants[targetIndex];
    if (!combatant) return;

    // Track AC discovery
    const evidenceTotal = total - ((effectiveTargetAC ?? combatant.monster.ac) - combatant.monster.ac);
    if (hit) {
      combatant.acLowestHit = Math.min(combatant.acLowestHit, evidenceTotal);
    } else {
      combatant.acHighestMiss = Math.max(combatant.acHighestMiss, evidenceTotal);
    }

    if (
      !combatant.acDiscovered
      && combatant.acLowestHit === combatant.acHighestMiss + 1
    ) {
      combatant.acDiscovered = true;
      // Also update the bestiary immediately
      discoverAC(this.codex, combatant.monster.id);
      this.addLog(`🔍 You deduce ${combatant.label}'s AC is ${combatant.acLowestHit}!`);
    }

  }

  private handleError(context: string, err: unknown): void {
    const msg = err instanceof Error ? err.message : String(err);
    debugLog(`BattleScene.${context}`, err);
    debugPanelLog(`ERROR in ${context}: ${msg}`);
    this.addLog(`⚠ Something went wrong (${context})`);
  }

  private applyDayNightTint(): void {
    applyBattleActorTint(
      this.biome,
      this.timeStep,
      [
        ...this.monsterSprites,
        this.playerSprite,
        ...this.partyCombatants.flatMap((combatant) => {
          if (combatant.actorKind !== "companion") return [];
          const sprite = this.battlePartyRenderer.getSprite(combatant.id);
          return sprite ? [sprite] : [];
        }),
      ],
    );
  }

  private returnToOverworld(): void {
    if (this.isReturningToOverworld) return;
    this.startBattleHandoff(() => {
      const state = createSharedSceneState({
        player: this.player,
        defeatedBosses: this.defeatedBosses,
        codex: this.codex,
        timeStep: this.timeStep,
        weatherState: this.weatherState,
        savedSpecialNpcs: this.savedSpecialNpcs,
        codexDiscoveryIds: this.codexDiscoveryIds,
      });
      const cutsceneId = getNextPendingCutscene(this.player.progression);
      if (cutsceneId === CAMPAIGN_EPILOGUE_CUTSCENE_ID) {
        this.scene.start("EndingScene", {
          ...state,
          cutsceneId,
          replay: false,
          questUpdates: this.questUpdates,
        });
      } else if (cutsceneId) {
        this.scene.start("CutsceneScene", {
          ...state,
          cutsceneId,
          replay: false,
          questUpdates: this.questUpdates,
        });
      } else {
        this.scene.start("OverworldScene", {
          ...state,
          questUpdates: this.questUpdates,
        });
      }
    }, {
      duration: 500,
      label: "battle return",
    });
  }

  private returnToDefeatResult(): void {
    if (!this.defeatResult || this.isReturningToOverworld) return;
    const defeatResult = this.defeatResult;
    this.startBattleHandoff(() => {
      this.scene.start("DefeatScene", {
        ...createSharedSceneState({
          player: this.player,
          defeatedBosses: this.defeatedBosses,
          codex: this.codex,
          timeStep: this.timeStep,
          weatherState: this.weatherState,
          savedSpecialNpcs: this.savedSpecialNpcs,
          codexDiscoveryIds: this.codexDiscoveryIds,
        }),
        encounterName: this.encounter.name,
        encounterType: this.combatants.some(
          (combatant) => combatant.monster.isBoss,
        )
          ? "boss"
          : "random",
        defeatResult,
      });
    }, {
      duration: 500,
      red: 24,
      green: 0,
      blue: 8,
      label: "battle defeat result",
    });
  }

  private startBattleHandoff(
    startScene: () => void,
    options: {
      duration: number;
      red?: number;
      green?: number;
      blue?: number;
      label: string;
    },
  ): void {
    if (this.isReturningToOverworld) return;
    const queued = this.sceneTransitions.startWithFade(startScene, options);
    if (!queued) return;
    this.isReturningToOverworld = true;
    this.cleanupBattleTransientState();
  }

  private cleanupBattleTransientState(): void {
    this.battleTiming?.destroy();
    this.closeAllSubMenus();
    this.pendingTargetAction = null;
    this.battlePartyManager.clear();
    this.battlePartyRenderer.clear();
    this.battlePresentation?.cleanup();
    clearDicePresentation(this);
    this.battleLog?.destroy();
    this.battleCommands?.destroy();
    this.battleBackdrop?.stopDynamicEffects();
    this.input?.keyboard?.removeAllKeys(true, false);
    setDebugCommandHandler(null);
    this.clearBattleActorEffects();
  }

  private clearBattleActorEffects(): void {
    this.bodyTargetManager?.close();
    for (const combatant of this.partyCombatants) {
      clearAllEffects(combatant.effects);
    }
    for (const companion of this.player.party.companions) {
      clearAllEffects(companion.activeEffects);
    }
    for (const combatant of this.combatants) {
      clearAllEffects(combatant.effects);
    }
  }

  private get controlledTimingActorId(): string | null {
    if (this.isReturningToOverworld || this.battleResultReported) return null;
    if (this.phase === "playerTurn" && isCombatantActive(this.heroCombatant)) {
      return this.heroCombatant.id;
    }
    return this.phase === "monsterTurn" ? this.battlePartyManager?.manualActorId ?? null : null;
  }

  private acceptsBattleDecisionInput(): boolean {
    const availability = inputAvailability.get();
    return !this.isReturningToOverworld && !this.sceneTransitions.isPending
      && !this.battleLog?.isOpen && !this.battlePresentation?.isBusy
      && availability.pageVisible && availability.windowFocused && !availability.textEntryActive
      && (this.battleTiming?.acceptsInput() ?? true);
  }

  private get heroExecutionContext(): BattleActionExecutionContext {
    return {
      combatants: this.allCombatants, enemies: this.combatants, sources: this.partyActionSources,
      weatherPenalty: getWeatherAccuracyPenalty(this.weatherState.current),
      getEnemyDefenseBonus: (target) => getSynergyACBonus(
        this.encounter.synergy, this.combatants,
        this.combatants.findIndex((enemy) => enemy.id === target.id),
      ),
      onElementalInteraction: (targetId, interaction, element) => {
        const index = this.combatants.findIndex((enemy) => enemy.id === targetId);
        if (index >= 0) this.recordElementalDiscovery(interaction, element, index);
      },
    };
  }

  private handleTimedBattleTimeout(decision: Readonly<BattleTimedDecision>): boolean {
    const timing = this.battleTiming;
    if (!timing || this.controlledTimingActorId !== decision.actorId) return false;
    if (decision.actorId !== this.heroCombatant.id) {
      return this.battlePartyManager.timeout(timing.clock, decision.id);
    }
    const result = executeTimedBattleTimeout(
      timing.clock, decision.id, this.partyActionSources[0]!,
      this.playerEconomy, this.heroExecutionContext,
    );
    if (!result.claimed) return false;
    this.playerEconomy = result.economy;
    this.pendingTargetAction = null;
    this.bodyTargetManager?.close();
    this.closeAllSubMenus();
    this.addLog(result.executed
      ? `Time expired: ${result.message}`
      : `Time expired: ${result.message} Ending turn.`);
    if (result.action?.executed) this.presentResolvedBattleAction(result.action);
    this.updateMonsterDisplay();
    this.updatePlayerStats();
    this.finishPlayerTurn();
    return true;
  }

  private executeTimedHeroPlan(plan: BattleActionPlan): void {
    if (!this.acceptsBattleDecisionInput() || this.phase !== "playerTurn") return;
    const enemyIndex = this.combatants.findIndex((enemy) => plan.targetIds.includes(enemy.id));
    if (plan.kind === "attack") {
      if (enemyIndex >= 0) this.performPlayerAttack(enemyIndex, plan.descriptor.range, plan.bodyPartId);
    } else if (plan.kind === "spell" && plan.actionId) {
      this.performPlayerSpell(plan.actionId, [...plan.targetIds]);
    } else if (plan.kind === "ability" && plan.actionId) {
      const fallback = this.combatants.findIndex(isCombatantActive);
      const allies = this.partyCombatants.filter((actor) => plan.targetIds.includes(actor.id));
      if (fallback >= 0) {
        this.performPlayerAbility(
          plan.actionId, enemyIndex >= 0 ? enemyIndex : fallback, allies, plan.bodyPartId,
        );
      }
    } else if (plan.kind === "defend") {
      this.doDefend();
    } else if (plan.kind === "item") {
      const transition = consumeBattleActionEconomy(this.playerEconomy, plan);
      if (!transition.valid) {
        this.addLog(transition.message);
        return;
      }
      const result = executeValidatedBattleAction(
        this.partyActionSources[0]!, plan, this.heroExecutionContext,
      );
      this.addLog(result.message);
      if (!result.executed) return;
      this.playerEconomy = transition.state;
      this.presentResolvedBattleAction(result);
      this.updatePlayerStats();
      this.battlePartyRenderer.update(this.partyCombatants, this.partyActionSources);
      if (plan.descriptor.cost === "action") this.finishPlayerTurn();
      else this.addLog("(Bonus action - you can still act this turn)");
    } else {
      this.handleError("executeTimedHeroPlan", new Error("Validated hero action is unavailable."));
    }
  }

  private registerBattlePresentationActors(): void {
    this.registerPartyPresentationActor(this.heroCombatant);

    for (const [index, combatant] of this.combatants.entries()) {
      const sprite = this.monsterSprites[index];
      if (!sprite) continue;
      sprite.setData("presentationActorId", combatant.id);
      this.battlePresentation.registerActor({
        id: combatant.id,
        role: combatant.monster.isBoss ? "boss" : "monster",
        sprite,
        groundShadow: this.monsterShadows[index],
        textureFamily: resolveMonsterTextureFamily(
          combatant.monster,
          (textureKey) => this.textures.exists(textureKey),
        ),
      });
    }

    for (const combatant of this.partyCombatants) {
      if (combatant.actorKind !== "companion") continue;
      this.registerPartyPresentationActor(combatant);
    }
  }

  private registerPartyPresentationActor(combatant: PartyCombatant): void {
    const hero = combatant.actorKind === "hero";
    const sprite = hero ? this.playerSprite : this.battlePartyRenderer.getSprite(combatant.id);
    const key = hero ? this.heroTextureLease?.key : this.battlePartyRenderer.getTextureKey(combatant.id);
    if (!sprite || !key || this.partyPresentationKeys.get(combatant.id) === key) return;
    this.partyPresentationKeys.set(combatant.id, key);
    sprite.setData("presentationActorId", combatant.id);
    this.battlePresentation.registerActor({
      id: combatant.id, role: hero ? "hero" : "companion", sprite,
      ...(hero && this.heroShadow ? { grounded: true, groundShadow: this.heroShadow } : {}),
      textureFamily: createActorTextureFamily({
        id: `${combatant.actorKind}.${combatant.sourceId}`, role: hero ? "hero" : "companion",
        fallbackTextureKey: key, framePrefix: key,
      }),
    });
  }

  private presentResolvedBattleAction(result: ResolvedBattleAction): void {
    if (this.playerSprite) {
      this.battlePartyRenderer.update(this.partyCombatants, this.partyActionSources);
      for (const combatant of this.partyCombatants) this.registerPartyPresentationActor(combatant);
    }
    this.battleDice.presentResolvedAction(result, this.allCombatants);
    for (const targetResult of result.targets) {
      if (targetResult.hpBefore === undefined) {
        continue;
      }
      const target = this.combatants.find(
        (combatant) => combatant.id === targetResult.targetId,
      );
      if (
        target
        && isOneHitDefeat(
          targetResult.hpBefore,
          target.monster.hp,
          targetResult.damage,
        )
      ) {
        this.oneHitDefeatIds.add(target.id);
      }
    }
    this.battlePresentation.presentAction({
      actorId: result.plan.actorId,
      kind: result.plan.kind,
      ...this.describeResolvedEffect(result),
      successful: result.executed,
      ranged: result.plan.descriptor.range === "ranged",
      element: result.plan.kind === "spell" ? getSpell(result.plan.actionId ?? "")?.element
        : result.plan.kind === "ability" ? getAbility(result.plan.actionId ?? "")?.element : undefined,
      targets: result.targets,
    });
  }

  private describeResolvedEffect({ plan }: ResolvedBattleAction): Pick<BattleActionPresentation, "effect" | "title"> {
    const id = plan.actionId ?? "";
    if (plan.kind === "spell") return { effect: { type: "spell", id }, title: getSpell(id)?.name };
    if (plan.kind === "ability") return { effect: { type: "ability", id }, title: getAbility(id)?.name };
    if (plan.kind !== "attack") return {};
    const state = this.partyActionSources.find((source) => source.combatant.id === plan.actorId)?.state;
    return state ? { effect: { type: "weapon", id: getActiveWeaponSprite(state.appearanceId, state.equippedWeapon) } } : {};
  }

  private applyPartyDamageToEnemy(
    combatantIndex: number,
    damage: number,
  ): number {
    const combatant = this.combatants[combatantIndex];
    if (!combatant) {
      throw new Error(`[BattleScene] Missing combatant ${combatantIndex}`);
    }
    const hpBefore = combatant.currentHp;
    if (isOneHitDefeat(hpBefore, combatant.monster.hp, damage)) {
      this.oneHitDefeatIds.add(combatant.id);
    }
    this.setCombatantHp(combatantIndex, hpBefore - damage);
    return hpBefore - combatant.currentHp;
  }

  private recordElementalDiscovery(
    interaction: ElementalInteraction | undefined,
    element: Element | undefined,
    targetIndex: number = this.selectedTargetIndex,
  ): void {
    if (!interaction || !element) return;
    const combatant = this.combatants[targetIndex];
    if (!combatant) return;
    combatant.elementalDiscoveries.add(element);
    discoverElement(this.codex, combatant.monster.id, element);
  }

  private recordPhysicalDiscovery(
    result: Pick<CombatResult, "physicalLabel" | "physicalType" | "bodyPartId">,
    targetIndex: number,
  ): void {
    if (!result.physicalLabel || !result.physicalType) return;
    const combatant = this.combatants[targetIndex];
    if (!combatant) return;
    const discovery = { damageType: result.physicalType, bodyPartId: result.bodyPartId };
    if (!combatant.physicalDiscoveries.some((entry) =>
      entry.damageType === discovery.damageType && entry.bodyPartId === discovery.bodyPartId
    )) combatant.physicalDiscoveries.push(discovery);
    discoverPhysical(this.codex, combatant.monster, discovery);
  }
}
