import { describe, expect, it } from "vitest";
import { getCity, getCityChunk } from "../src/data/cities";
import { getDungeon, getDungeonLevelMap, getDungeonLevelSpawn, isWalkable } from "../src/data/map";
import { Terrain } from "../src/data/mapTypes";
import { PUZZLES, type PuzzleDefinition } from "../src/data/puzzles";
import { createPlayer, type PlayerState } from "../src/systems/player";
import {
  applyPuzzleElement, createPuzzleState, getBlockingSeal, getPuzzleTarget, isPuzzleFloor, normalizePuzzleStates, usePuzzleElement,
} from "../src/systems/puzzles";
import { generateDungeonTraps } from "../src/systems/traps";

const STATS = { strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 };
const newPlayer = (): PlayerState => createPlayer("Tester", STATS);

function getScene(puzzle: PuzzleDefinition): { map: Terrain[][]; start: { x: number; y: number } } {
  if (puzzle.location.type === "city") {
    const city = getCity(puzzle.location.cityId)!;
    const chunk = getCityChunk(city, puzzle.location.chunkIndex)!;
    return { map: chunk.mapData, start: { x: chunk.spawnX, y: chunk.spawnY } };
  }
  const dungeon = getDungeon(puzzle.location.dungeonId)!;
  return {
    map: getDungeonLevelMap(dungeon, puzzle.location.level),
    start: getDungeonLevelSpawn(dungeon, puzzle.location.level),
  };
}

function flood(puzzle: PuzzleDefinition, sealed: boolean): Set<string> {
  const { map, start } = getScene(puzzle);
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [start];
  for (const { x, y } of queue) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = { x: x + dx, y: y + dy };
      const key = `${next.x},${next.y}`;
      const terrain = map[next.y]?.[next.x];
      if (seen.has(key) || terrain === undefined || !isWalkable(terrain)) continue;
      if (sealed && puzzle.seal?.x === next.x && puzzle.seal.y === next.y) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return seen;
}

const beside = ({ x, y }: { x: number; y: number }): string[] => [`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`];

function getMoves(puzzle: PuzzleDefinition): number[] {
  return puzzle.kind === "sequence" ? [...puzzle.solution] : puzzle.solution.flatMap((turns, index) => Array<number>(turns).fill(index));
}

describe("puzzles", () => {
  it.each(PUZZLES.map((puzzle) => [puzzle.id, puzzle] as const))("%s can be reached and solved without crossing its seal", (_id, puzzle) => {
    const { map } = getScene(puzzle);
    const outside = flood(puzzle, true);
    expect(beside(puzzle.tablet).some((tile) => outside.has(tile))).toBe(true);
    for (const element of puzzle.elements) {
      if (puzzle.trigger === "step") expect(outside.has(`${element.x},${element.y}`)).toBe(true);
      else {
        expect(isWalkable(map[element.y]![element.x]!)).toBe(false);
        expect(beside(element).some((tile) => outside.has(tile))).toBe(true);
      }
    }
    if (puzzle.seal) {
      const inside = `${puzzle.seal.inside.x},${puzzle.seal.inside.y}`;
      expect(outside.has(inside)).toBe(false);
      expect(flood(puzzle, false).has(inside)).toBe(true);
    }
  });

  it.each(PUZZLES.map((puzzle) => [puzzle.id, puzzle] as const))("%s never offers two targets from one tile", (_id, puzzle) => {
    const targets = [puzzle.tablet, ...(puzzle.trigger === "interact" ? puzzle.elements : [])];
    const outside = flood(puzzle, false);
    const tiles = targets.flatMap(beside).filter((tile) => outside.has(tile));
    expect(new Set(tiles).size).toBe(tiles.length);
  });

  it.each(PUZZLES.map((puzzle) => [puzzle.id, puzzle] as const))("%s pays exactly once", (_id, puzzle) => {
    const player = newPlayer();
    const gold = player.gold;
    const items = player.inventory.length;
    const outcomes = getMoves(puzzle).map((index) => applyPuzzleElement(player, puzzle, index).outcome);
    expect(outcomes[outcomes.length - 1]).toBe("solved");
    expect(applyPuzzleElement(player, puzzle, 0).outcome).toBe("ignored");
    expect(player.gold).toBe(gold + puzzle.reward.gold);
    expect(player.inventory).toHaveLength(items + (puzzle.reward.itemId ? 1 : 0));
  });

  it("resets a sequence on a wrong element and ignores a repeated one", () => {
    const puzzle = PUZZLES.find(({ id }) => id === "sunscar_sundial")!;
    const first = usePuzzleElement(puzzle, createPuzzleState(puzzle), 2).state;
    expect(usePuzzleElement(puzzle, first, 2).outcome).toBe("ignored");
    const wrong = usePuzzleElement(puzzle, first, 0);
    expect(wrong.outcome).toBe("reset");
    expect(wrong.state).toEqual(createPuzzleState(puzzle));
  });

  it("seals block entry but always let the hero back out", () => {
    const puzzle = PUZZLES.find(({ id }) => id === "briar_three_deer")!;
    const { seal } = puzzle;
    const position = { ...newPlayer().position, inDungeon: true, dungeonId: "briar_labyrinth", dungeonLevel: 1, x: 9, y: 3 };
    expect(getBlockingSeal(position, {}, seal!.x, seal!.y)).toBe(puzzle);
    expect(getBlockingSeal({ ...position, ...seal!.inside }, {}, seal!.x, seal!.y)).toBeUndefined();
    expect(getBlockingSeal(position, { [puzzle.id]: { progress: [...puzzle.solution], solved: true } }, seal!.x, seal!.y)).toBeUndefined();
  });

  it("finds the element beside the hero in a city", () => {
    const position = { ...newPlayer().position, inCity: true, cityId: "thalassar_city", cityChunkIndex: 0, x: 7, y: 8 };
    expect(getPuzzleTarget(position)).toMatchObject({ kind: "element", index: 2 });
    expect(getPuzzleTarget({ ...position, cityChunkIndex: 1 })).toBeUndefined();
  });

  it("keeps random traps off plates and seals", () => {
    for (const { location } of PUZZLES) {
      if (location.type !== "dungeon") continue;
      const dungeon = getDungeon(location.dungeonId)!;
      for (let seed = 1; seed <= 40; seed++) {
        for (const trap of generateDungeonTraps(dungeon, location.level, seed)) {
          expect(isPuzzleFloor(dungeon.id, location.level, trap.x, trap.y)).toBe(false);
        }
      }
    }
  });

  it("drops saved progress that could not have been reached", () => {
    expect(normalizePuzzleStates(null)).toEqual({});
    expect(normalizePuzzleStates([])).toEqual({});
    expect(normalizePuzzleStates({
      unknown: { progress: [], solved: true },
      sunscar_sundial: { progress: [1, 2], solved: false },
      gloamveil_epitaphs: { progress: "x", solved: false },
      briar_three_deer: { progress: [9, 0, 0], solved: false },
      stormspire_thunder_steps: { progress: [0, 1], solved: false },
      serenara_bells: { progress: [], solved: true },
    })).toEqual({
      stormspire_thunder_steps: { progress: [0, 1], solved: false },
      serenara_bells: { progress: [2, 0, 3, 1], solved: true },
    });
  });
});
