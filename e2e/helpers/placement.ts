import { CUTSCENE_IDS } from "../../src/data/cutscenes";
import { getCity, getDungeon } from "../../src/data/map";
import { FogOfWar } from "../../src/managers/fogOfWar";
import type { PlayerPosition } from "../../src/systems/player";
import type { SaveData } from "../../src/systems/save";
import { generateDungeonTraps } from "../../src/systems/traps";
import { minigameFixture } from "./minigames";

export interface HeroPlacement {
  readonly cityId?: string;
  readonly dungeonId?: string;
  /** City chunk or dungeon level. */
  readonly level: number;
  readonly x: number;
  readonly y: number;
}

/** A daytime campaign standing at one explored tile with no story scene waiting and no traps. */
export function placedFixture(place: HeroPlacement, timeStep = 45): SaveData {
  const fixture = minigameFixture("willowdaleRange");
  const { player } = fixture;
  fixture.timeStep = timeStep;
  player.progression.seenCutsceneIds = [...CUTSCENE_IDS];
  const city = place.cityId ? getCity(place.cityId) : undefined;
  const dungeon = place.dungeonId ? getDungeon(place.dungeonId) : undefined;
  if (!city && !dungeon) throw new Error("Unknown fixture location.");
  const position: Partial<PlayerPosition> = city
    ? { inCity: true, cityId: city.id, cityChunkIndex: place.level, chunkX: city.chunkX, chunkY: city.chunkY }
    : { inCity: false, cityId: "", cityChunkIndex: 0, inDungeon: true, dungeonId: place.dungeonId, dungeonLevel: place.level };
  Object.assign(player.position, position, { x: place.x, y: place.y });
  if (dungeon) {
    // Spotting a trap on arrival is a random roll, and would turn the action button into "disarm".
    for (const trap of generateDungeonTraps(dungeon, place.level, player.progression.trapSeed)) {
      player.progression.trapStates[trap.id] = "disarmed";
    }
  }
  const fog = new FogOfWar();
  const explored = fog.getExploredTiles();
  for (let y = 0; y < 15; y++) for (let x = 0; x < 20; x++) explored[fog.exploredKey(x, y, player)] = true;
  player.progression.exploredTiles = explored;
  return fixture;
}
