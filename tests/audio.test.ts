import { describe, it, expect } from "vitest";
import {
  BIOME_PROFILES,
  resolveBiomePrefix,
  getProfileForBiome,
  createAudioState,
  audioEngine,
} from "../src/systems/audio";
import { TRAP_TYPES } from "../src/data/traps";
import { TimePeriod } from "../src/systems/daynight";
import { WeatherType } from "../src/systems/weather";

describe("audio system", () => {
  describe("resolveBiomePrefix", () => {
    it("resolves known biome prefixes", () => {
      expect(resolveBiomePrefix("Frozen Reach")).toBe("Frozen");
      expect(resolveBiomePrefix("Murky Flats")).toBe("Murky");
      expect(resolveBiomePrefix("Woodland Frontier")).toBe("Woodland");
      expect(resolveBiomePrefix("Scorched Hollow")).toBe("Scorched");
      expect(resolveBiomePrefix("Rocky Crossing")).toBe("Rocky");
      expect(resolveBiomePrefix("Arid Ridge")).toBe("Arid");
      expect(resolveBiomePrefix("Ancient Vale")).toBe("Ancient");
      expect(resolveBiomePrefix("Highland Ridge")).toBe("Highland");
    });

    it("resolves named regions instead of silently using the default track", () => {
      expect(resolveBiomePrefix("Heartlands")).toBe("Rolling");
      expect(resolveBiomePrefix("Dragon's Domain")).toBe("Scorched");
      expect(resolveBiomePrefix("Eastern Desert")).toBe("Arid");
    });

    it("returns empty string for unknown biomes", () => {
      expect(resolveBiomePrefix("Unknown Place")).toBe("");
    });
  });

  describe("getProfileForBiome", () => {
    it("returns matching profile for known biomes", () => {
      const profile = getProfileForBiome("Frozen Reach");
      expect(profile).toBe(BIOME_PROFILES["Frozen"]);
    });

    it("returns default profile for unknown biomes", () => {
      const p1 = getProfileForBiome("Unknown Place");
      const p2 = getProfileForBiome("Unknown");
      expect(p1).toBe(p2);
    });
  });

  describe("BIOME_PROFILES", () => {
    it("has profiles for all expected biome prefixes", () => {
      const expected = ["Frozen", "Murky", "Ancient", "Scorched", "Rocky", "Arid", "Woodland", "Highland", "Rolling"];
      for (const prefix of expected) {
        expect(BIOME_PROFILES[prefix], `missing profile for ${prefix}`).toBeDefined();
      }
    });
  });

  describe("createAudioState", () => {
    it("returns sensible defaults", () => {
      const state = createAudioState();
      expect(state.trackKind).toBe("none");
      expect(state.trackId).toBe("");
      expect(state.nightMode).toBe(false);
      expect(state.muted).toBe(false);
      expect(state.volume).toBeGreaterThan(0);
      expect(state.volume).toBeLessThanOrEqual(1);
      expect(state.masterVolume).toBe(1.0);
      expect(state.musicVolume).toBe(0.6);
      expect(state.sfxVolume).toBe(0.4);
      expect(state.dialogVolume).toBe(0.5);
    });
  });

  describe("audioEngine singleton", () => {
    it("is exported and has the expected API surface", () => {
      expect(audioEngine).toBeDefined();
      expect(typeof audioEngine.init).toBe("function");
      expect(typeof audioEngine.setVolume).toBe("function");
      expect(typeof audioEngine.setMuted).toBe("function");
      expect(typeof audioEngine.toggleMute).toBe("function");
      expect(typeof audioEngine.setMasterVolume).toBe("function");
      expect(typeof audioEngine.setMusicVolume).toBe("function");
      expect(typeof audioEngine.setSFXVolume).toBe("function");
      expect(typeof audioEngine.playCutsceneCue).toBe("function");
      expect(typeof audioEngine.setDialogVolume).toBe("function");
      expect(typeof audioEngine.stopAll).toBe("function");
      expect(typeof audioEngine.playBiomeMusic).toBe("function");
      expect(typeof audioEngine.playBattleMusic).toBe("function");
      expect(typeof audioEngine.playBossMusic).toBe("function");
      expect(typeof audioEngine.playCityMusic).toBe("function");
      expect(typeof audioEngine.playDungeonMusic).toBe("function");
      expect(typeof audioEngine.playTitleMusic).toBe("function");
      expect(typeof audioEngine.playEndingMusic).toBe("function");
      expect(typeof audioEngine.playDefeatMusic).toBe("function");
      expect(typeof audioEngine.playVictoryJingle).toBe("function");
      expect(typeof audioEngine.playWeatherSFX).toBe("function");
      expect(typeof audioEngine.playDialogueBlip).toBe("function");
      expect(typeof audioEngine.playAttackSFX).toBe("function");
      expect(typeof audioEngine.playMissSFX).toBe("function");
      expect(typeof audioEngine.playCriticalHitSFX).toBe("function");
      expect(typeof audioEngine.playChestOpenSFX).toBe("function");
      expect(typeof audioEngine.playGatheringStartSFX).toBe("function");
      expect(typeof audioEngine.playGatheringActionSFX).toBe("function");
      expect(typeof audioEngine.playGatheringResultSFX).toBe("function");
      expect(typeof audioEngine.playDungeonEnterSFX).toBe("function");
      expect(typeof audioEngine.playTrapSFX).toBe("function");
      expect(typeof audioEngine.playPotionSFX).toBe("function");
      expect(typeof audioEngine.playSpellSFX).toBe("function");
      expect(typeof audioEngine.playAbilitySFX).toBe("function");
      expect(typeof audioEngine.playDefendSFX).toBe("function");
      expect(typeof audioEngine.playFleeSFX).toBe("function");
      expect(typeof audioEngine.playFaintSFX).toBe("function");
      expect(typeof audioEngine.playFootstepSFX).toBe("function");
      expect(typeof audioEngine.playMountedFootstepSFX).toBe("function");
      expect(typeof audioEngine.playAllSounds).toBe("function");
    });

    it("is not initialized before init() is called", () => {
      expect(audioEngine.initialized).toBe(false);
    });

    it("has correct initial state", () => {
      expect(audioEngine.state.trackKind).toBe("none");
      expect(audioEngine.state.muted).toBe(false);
    });

    it("does not throw when calling play methods before init", () => {
      // These should be no-ops when AudioContext is not available
      expect(() => audioEngine.playBiomeMusic("Frozen Reach", TimePeriod.Day)).not.toThrow();
      expect(() => audioEngine.playBattleMusic()).not.toThrow();
      expect(() => audioEngine.playBossMusic("dragon")).not.toThrow();
      expect(() => audioEngine.playCityMusic("Willowdale")).not.toThrow();
      expect(() => audioEngine.playDungeonMusic("heartlands_dungeon")).not.toThrow();
      expect(() => audioEngine.playTitleMusic()).not.toThrow();
      expect(() => audioEngine.playEndingMusic()).not.toThrow();
      expect(() => audioEngine.playDefeatMusic()).not.toThrow();
      expect(() => audioEngine.playVictoryJingle()).not.toThrow();
      expect(() => audioEngine.playWeatherSFX(WeatherType.Rain)).not.toThrow();
      expect(() => audioEngine.playDialogueBlip()).not.toThrow();
      expect(() => audioEngine.playAttackSFX()).not.toThrow();
      expect(() => audioEngine.playMissSFX()).not.toThrow();
      expect(() => audioEngine.playCriticalHitSFX()).not.toThrow();
      expect(() => audioEngine.playChestOpenSFX()).not.toThrow();
      expect(() => audioEngine.playGatheringStartSFX("fishing")).not.toThrow();
      expect(() => audioEngine.playGatheringActionSFX("mining", "confirm")).not.toThrow();
      expect(() => audioEngine.playGatheringResultSFX(true, "rare")).not.toThrow();
      expect(() => audioEngine.playDungeonEnterSFX()).not.toThrow();
      for (const trapType of TRAP_TYPES) {
        expect(() => audioEngine.playTrapSFX(trapType)).not.toThrow();
      }
      expect(() => audioEngine.playPotionSFX()).not.toThrow();
      expect(() => audioEngine.playSpellSFX()).not.toThrow();
      expect(() => audioEngine.playAbilitySFX()).not.toThrow();
      expect(() => audioEngine.playDefendSFX()).not.toThrow();
      expect(() => audioEngine.playFleeSFX()).not.toThrow();
      expect(() => audioEngine.playFaintSFX()).not.toThrow();
      expect(() => audioEngine.playFootstepSFX(0)).not.toThrow();
      expect(() => audioEngine.playMountedFootstepSFX()).not.toThrow();
      expect(() => audioEngine.stopAll()).not.toThrow();
    });
  });
});
