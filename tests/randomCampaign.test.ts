import { describe, expect, it, vi } from "vitest";
import { MAIN_QUEST_ID, QUEST_IDS } from "../src/data/quests";
import { getChunk, isWalkable } from "../src/data/map";
import { getQuestProgress } from "../src/systems/quests";
import { CAMPAIGN_PHASES, createRandomCampaign, isRandomCampaignHero, parseCampaignRequest } from "../src/systems/randomCampaign";
import { normalizeSaveData } from "../src/systems/save";

const PHASES = CAMPAIGN_PHASES.map((_title, index) => index + 1);
const SEEDS = Array.from({ length: 25 }, (_value, index) => index * 397);

describe("random campaigns", () => {
  it.each(PHASES)("builds believable phase %i campaigns that survive saving", (phase) => {
    for (const seed of SEEDS) {
      const { data } = createRandomCampaign(phase, seed);
      const { player } = data;
      const main = getQuestProgress(player, MAIN_QUEST_ID);
      expect(main).toMatchObject(phase === 8 ? { status: "completed" } : { status: "active", stage: phase - 1 });
      expect(QUEST_IDS.filter((id) => getQuestProgress(player, id).status === "active").length).toBeGreaterThanOrEqual(1);
      expect(player.party.companions.length).toBeGreaterThanOrEqual(phase >= 5 ? 2 : phase >= 3 ? 1 : 0);
      expect(player.party.companions.every(({ level }) => level === player.level)).toBe(true);
      expect(player.pendingStatPoints).toBe(0);
      expect(player.equippedWeapon && player.equippedArmor).toBeTruthy();
      const { chunkX, chunkY, x, y } = player.position;
      expect(isWalkable(getChunk(chunkX, chunkY)!.mapData[y]![x]!)).toBe(true);

      const stored: unknown = JSON.parse(JSON.stringify(data));
      const loaded = normalizeSaveData(stored);
      expect(loaded?.player).toMatchObject({
        name: player.name, level: player.level, maxHp: player.maxHp, gold: player.gold, position: player.position,
        party: { activeCompanionIds: player.party.activeCompanionIds },
      });
      expect(loaded?.player.progression.quests).toEqual(player.progression.quests);
      expect(loaded?.defeatedBosses).toEqual(data.defeatedBosses);
      expect(loaded?.player.progression.pendingCutsceneIds).toEqual([]);
    }
  });

  it("repeats a phase and seed exactly, and varies between seeds", () => {
    vi.useFakeTimers({ now: 0 });
    try {
      expect(createRandomCampaign(5, 42)).toEqual(createRandomCampaign(5, 42));
      expect(new Set(SEEDS.map((seed) => createRandomCampaign(5, seed).summary.slice(1).join())).size).toBeGreaterThan(20);
    } finally { vi.useRealTimers(); }
  });

  it("gets stronger as the story moves on", () => {
    const levels = PHASES.map((phase) => createRandomCampaign(phase, 7).data.player.level);
    expect(levels[0]).toBeLessThan(levels[4]!);
    expect(levels[4]).toBeLessThan(levels[7]!);
  });

  it("reads a phase and seed, rolls what is missing and rejects anything else", () => {
    expect(parseCampaignRequest("6 1234", () => 0)).toEqual({ phase: 6, seed: 1234 });
    expect(parseCampaignRequest("", () => 0)).toEqual({ phase: 3, seed: 0 });
    expect(parseCampaignRequest("any", () => 0.9999)).toEqual({ phase: 8, seed: 9999 });
    for (const bad of ["0", "9", "2.5", "soon", "3 -1", "3 10000", "3 1 1"]) {
      expect(parseCampaignRequest(bad, () => 0)).toHaveProperty("error");
    }
  });

  it("recognizes only its own heroes, so a real autosave is never mistaken for one", () => {
    expect(isRandomCampaignHero(createRandomCampaign(3, 12).data.player.name)).toBe(true);
    for (const name of ["Test", "Aldric", "Test 3", "Test 3-12b"]) expect(isRandomCampaignHero(name)).toBe(false);
  });
});
