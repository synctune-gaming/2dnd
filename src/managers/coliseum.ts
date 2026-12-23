import * as Phaser from "phaser";
import { debugPanelLog } from "../config";
import { COLISEUM_GROUP_ROUNDS, COLISEUM_ROUNDS, type ColiseumLeagueId } from "../data/coliseum";
import { getItem } from "../data/items";
import { Terrain } from "../data/mapTypes";
import type { MonsterEncounter } from "../data/monsterGroups";
import {
  createColiseumEncounter, enterColiseum, getColiseumLeague, getColiseumLeagues, isAtColiseum,
  settleColiseumBattle, withdrawFromColiseum, type ColiseumLeague,
} from "../systems/coliseum";
import type { BattleResolutionHooks } from "../systems/groupCombat";
import type { PlayerState } from "../systems/player";
import { ChoicePanel, type PanelChoice } from "./choicePanel";

export interface ColiseumManagerCallbacks {
  autoSave(): void;
  updateHUD(): void;
  showMessage(message: string, color?: string): void;
  startBattle(encounter: MonsterEncounter, terrain: Terrain, hooks: BattleResolutionHooks): void;
}

function describeLeague(league: ColiseumLeague): PanelChoice {
  const item = league.prizeItemId ? getItem(league.prizeItemId)?.name : undefined;
  const prize = `${league.prizeGold}g${item ? ` + ${item}` : ""}`;
  return {
    id: league.id,
    label: `${league.name}${league.won ? "  [WON]" : league.unlocked ? "" : "  [LOCKED]"}`,
    detail: `Level ${league.recommendedLevel}+ | Entry ${league.entryFee}g | Prize ${prize}`,
    disabled: !league.unlocked,
  };
}

/** Cup desk at the arena gate, and the decision between two rounds of a run. */
export class ColiseumManager {
  private readonly panel: ChoicePanel;
  private player: PlayerState | null = null;

  constructor(scene: Phaser.Scene, private readonly callbacks: ColiseumManagerCallbacks) {
    this.panel = new ChoicePanel(scene, (choiceId) => this.choose(choiceId));
  }

  isOpen(): boolean {
    return this.panel.isOpen();
  }

  update(): boolean {
    return this.panel.update();
  }

  clear(): void {
    this.panel.close();
    this.player = null;
  }

  getDebugState(player: PlayerState): string {
    const { active, wonCupIds, eternalTier } = player.progression.coliseum;
    if (!active && wonCupIds.length === 0) return "";
    return ` [COLISEUM:${active ? `${active.leagueId}:${active.round + 1}` : "idle"}:${wonCupIds.length}:${eternalTier}]`;
  }

  open(player: PlayerState): void {
    this.player = player;
    const leagues = getColiseumLeagues(player.progression.coliseum);
    this.panel.open({
      layoutId: "coliseum",
      kicker: "[GRAND COLISEUM]",
      title: "Choose your cup",
      prompt: `${COLISEUM_GROUP_ROUNDS} rounds against groups, then the champion. Win a cup to open the next league. You carry ${player.gold} gold.`,
      choices: [
        ...leagues.filter((league) => league.unlocked).reverse(),
        ...leagues.filter((league) => !league.unlocked),
      ].map(describeLeague).concat({ id: "leave", label: "Leave", detail: "Come back when the crowd calls your name." }),
      escapeLabel: "leaves",
    });
  }

  /** Reopen the between-round decision after a battle or a reload. */
  resumePending(player: PlayerState): boolean {
    const run = player.progression.coliseum.active;
    if (!run) return false;
    if (!isAtColiseum(player.position)) {
      withdrawFromColiseum(player);
      this.callbacks.autoSave();
      return false;
    }
    this.player = player;
    const league = getColiseumLeague(player.progression.coliseum, run.leagueId, run.tier);
    const encounter = createColiseumEncounter(run);
    const opponents = encounter.members.map(({ monster }) => monster.name).join(", ");
    const final = run.round === COLISEUM_GROUP_ROUNDS;
    this.panel.open({
      layoutId: "coliseum",
      kicker: `[${league.name.toUpperCase()}]`,
      title: final ? "The champion waits" : `Round ${run.round + 1} of ${COLISEUM_ROUNDS}`,
      prompt: `Next: ${opponents}.\nYou have ${player.hp}/${player.maxHp} HP and ${player.mp}/${player.maxMp} MP. Once the gate drops, nobody runs.`,
      choices: [
        { id: "fight", label: "Fight on", detail: `Winning this round pays ${league.purse} gold${final ? ` and the ${league.name}` : ""}.` },
        { id: "withdraw", label: "Withdraw", detail: "Keep your purses and end this run. The entry fee is not returned." },
      ],
      escapeLabel: "withdraws",
    });
    return true;
  }

  private choose(choiceId: string): void {
    const player = this.player;
    if (!player) return;
    if (choiceId === "leave") {
      this.panel.close();
      return;
    }
    if (choiceId === "fight") {
      this.panel.close();
      this.startRound(player);
      return;
    }
    if (choiceId === "withdraw") {
      withdrawFromColiseum(player);
      this.panel.close();
      this.callbacks.autoSave();
      this.callbacks.showMessage("You bow to the crowd and leave the sand.", "#ffe38a");
      return;
    }
    const entry = enterColiseum(player, choiceId as ColiseumLeagueId);
    if (!entry.ok) {
      this.callbacks.showMessage(entry.reason, "#ff8888");
      return;
    }
    debugPanelLog(`[COLISEUM] Entered ${entry.league.name}`, true);
    this.callbacks.updateHUD();
    this.callbacks.autoSave();
    this.resumePending(player);
  }

  private startRound(player: PlayerState): void {
    const { active } = player.progression.coliseum;
    if (!active) return;
    const { purse } = getColiseumLeague(player.progression.coliseum, active.leagueId, active.tier);
    this.callbacks.startBattle(createColiseumEncounter(active), Terrain.Sand, {
      adjustRewards: (rewards) => ({ xp: rewards.xp, gold: purse }),
      onBattleResolved: (result) => {
        debugPanelLog(`[COLISEUM] ${active.leagueId} round ${active.round + 1}: ${result.outcome}`, true);
        return { messages: settleColiseumBattle(player, result.outcome) };
      },
    });
  }
}
