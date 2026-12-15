import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ Scenes: { Events: { SHUTDOWN: "shutdown" } } }));

import { RegionDiscoveryManager } from "../src/managers/regionDiscovery";
import { MAP_WIDTH } from "../src/data/mapTypes";
import { getChunk } from "../src/data/chunks";
import { getSignpostTiles, REGION_CHARTED_GOLD } from "../src/systems/regions";
import { createPlayer } from "../src/systems/player";

function manager(): { regions: RegionDiscoveryManager; showMessage: ReturnType<typeof vi.fn>; autoSave: ReturnType<typeof vi.fn> } {
  const showMessage = vi.fn();
  const autoSave = vi.fn();
  const scene = { events: { once: vi.fn() } } as unknown as ConstructorParameters<typeof RegionDiscoveryManager>[0];
  return { regions: new RegionDiscoveryManager(scene, { showMessage, autoSave }), showMessage, autoSave };
}

function fixturePlayer(): ReturnType<typeof createPlayer> {
  const player = createPlayer("Mock Cartographer", {
    strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10,
  }, "knight");
  player.position = { ...player.position, inCity: false, inDungeon: false, chunkX: 4, chunkY: 2, x: 6, y: 6 };
  return player;
}

function reveal(player: ReturnType<typeof createPlayer>, count: number): void {
  for (let index = 0; index < count; index++) {
    player.progression.exploredTiles[`4,2,${index % MAP_WIDTH},${Math.floor(index / MAP_WIDTH)}`] = true;
  }
}

describe("region discovery", () => {
  it("pays the cartographer's fee once when a reveal charts the region", () => {
    const { regions, showMessage, autoSave } = manager();
    const player = fixturePlayer();
    const gold = player.gold;
    reveal(player, 260);
    let before = regions.getProgress(player);
    reveal(player, 275);
    regions.settleReveal(player, before);
    expect(player.gold).toBe(gold + REGION_CHARTED_GOLD);
    expect(showMessage).toHaveBeenCalledWith(expect.stringMatching(/charted!/), "#f7c948");
    expect(autoSave).toHaveBeenCalledTimes(1);
    before = regions.getProgress(player);
    reveal(player, 300);
    regions.settleReveal(player, before);
    expect(player.gold).toBe(gold + REGION_CHARTED_GOLD);
    expect(autoSave).toHaveBeenCalledTimes(1);
  });

  it("pays nothing inside towns and dungeons", () => {
    const { regions } = manager();
    const player = fixturePlayer();
    const gold = player.gold;
    player.position.inCity = true;
    reveal(player, 300);
    expect(regions.getProgress(player)).toBeNull();
    regions.settleReveal(player, { explored: 0, total: 300, percent: 0 });
    expect(player.gold).toBe(gold);
  });

  it("reads a signpost only on a junction tile", () => {
    const { regions } = manager();
    const player = fixturePlayer();
    const chunk = getChunk(4, 2)!;
    const junction = getSignpostTiles(chunk.mapData)[0];
    if (!junction) throw new Error("Fixture region needs a junction.");
    Object.assign(player.position, junction);
    expect(regions.getSignpostText(player)).toMatch(/^Signpost: /);
    Object.assign(player.position, { x: 0, y: 0 });
    expect(regions.getSignpostText(player)).toBeNull();
  });
});
