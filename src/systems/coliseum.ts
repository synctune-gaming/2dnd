import {
  COLISEUM_CUPS, COLISEUM_CUP_IDS, COLISEUM_GROUP_ROUNDS, COLISEUM_MAX_TIER, COLISEUM_RECOVERY, COLISEUM_ROUNDS,
  ETERNAL_CUP, getColiseumCup, getColiseumPosition, type ColiseumCupId, type ColiseumLeagueId,
} from "../data/coliseum";
import { getItem } from "../data/items";
import { getMonster, type Monster } from "../data/monsters";
import type { MonsterEncounter } from "../data/monsterGroups";
import { COLISEUM_CHUNK_INDEX, COLISEUM_CITY_ID } from "../data/themedCities";
import type { BattleOutcome } from "./groupCombat";
import type { PlayerPosition, PlayerState } from "./player";

export interface ColiseumRun {
  readonly leagueId: ColiseumLeagueId;
  /** Zero-based round about to be fought. */
  readonly round: number;
  /** Zero for a named cup; the endless league counts from one. */
  readonly tier: number;
}

export interface ColiseumState {
  readonly wonCupIds: readonly ColiseumCupId[];
  readonly eternalTier: number;
  readonly active: ColiseumRun | null;
}

export interface ColiseumLeague {
  readonly id: ColiseumLeagueId;
  readonly name: string;
  readonly tier: number;
  readonly entryFee: number;
  readonly purse: number;
  readonly prizeGold: number;
  /** Trophies are awarded once; a repeat win pays gold only. */
  readonly prizeItemId: string | undefined;
  readonly won: boolean;
  readonly unlocked: boolean;
  readonly recommendedLevel: number;
}

const REPEAT_PRIZE_SHARE = 0.25;

export function createColiseumState(): ColiseumState {
  return { wonCupIds: [], eternalTier: 0, active: null };
}

function isCupUnlocked(state: ColiseumState, id: ColiseumCupId): boolean {
  return COLISEUM_CUP_IDS.indexOf(id) <= state.wonCupIds.length;
}

function isEternalUnlocked(state: ColiseumState): boolean {
  return state.wonCupIds.length === COLISEUM_CUP_IDS.length;
}

export function getColiseumLeague(state: ColiseumState, id: ColiseumLeagueId, tier?: number): ColiseumLeague {
  if (id === "eternal") {
    const level = tier ?? Math.min(COLISEUM_MAX_TIER, state.eternalTier + 1);
    return {
      id, tier: level, name: `${ETERNAL_CUP.name} ${level}`, entryFee: ETERNAL_CUP.entryFee,
      purse: ETERNAL_CUP.purse + level * 10, prizeGold: ETERNAL_CUP.prizeGold + level * 250,
      prizeItemId: ETERNAL_CUP.prizeItemId, won: state.eternalTier >= level, unlocked: isEternalUnlocked(state),
      recommendedLevel: 16 + level,
    };
  }
  const cup = getColiseumCup(id);
  const won = state.wonCupIds.includes(id);
  return {
    id, tier: 0, name: cup.name, entryFee: cup.entryFee, purse: cup.purse,
    prizeGold: won ? Math.floor(cup.prizeGold * REPEAT_PRIZE_SHARE) : cup.prizeGold,
    prizeItemId: won ? undefined : cup.prizeItemId, won, unlocked: isCupUnlocked(state, id),
    recommendedLevel: cup.recommendedLevel,
  };
}

/** Every cup, plus the endless league once it is open. */
export function getColiseumLeagues(state: ColiseumState): readonly ColiseumLeague[] {
  const cups = COLISEUM_CUP_IDS.map((id) => getColiseumLeague(state, id));
  return isEternalUnlocked(state) ? [...cups, getColiseumLeague(state, "eternal")] : cups;
}

export function isAtColiseum(position: PlayerPosition): boolean {
  return position.inCity && position.cityId === COLISEUM_CITY_ID && position.cityChunkIndex === COLISEUM_CHUNK_INDEX;
}

export function enterColiseum(
  player: PlayerState, id: ColiseumLeagueId,
): { readonly ok: true; readonly league: ColiseumLeague } | { readonly ok: false; readonly reason: string } {
  const state = player.progression.coliseum;
  const league = getColiseumLeague(state, id);
  if (!isAtColiseum(player.position)) return { ok: false, reason: "The coliseum is in Colossea." };
  if (state.active) return { ok: false, reason: "Finish your current cup first." };
  if (!league.unlocked) return { ok: false, reason: "Win the previous cup to enter this league." };
  if (player.gold < league.entryFee) return { ok: false, reason: `The entry fee is ${league.entryFee} gold.` };
  player.gold -= league.entryFee;
  player.progression.coliseum = { ...state, active: { leagueId: id, round: 0, tier: league.tier } };
  return { ok: true, league };
}

/** Leaving between rounds keeps the purses already won. */
export function withdrawFromColiseum(player: PlayerState): void {
  player.progression.coliseum = { ...player.progression.coliseum, active: null };
}

function conjure(monsterId: string, tier: number, changes: Partial<Monster> = {}, hpScale = 1): Monster {
  const monster = getMonster(monsterId);
  if (!monster) throw new Error(`[coliseum] Unknown combatant ${monsterId}.`);
  return {
    ...monster, ...changes, drops: [],
    hp: Math.round(monster.hp * hpScale * (1 + tier * 0.12)),
    attackBonus: monster.attackBonus + Math.min(10, Math.floor(tier / 2)),
    ac: monster.ac + Math.min(4, Math.floor(tier / 4)),
  };
}

