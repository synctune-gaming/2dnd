import { describe, expect, it } from "vitest";
import { COLISEUM_CUPS, COLISEUM_CUP_IDS, COLISEUM_GROUP_ROUNDS, COLISEUM_ROUNDS } from "../src/data/coliseum";
import { getCity, getCityChunk } from "../src/data/cities";
import { getItem } from "../src/data/items";
import { Terrain } from "../src/data/mapTypes";
import { COLISEUM_CHUNK_INDEX, COLISEUM_CITY_ID } from "../src/data/themedCities";
import {
  createColiseumEncounter, createColiseumState, enterColiseum, getColiseumLeague, getColiseumLeagues,
  normalizeColiseumState, settleColiseumBattle, withdrawFromColiseum,
} from "../src/systems/coliseum";
import { isEncounterEscapable } from "../src/systems/escape";
import { createPlayer, type PlayerState } from "../src/systems/player";

function contender(gold = 100_000): PlayerState {
  const player = createPlayer("Tester", { strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 });
  player.gold = gold;
  Object.assign(player.position, { inCity: true, cityId: COLISEUM_CITY_ID, cityChunkIndex: COLISEUM_CHUNK_INDEX, x: 9, y: 9 });
  return player;
}

function winCup(player: PlayerState, id: Parameters<typeof enterColiseum>[1]): void {
  expect(enterColiseum(player, id).ok).toBe(true);
  for (let round = 0; round < COLISEUM_ROUNDS; round++) settleColiseumBattle(player, "victory");
}

describe("coliseum", () => {
  it("stands behind a gate in Colossea", () => {
    const chunk = getCityChunk(getCity(COLISEUM_CITY_ID)!, COLISEUM_CHUNK_INDEX)!;
    expect(chunk.mapData.flat().filter((terrain) => terrain === Terrain.ArenaGate).length).toBeGreaterThan(0);
  });

  it.each(COLISEUM_CUPS.map((cup) => [cup.name, cup] as const))("%s has nine group rounds, then a renamed champion", (_name, cup) => {
    expect(cup.rounds).toHaveLength(COLISEUM_GROUP_ROUNDS);
    expect(getItem(cup.prizeItemId)).toBeDefined();
    for (let round = 0; round < COLISEUM_ROUNDS; round++) {
      const encounter = createColiseumEncounter({ leagueId: cup.id, round, tier: 0 });
      const boss = round === COLISEUM_GROUP_ROUNDS;
      expect(encounter.isGroup).toBe(!boss);
      expect(encounter.members.some(({ monster }) => monster.isBoss)).toBe(boss);
      expect(encounter.exhibition).toBe(true);
      expect(isEncounterEscapable(encounter)).toBe(false);
      expect(encounter.members.every(({ monster }) => monster.drops?.length === 0)).toBe(true);
      if (boss) expect(encounter.name).toBe(cup.champion.name);
    }
  });

  it("opens each league from the previous cup and awards its trophy once", () => {
    const player = contender();
    expect(enterColiseum(player, "silver").ok).toBe(false);
    for (const id of COLISEUM_CUP_IDS) {
      expect(enterColiseum(player, "eternal").ok).toBe(false);
      winCup(player, id);
    }
    expect(player.progression.coliseum).toEqual({ wonCupIds: [...COLISEUM_CUP_IDS], eternalTier: 0, active: null });
    expect(player.inventory.filter(({ id }) => id === "laurelBlade")).toHaveLength(1);
    winCup(player, "champion");
    expect(player.inventory.filter(({ id }) => id === "laurelBlade")).toHaveLength(1);
    expect(player.progression.coliseum.wonCupIds).toHaveLength(COLISEUM_CUP_IDS.length);
  });

  it("climbs endless tiers that keep getting harder", () => {
    const player = contender();
    for (const id of COLISEUM_CUP_IDS) winCup(player, id);
    winCup(player, "eternal");
    winCup(player, "eternal");
    expect(player.progression.coliseum.eternalTier).toBe(2);
    expect(getColiseumLeagues(player.progression.coliseum).slice(-1)[0]).toMatchObject({ id: "eternal", tier: 3 });
    const total = (tier: number): number => createColiseumEncounter({ leagueId: "eternal", round: 9, tier })
      .members.reduce((sum, { monster }) => sum + monster.hp, 0);
    expect(total(6)).toBeGreaterThan(total(1));
    expect(total(11)).toBeGreaterThan(total(6));
  });

  it("charges the fee, refuses the poor and the absent, and allows one run", () => {
    const player = contender(20);
    expect(enterColiseum(player, "bronze").ok).toBe(true);
    expect(player.gold).toBe(0);
    expect(enterColiseum(player, "bronze").ok).toBe(false);
    withdrawFromColiseum(player);
    expect(enterColiseum(player, "bronze").ok).toBe(false);
    const away = contender();
    away.position.inCity = false;
    expect(enterColiseum(away, "bronze").ok).toBe(false);
  });

  it("heals a quarter between rounds and ends the run on defeat", () => {
    const player = contender();
    enterColiseum(player, "bronze");
    player.hp = 1;
    settleColiseumBattle(player, "victory");
    expect(player.hp).toBe(Math.min(player.maxHp, 1 + Math.ceil(player.maxHp / 4)));
    expect(player.progression.coliseum.active?.round).toBe(1);
    settleColiseumBattle(player, "defeat");
    expect(player.progression.coliseum.active).toBeNull();
    expect(settleColiseumBattle(player, "victory")).toEqual([]);
  });

  it("repairs impossible saves", () => {
    const { position } = contender();
    expect(normalizeColiseumState("x", position)).toEqual(createColiseumState());
    expect(normalizeColiseumState({ wonCupIds: ["gold", "bronze", "fake"], eternalTier: 7 }, position))
      .toEqual({ wonCupIds: ["bronze"], eternalTier: 0, active: null });
    const run = { leagueId: "silver", round: 4, tier: 50 };
    expect(normalizeColiseumState({ wonCupIds: ["bronze"], active: run }, position).active)
      .toEqual({ leagueId: "silver", round: 4, tier: 0 });
    expect(normalizeColiseumState({ wonCupIds: [], active: run }, position).active).toBeNull();
    expect(normalizeColiseumState({ wonCupIds: ["bronze"], active: { ...run, round: 10 } }, position).active).toBeNull();
    expect(normalizeColiseumState({ wonCupIds: ["bronze"], active: run }, { ...position, inCity: false }).active).toBeNull();
    expect(getColiseumLeague(createColiseumState(), "bronze").unlocked).toBe(true);
  });
});
