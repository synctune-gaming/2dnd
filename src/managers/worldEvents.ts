import * as Phaser from "phaser";
import { presentSkillDiceResult, resetDicePresentation } from "./dicePresentation";
import { debugPanelLog } from "../config";
import {
  getWorldEventDefinition,
  WORLD_EVENT_DEFINITIONS,
  type WorldEventChoiceDefinition,
} from "../data/worldEvents";
import {
  forceWorldEvent,
  getPendingWorldEventEncounter,
  prepareWorldEventBattle,
  resetWorldEventState,
  resolveWorldEventBattle,
  resolveWorldEventChoice,
  rollWorldEvent,
  type WorldEventContext,
} from "../systems/worldEvents";
import {
  isWorldEventMarkedDebug,
  markNextBattleAsDebug,
  markWorldEventAsDebug,
} from "../systems/achievements";
import type { CodexData, CodexUnlockResult } from "../systems/codex";
import type { BattleResolutionHooks } from "../systems/groupCombat";
import type { MonsterEncounter } from "../data/monsterGroups";
import type { PlayerState } from "../systems/player";
import type { QuestUpdate } from "../systems/quests";
import type { Terrain } from "../data/mapTypes";
import type { SocialMutationResult } from "../systems/reputation";
import { ChoicePanel } from "./choicePanel";

export interface WorldEventManagerCallbacks {
  autoSave(): void;
  updateHUD(): void;
  showMessage(message: string, color?: string): void;
  handleQuestUpdates(updates: readonly QuestUpdate[]): void;
  showCodexUnlocks(result: CodexUnlockResult): void;
  handleSocialEffects(effects: readonly SocialMutationResult[]): void;
  startBattle(
    encounter: MonsterEncounter,
    terrain: Terrain,
    hooks: BattleResolutionHooks,
    immediate: boolean,
  ): void;
}