/** The same run always meets the same opponents, so reloading cannot reroll a round. */
export function createColiseumEncounter(run: ColiseumRun): MonsterEncounter {
  if (run.round < 0 || run.round >= COLISEUM_ROUNDS) throw new Error(`[coliseum] Round ${run.round} does not exist.`);
  const eternal = run.leagueId === "eternal";
  const boss = run.round === COLISEUM_GROUP_ROUNDS;
  const cup = run.leagueId === "eternal"
    ? COLISEUM_CUPS[boss ? (run.tier - 1) % COLISEUM_CUPS.length : COLISEUM_CUPS.length - 1 - (run.tier + run.round) % 2]!
    : getColiseumCup(run.leagueId);
  const label = `Round ${run.round + 1} of ${COLISEUM_ROUNDS}`;
  const id = `coliseum:${run.leagueId}:${run.tier}:${run.round}`;
  if (boss) {
    const { monsterId, name, hpScale } = cup.champion;
    /** Low-league champions return hardened, so an endless boss is never the easiest fight of its run. */
    const base = getMonster(monsterId);
    if (!base) throw new Error(`[coliseum] Unknown champion ${monsterId}.`);
    const scale = eternal ? Math.max(hpScale, 230 / base.hp) : hpScale;
    return {
      id, name, isGroup: false, noEscape: true, exhibition: true,
      members: [{ monster: conjure(monsterId, run.tier, { name }, scale), position: "front" }],
    };
  }
  const members = cup.rounds[(run.round + run.tier) % cup.rounds.length]!;
  return {
    id, name: label, isGroup: members.length > 1, noEscape: true, exhibition: true,
    members: members.map((monsterId, index) => ({
      monster: conjure(monsterId, run.tier), position: getColiseumPosition(index),
    })),
  };
}

function recoverParty(player: PlayerState): void {
  for (const actor of [player, ...player.party.companions]) {
    actor.hp = Math.min(actor.maxHp, Math.max(0, actor.hp) + Math.ceil(actor.maxHp * COLISEUM_RECOVERY));
    actor.mp = Math.min(actor.maxMp, actor.mp + Math.ceil(actor.maxMp * COLISEUM_RECOVERY));
  }
}

/** Advance, crown or end the active run from one battle result. */
export function settleColiseumBattle(player: PlayerState, outcome: BattleOutcome): readonly string[] {
  const state = player.progression.coliseum;
  const run = state.active;
  if (!run) return [];
  const league = getColiseumLeague(state, run.leagueId, run.tier);
  if (outcome !== "victory") {
    withdrawFromColiseum(player);
    return [`Your run at the ${league.name} is over.`];
  }
  recoverParty(player);
  if (run.round < COLISEUM_GROUP_ROUNDS) {
    player.progression.coliseum = { ...state, active: { ...run, round: run.round + 1 } };
    return [`${league.name}: round ${run.round + 1} of ${COLISEUM_ROUNDS} won. The healers see to your wounds.`];
  }
  const item = league.prizeItemId ? getItem(league.prizeItemId) : undefined;
  if (league.prizeItemId && !item) throw new Error(`[coliseum] ${league.name} awards an unknown item.`);
  player.gold += league.prizeGold;
  if (item) player.inventory.push({ ...item });
  player.progression.coliseum = run.leagueId === "eternal"
    ? { ...state, active: null, eternalTier: Math.max(state.eternalTier, run.tier) }
    : { ...state, active: null, wonCupIds: league.won ? state.wonCupIds : [...state.wonCupIds, run.leagueId] };
  return [`You win the ${league.name}! Prize: ${league.prizeGold} gold${item ? ` and the ${item.name}` : ""}.`];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function integerIn(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= minimum && value <= maximum;
}

/** Cups are won in order, so only an unbroken prefix, and runs it allows, can be real. */
export function normalizeColiseumState(value: unknown, position: PlayerPosition): ColiseumState {
  if (!isRecord(value)) return createColiseumState();
  const claimed = Array.isArray(value["wonCupIds"]) ? value["wonCupIds"] : [];
  const missing = COLISEUM_CUP_IDS.findIndex((id) => !claimed.includes(id));
  const wonCupIds = missing < 0 ? [...COLISEUM_CUP_IDS] : COLISEUM_CUP_IDS.slice(0, missing);
  const rawTier = value["eternalTier"];
  const state: ColiseumState = {
    wonCupIds, active: null,
    eternalTier: missing < 0 && integerIn(rawTier, 0, COLISEUM_MAX_TIER) ? rawTier : 0,
  };
  const run = value["active"];
  if (!isRecord(run) || !isAtColiseum(position) || !integerIn(run["round"], 0, COLISEUM_GROUP_ROUNDS)) return state;
  const leagueId = ([...COLISEUM_CUP_IDS, "eternal"] as const).find((id) => id === run["leagueId"]);
  if (!leagueId || !getColiseumLeague(state, leagueId).unlocked) return state;
  const tier = leagueId === "eternal" ? Math.min(COLISEUM_MAX_TIER, state.eternalTier + 1) : 0;
  return { ...state, active: { leagueId, round: run["round"], tier } };
}
