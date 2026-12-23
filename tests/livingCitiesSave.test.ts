import { describe, expect, it } from "vitest";
import { createCodex } from "../src/systems/codex";
import { createPlayer } from "../src/systems/player";
import { createCurrentSaveData, normalizeSaveData, SAVE_VERSION, type SaveData } from "../src/systems/save";
import { createWeatherState } from "../src/systems/weather";

function campaign(): SaveData {
  const player = createPlayer("Tester", { strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 });
  return createCurrentSaveData(player, new Set(), createCodex(), player.appearanceId, 0, createWeatherState());
}

const reload = (data: unknown): SaveData => {
  const loaded = normalizeSaveData(JSON.parse(JSON.stringify(data)));
  if (!loaded) throw new Error("The campaign was rejected.");
  return loaded;
};

describe("schema v29 puzzles and coliseum", () => {
  it("gives a schema v28 campaign empty records", () => {
    const old = JSON.parse(JSON.stringify(campaign())) as { version: number; player: { progression: Record<string, unknown> } };
    old.version = 28;
    delete old.player.progression["puzzles"];
    delete old.player.progression["coliseum"];
    const loaded = reload(old);
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.player.progression.puzzles).toEqual({});
    expect(loaded.player.progression.coliseum).toEqual({ wonCupIds: [], eternalTier: 0, active: null });
  });

  it("round-trips progress and a run in the arena", () => {
    const data = campaign();
    data.player.progression.puzzles = { sunscar_sundial: { progress: [2, 3], solved: false } };
    data.player.progression.coliseum = { wonCupIds: ["bronze"], eternalTier: 0, active: { leagueId: "silver", round: 6, tier: 0 } };
    Object.assign(data.player.position, { inCity: true, cityId: "colossea_city", cityChunkIndex: 1, chunkX: 6, chunkY: 6, x: 9, y: 9 });
    const loaded = reload(data);
    expect(loaded.player.progression.puzzles).toEqual(data.player.progression.puzzles);
    expect(loaded.player.progression.coliseum).toEqual(data.player.progression.coliseum);
  });

  it("ends a run whose hero is not at the arena", () => {
    const data = campaign();
    data.player.progression.coliseum = { wonCupIds: [], eternalTier: 0, active: { leagueId: "bronze", round: 2, tier: 0 } };
    expect(reload(data).player.progression.coliseum.active).toBeNull();
  });
});
