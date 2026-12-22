import type { PlayerState } from "./player";

/** Initiative malus added by each successful escape, stacking until reset. */
export const ESCAPE_INITIATIVE_MALUS_STEP = 1;
export const MAX_ESCAPE_INITIATIVE_MALUS = 6;

const INITIATIVE_ESCAPE_BASELINE = 10;
const INITIATIVE_ESCAPE_DIVISOR = 4;
const MIN_INITIATIVE_ESCAPE_BONUS = -2;
const MAX_INITIATIVE_ESCAPE_BONUS = 4;

export interface EscapeRules {
  readonly isBoss?: boolean;
}

export interface EscapeEncounter {
  readonly noEscape?: boolean;
  readonly members: ReadonlyArray<{ readonly monster: EscapeRules }>;
}

/** Bosses and encounters flagged `noEscape` cannot be fled from. */
export function isEncounterEscapable(encounter: EscapeEncounter): boolean {
  if (encounter.noEscape) return false;
  return !encounter.members.some((member) => member.monster.isBoss);
}

/** Flee bonus from the hero's rolled initiative: acting early makes slipping away easier. */
export function getInitiativeEscapeBonus(heroInitiative: number): number {
  const raw = Math.floor(
    (heroInitiative - INITIATIVE_ESCAPE_BASELINE) / INITIATIVE_ESCAPE_DIVISOR,
  );
  return Math.max(MIN_INITIATIVE_ESCAPE_BONUS, Math.min(MAX_INITIATIVE_ESCAPE_BONUS, raw));
}

/** Current stacked malus (>= 0) subtracted from party initiative in the next battle. */
export function getEscapeInitiativeMalus(player: Pick<PlayerState, "escapePenalty">): number {
  const value = player.escapePenalty;
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(MAX_ESCAPE_INITIATIVE_MALUS, Math.floor(value));
}

/** Record a successful escape; consecutive escapes keep adding up. Returns the new malus. */
export function registerEscape(player: Pick<PlayerState, "escapePenalty">): number {
  player.escapePenalty = Math.min(
    MAX_ESCAPE_INITIATIVE_MALUS,
    getEscapeInitiativeMalus(player) + ESCAPE_INITIATIVE_MALUS_STEP,
  );
  return player.escapePenalty;
}

/** Cleared by a won battle, resting, or entering a city. */
export function resetEscapePenalty(player: Pick<PlayerState, "escapePenalty">): void {
  player.escapePenalty = 0;
}
