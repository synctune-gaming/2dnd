import { describe, expect, it, vi } from "vitest";
import {
  BATTLE_PROFILE,
  BIOME_PROFILES,
  DEFEAT_PROFILE,
  ENDING_PROFILE,
  TITLE_PROFILE,
} from "../src/data/music";
import { DUNGEON_PROFILES } from "../src/data/musicDungeons";
import { CITY_PROFILES } from "../src/data/musicTowns";
import { METERS } from "../src/data/musicTypes";
import {
  buildMusicBar,
  buildMusicPhrase,
  getMusicPressure,
  getMusicTempo,
  type MusicContext,
} from "../src/systems/music";
import { WeatherType } from "../src/systems/weather";

const DAY: MusicContext = {
  kind: "biome",
  isNight: false,
  weather: WeatherType.Clear,
  pressure: 0,
};

describe("procedural music arrangement", () => {
  it("states the written melody plainly before developing it", () => {
    const profile = BIOME_PROFILES.Rolling;
    const opening = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((bar) =>
      buildMusicBar(profile, bar, DAY).notes
        .filter((note) => note.role === "lead")
        .map((note) => note.pitch),
    );
    expect(opening).toEqual(buildMusicPhrase(profile, false));
    const signatures = [0, 4, 8, 12].map((bar) =>
      JSON.stringify(buildMusicBar(profile, bar, DAY)),
    );
    expect(new Set(signatures).size).toBe(4);
    expect([0, 4, 8, 12].map((bar) => buildMusicBar(profile, bar, DAY).section))
      .toEqual(["statement", "answer", "breath", "lift"]);
    expect(buildMusicBar(profile, 20, DAY).notes).not.toEqual(buildMusicBar(profile, 4, DAY).notes);
  });

  it("creates a quieter night arrangement, not just transposed pitches", () => {
    const profile = BIOME_PROFILES.Rolling;
    const day = buildMusicBar(profile, 12, DAY);
    const night = buildMusicBar(profile, 12, { ...DAY, isNight: true });
    expect(night.notes.length).toBeLessThan(day.notes.length);
    expect(night.notes.some((note) => note.role === "percussion")).toBe(false);
    const [dayLead, nightLead] = [day, night].map((bar) => bar.notes.find((note) => note.role === "lead")!);
    expect(nightLead.velocity).toBeLessThan(dayLead.velocity);
    expect(nightLead.pitch).toBeLessThan(dayLead.pitch);
    expect(getMusicTempo(profile, true)).toBeLessThan(getMusicTempo(profile, false));
  });

  it("responds to weather and party danger without changing the score tempo", () => {
    const profile = BIOME_PROFILES.Sea;
    const calm = buildMusicBar(profile, 0, DAY);
    const storm = buildMusicBar(profile, 0, { ...DAY, weather: WeatherType.Storm });
    const percussionCount = (bar: ReturnType<typeof buildMusicBar>): number =>
      bar.notes.filter((note) => note.role === "percussion").length;
    expect(percussionCount(storm)).toBeGreaterThan(percussionCount(calm));
    const combat = { ...DAY, kind: "battle" } as const;
    const steady = buildMusicBar(BATTLE_PROFILE, 0, combat);
    const danger = buildMusicBar(BATTLE_PROFILE, 0, { ...combat, pressure: 0.9 });
    expect(danger.notes.length).toBeGreaterThan(steady.notes.length);
    expect(danger.beats).toBe(steady.beats);
    expect(buildMusicBar(BATTLE_PROFILE, 0, { ...combat, pressure: 0.65 }).notes.length)
      .toBeGreaterThan(buildMusicBar(BATTLE_PROFILE, 0, { ...combat, pressure: 0.64 }).notes.length);
  });

  it("keeps solemn result themes free of combat drums even during a storm", () => {
    for (const [kind, profile] of [
      ["defeat", DEFEAT_PROFILE],
      ["ending", ENDING_PROFILE],
      ["title", TITLE_PROFILE],
    ] as const) {
      for (let bar = 0; bar < 16; bar++) {
        expect(buildMusicBar(profile, bar, {
          ...DAY, kind, pressure: 1, weather: WeatherType.Storm,
        }).notes.some((note) => note.role === "percussion"))
          .toBe(false);
      }
    }
  });

  it("bounds synthesis work, frequencies, envelopes and positions for every score", () => {
    const profiles = [
      ...Object.values(BIOME_PROFILES),
      ...Object.values(DUNGEON_PROFILES),
      ...Object.values(CITY_PROFILES),
      BATTLE_PROFILE, TITLE_PROFILE, ENDING_PROFILE, DEFEAT_PROFILE,
    ];
    // One expect per note is slow enough to time out on CI, so collect the offenders instead.
    const invalid: string[] = [];
    for (const profile of profiles) {
      for (const isNight of [false, true]) {
        // Two verses: after the soloists have swapped once, the arrangement repeats.
        for (let index = 0; index < 32; index++) {
          const bar = buildMusicBar(profile, index, {
            ...DAY, kind: "boss", isNight, pressure: 1, weather: WeatherType.Storm,
          });
          expect(bar.beats).toBe(METERS[profile.meter]);
          expect(bar.notes.length).toBeLessThanOrEqual(80);
          let previous = 0;
          for (const note of bar.notes) {
            const valid = note.pitch >= 28 && note.pitch <= 100
              && note.velocity > 0 && note.velocity <= 1
              && note.offsetBeats >= previous && note.offsetBeats < bar.beats
              && note.durationBeats > 0 && note.durationBeats <= 4;
            if (!valid) invalid.push(`key ${profile.key} night ${isNight} bar ${index}: ${JSON.stringify(note)}`);
            previous = note.offsetBeats;
          }
        }
      }
    }
    expect(invalid).toEqual([]);
  });

  it("keeps the melody above its accompaniment and in the hands of two soloists", () => {
    const profile = BIOME_PROFILES.Rolling;
    const soloists = [0, 4, 16, 20].map((bar) =>
      buildMusicBar(profile, bar, DAY).notes.find((note) => note.role === "lead")!.instrument);
    expect(soloists).toEqual([profile.lead, profile.partner, profile.partner, profile.lead]);
    for (let index = 0; index < 32; index++) {
      const { notes } = buildMusicBar(profile, index, DAY);
      for (const counter of notes.filter((note) => note.role === "counter")) {
        const melody = notes.find((note) => note.role === "lead" && note.offsetBeats === counter.offsetBeats)!;
        expect(melody.pitch - counter.pitch).toBeGreaterThanOrEqual(3);
        expect(melody.pitch - counter.pitch).toBeLessThanOrEqual(9);
      }
    }
  });

  it("is deterministic and neither mutates definitions nor consumes gameplay RNG", () => {
    const profile = BIOME_PROFILES.Woodland;
    const before = JSON.stringify(profile);
    const random = vi.spyOn(Math, "random");
    try {
      for (let bar = 0; bar < 32; bar++) {
        expect(buildMusicBar(profile, bar, DAY)).toEqual(buildMusicBar(profile, bar, DAY));
      }
      expect(random).not.toHaveBeenCalled();
      expect(JSON.stringify(profile)).toBe(before);
    } finally {
      random.mockRestore();
    }
  });

  it("derives battle pressure from the whole party, including knocked-out allies", () => {
    expect(getMusicPressure([])).toBe(0);
    expect(getMusicPressure([{ currentHp: 30, maxHp: 30 }])).toBe(0);
    expect(getMusicPressure([{ currentHp: 3, maxHp: 30 }])).toBeCloseTo(0.9);
    expect(getMusicPressure([
      { currentHp: 30, maxHp: 30 }, { currentHp: 0, maxHp: 30 },
    ])).toBe(0.5);
    expect(getMusicPressure([{ currentHp: 0, maxHp: 30 }])).toBe(1);
  });
});