export class WorldEventManager {
  private player: PlayerState | null = null;
  private codex: CodexData | null = null;
  private defeatedBosses: ReadonlySet<string> = new Set();
  private terrain: Terrain | null = null;
  private readonly panel: ChoicePanel;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly callbacks: WorldEventManagerCallbacks,
  ) {
    this.panel = new ChoicePanel(scene, (choiceId) => this.choose(choiceId));
  }

  isOpen(): boolean {
    return this.panel.isOpen();
  }

  getDebugState(): string {
    const pending = this.player?.progression.worldEvents.pending;
    return pending
      ? ` [WORLD_EVENT:${pending.eventId}] [WORLD_EVENT_PHASE:${pending.phase}]`
        + (pending.phase === "choice"
          ? ` [WORLD_EVENT_SELECTION:${this.panel.selection + 1}/${this.getChoices().length}]`
          : "")
      : "";
  }

  checkAfterStep(
    player: PlayerState,
    codex: CodexData,
    defeatedBosses: ReadonlySet<string>,
    context: WorldEventContext,
  ): boolean {
    const result = rollWorldEvent(player.progression.worldEvents, context);
    if (!result.triggered) return false;
    this.callbacks.autoSave();
    this.open(player, codex, defeatedBosses, context.location.terrain);
    debugPanelLog(
      `[EVENT] ${result.pending?.eventId ?? "unknown"} triggered `
      + `(${(result.chance * 100).toFixed(1)}% chance)`,
      true,
    );
    return true;
  }

  resumePending(
    player: PlayerState,
    codex: CodexData,
    defeatedBosses: ReadonlySet<string>,
  ): boolean {
    const pending = player.progression.worldEvents.pending;
    if (!pending) return false;
    this.player = player;
    this.codex = codex;
    this.defeatedBosses = defeatedBosses;
    this.terrain = pending.location.terrain;
    if (pending.phase === "battle") {
      this.startPreparedBattle();
    } else {
      this.open(player, codex, defeatedBosses, pending.location.terrain);
    }
    return true;
  }

  force(
    player: PlayerState,
    codex: CodexData,
    defeatedBosses: ReadonlySet<string>,
    eventId: string,
    context: WorldEventContext,
    debug = false,
  ): void {
    const pending = forceWorldEvent(
      player.progression.worldEvents,
      eventId,
      context,
    );
    if (debug) markWorldEventAsDebug(player, pending.instanceId);
    this.callbacks.autoSave();
    this.open(player, codex, defeatedBosses, context.location.terrain);
  }

  reset(player: PlayerState, seed?: number): void {
    this.close();
    resetWorldEventState(player, seed);
    this.callbacks.autoSave();
  }

  list(): readonly string[] {
    return WORLD_EVENT_DEFINITIONS.map((event) =>
      `${event.id} (${event.family}, weight ${event.weight})`
    );
  }

  update(): boolean {
    return this.panel.update();
  }

  close(): void {
    resetDicePresentation(this.scene);
    this.panel.close();
  }

  clear(): void {
    this.close();
    this.player = null;
    this.codex = null;
    this.terrain = null;
    this.defeatedBosses = new Set();
  }

  private open(
    player: PlayerState,
    codex: CodexData,
    defeatedBosses: ReadonlySet<string>,
    terrain: Terrain,
  ): void {
    resetDicePresentation(this.scene);
    this.player = player;
    this.codex = codex;
    this.defeatedBosses = defeatedBosses;
    this.terrain = terrain;
    this.render();
  }

  private getChoices(): readonly WorldEventChoiceDefinition[] {
    const eventId = this.player?.progression.worldEvents.pending?.eventId;
    return eventId ? getWorldEventDefinition(eventId)?.choices ?? [] : [];
  }

  private choose(choiceId: string): void {
    const player = this.player;
    const codex = this.codex;
    const choice = this.getChoices().find((entry) => entry.id === choiceId);
    if (!player || !codex || !choice) return;
    if (choice.type === "battle") {
      prepareWorldEventBattle(player, choice.id);
      this.close();
      this.callbacks.autoSave();
      this.startPreparedBattle();
      return;
    }

    const resolution = resolveWorldEventChoice(
      player,
      codex,
      this.defeatedBosses,
      choice.id,
    );
    this.close();
    if (resolution.resolved) {
      if (resolution.skillCheck) {
        presentSkillDiceResult(this.scene, resolution.skillCheck, choice.label);
      }
      debugPanelLog(
        `[EVENT] ${choice.id}: ${resolution.summary}`,
        true,
      );
      this.callbacks.handleQuestUpdates(resolution.questUpdates);
      this.callbacks.showCodexUnlocks(resolution.codexUnlocks);
      this.callbacks.handleSocialEffects(resolution.socialEffects);
      this.callbacks.updateHUD();
      this.callbacks.showMessage([
        resolution.summary,
        ...resolution.devotionEffects.filter((effect) => effect.delta !== 0)
          .map((effect) => effect.message),
      ].join(" "), "#f7c948");
      this.callbacks.autoSave();
    }
  }

  private startPreparedBattle(): void {
    const player = this.player;
    const codex = this.codex;
    const terrain = this.terrain;
    if (!player || !codex || terrain === null) return;
    const pending = player.progression.worldEvents.pending;
    if (pending && isWorldEventMarkedDebug(player, pending.instanceId)) {
      markNextBattleAsDebug(player);
    }
    const encounter = getPendingWorldEventEncounter(player);
    this.callbacks.startBattle(
      encounter,
      terrain,
      {
        onBattleResolved: (result) => {
          const resolution = resolveWorldEventBattle(
            player,
            codex,
            this.defeatedBosses,
            result.outcome,
          );
          debugPanelLog(
            `[EVENT] battle ${result.outcome}: ${resolution.summary}`,
            true,
          );
          return {
            messages: [
              ...resolution.socialEffects
                .filter((effect) => effect.changed)
                .map((effect) => `Social: ${effect.summary}`),
              ...resolution.devotionEffects.filter((effect) => effect.delta !== 0)
                .map((effect) => effect.message),
            ],
            codexEntries: resolution.codexUnlocks.entries,
          };
        },
      },
      true,
    );
  }

  private render(): void {
    const pending = this.player?.progression.worldEvents.pending;
    const event = pending
      ? getWorldEventDefinition(pending.eventId)
      : undefined;
    if (!event || pending?.phase !== "choice") return;
    this.panel.open({
      layoutId: "world-event",
      kicker: `[${event.family.toUpperCase()} EVENT]`,
      title: event.title,
      prompt: event.prompt,
      choices: event.choices,
      escapeLabel: "selects the safe exit",
    });
  }
}
