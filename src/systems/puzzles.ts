import {
  FACING_NAMES, PUZZLES, getDungeonPuzzles, getPuzzle, type PuzzleDefinition, type PuzzleElement,
} from "../data/puzzles";
import { getItem } from "../data/items";
import type { PlayerPosition, PlayerState } from "./player";

export interface PuzzleState {
  /** Used element indexes for a sequence, or the current facing of every statue. */
  readonly progress: readonly number[];
  readonly solved: boolean;
}

export type PuzzleStates = Record<string, PuzzleState>;
export type PuzzleOutcome = "ignored" | "progress" | "reset" | "solved";

export type PuzzleTarget =
  | { readonly kind: "tablet"; readonly puzzle: PuzzleDefinition }
  | { readonly kind: "element"; readonly puzzle: PuzzleDefinition; readonly index: number; readonly element: PuzzleElement };

export function createPuzzleState(puzzle: PuzzleDefinition): PuzzleState {
  return { progress: puzzle.kind === "facing" ? puzzle.elements.map(() => 0) : [], solved: false };
}

export function getPuzzleState(states: Readonly<PuzzleStates>, puzzle: PuzzleDefinition): PuzzleState {
  return states[puzzle.id] ?? createPuzzleState(puzzle);
}

function matches(progress: readonly number[], solution: readonly number[]): boolean {
  return progress.length === solution.length && progress.every((value, index) => value === solution[index]);
}

/** Pure transition for using one element; a solved puzzle never changes again. */
export function usePuzzleElement(
  puzzle: PuzzleDefinition, state: PuzzleState, index: number,
): { readonly state: PuzzleState; readonly outcome: PuzzleOutcome } {
  if (!puzzle.elements[index]) throw new Error(`[puzzles] ${puzzle.id} has no element ${index}.`);
  if (state.solved) return { state, outcome: "ignored" };
  if (puzzle.kind === "facing") {
    const progress = state.progress.map((facing, at) => at === index ? (facing + 1) % FACING_NAMES.length : facing);
    const solved = matches(progress, puzzle.solution);
    return { state: { progress, solved }, outcome: solved ? "solved" : "progress" };
  }
  if (state.progress.includes(index)) return { state, outcome: "ignored" };
  const progress = [...state.progress, index];
  if (progress.some((value, at) => value !== puzzle.solution[at])) return { state: createPuzzleState(puzzle), outcome: "reset" };
  const solved = progress.length === puzzle.solution.length;
  return { state: { progress, solved }, outcome: solved ? "solved" : "progress" };
}

export function getPuzzlesAt(position: PlayerPosition): readonly PuzzleDefinition[] {
  if (position.inDungeon) return getDungeonPuzzles(position.dungeonId, position.dungeonLevel);
  if (!position.inCity) return [];
  return PUZZLES.filter(({ location }) => location.type === "city"
    && location.cityId === position.cityId && location.chunkIndex === position.cityChunkIndex);
}

/** The element or tablet the hero is standing beside. */
export function getPuzzleTarget(position: PlayerPosition): PuzzleTarget | undefined {
  const beside = (tile: { readonly x: number; readonly y: number }): boolean =>
    Math.abs(tile.x - position.x) + Math.abs(tile.y - position.y) === 1;
  for (const puzzle of getPuzzlesAt(position)) {
    if (beside(puzzle.tablet)) return { kind: "tablet", puzzle };
    if (puzzle.trigger !== "interact") continue;
    const index = puzzle.elements.findIndex(beside);
    if (index >= 0) return { kind: "element", puzzle, index, element: puzzle.elements[index]! };
  }
  return undefined;
}

export function getSteppedPuzzleElement(position: PlayerPosition): { readonly puzzle: PuzzleDefinition; readonly index: number } | undefined {
  for (const puzzle of getPuzzlesAt(position)) {
    if (puzzle.trigger !== "step") continue;
    const index = puzzle.elements.findIndex(({ x, y }) => x === position.x && y === position.y);
    if (index >= 0) return { puzzle, index };
  }
  return undefined;
}

/** A closed seal stops entry only, so no save or trapdoor can leave the hero shut inside. */
export function getBlockingSeal(
  position: PlayerPosition, states: Readonly<PuzzleStates>, x: number, y: number,
): PuzzleDefinition | undefined {
  return getPuzzlesAt(position).find((puzzle) => {
    const seal = puzzle.seal;
    return seal !== undefined && seal.x === x && seal.y === y && !getPuzzleState(states, puzzle).solved
      && !(seal.inside.x === position.x && seal.inside.y === position.y);
  });
}

/** Tiles a random trap may never occupy. */
export function isPuzzleFloor(dungeonId: string, level: number, x: number, y: number): boolean {
  return getDungeonPuzzles(dungeonId, level).some((puzzle) => (puzzle.seal?.x === x && puzzle.seal.y === y)
    || (puzzle.trigger === "step" && puzzle.elements.some((element) => element.x === x && element.y === y)));
}

/** Apply one use to the campaign and settle the reward exactly once, when the puzzle opens. */
export function applyPuzzleElement(
  player: PlayerState, puzzle: PuzzleDefinition, index: number,
): { readonly outcome: PuzzleOutcome; readonly state: PuzzleState; readonly message: string } {
  const { state, outcome } = usePuzzleElement(puzzle, getPuzzleState(player.progression.puzzles, puzzle), index);
  if (outcome === "ignored") return { outcome, state, message: "" };
  player.progression.puzzles[puzzle.id] = state;
  const label = puzzle.elements[index]!.label;
  if (outcome === "reset") return { outcome, state, message: puzzle.resetText };
  if (outcome === "progress") {
    return { outcome, state, message: puzzle.kind === "facing"
      ? `${label} now faces ${FACING_NAMES[state.progress[index]!]}.`
      : `${label}: ${state.progress.length} of ${puzzle.solution.length}.` };
  }
  player.gold += puzzle.reward.gold;
  const item = puzzle.reward.itemId ? getItem(puzzle.reward.itemId) : undefined;
  if (puzzle.reward.itemId && !item) throw new Error(`[puzzles] ${puzzle.id} rewards an unknown item.`);
  if (item) player.inventory.push({ ...item });
  return { outcome, state, message: `${puzzle.solvedText} +${puzzle.reward.gold} gold${item ? `, ${item.name}` : ""}.` };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Keep only progress this version can reach; anything else starts that puzzle again. */
export function normalizePuzzleStates(value: unknown): PuzzleStates {
  if (!isRecord(value)) return {};
  const states: PuzzleStates = {};
  for (const [id, raw] of Object.entries(value)) {
    const puzzle = getPuzzle(id);
    if (!puzzle || !isRecord(raw)) continue;
    if (raw["solved"] === true) {
      states[id] = { progress: [...puzzle.solution], solved: true };
      continue;
    }
    const progress = raw["progress"];
    if (!Array.isArray(progress) || !progress.every((entry): entry is number => Number.isInteger(entry))) continue;
    const reachable = puzzle.kind === "facing"
      ? progress.length === puzzle.elements.length && progress.every((entry) => entry >= 0 && entry < FACING_NAMES.length)
        && !matches(progress, puzzle.solution)
      : progress.length > 0 && progress.length < puzzle.solution.length
        && progress.every((entry, at) => entry === puzzle.solution[at]);
    if (reachable) states[id] = { progress: [...progress], solved: false };
  }
  return states;
}
