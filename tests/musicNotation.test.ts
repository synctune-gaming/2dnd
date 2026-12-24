import { describe, expect, it } from "vitest";
import {
  BATTLE_PROFILE, BIOME_PROFILES, BOSS_OVERRIDES, BOSS_PROFILE,
  DEFAULT_PROFILE, DEFEAT_PROFILE, ENDING_PROFILE, TITLE_PROFILE,
} from "../src/data/music";
import { CITY_PROFILE, CITY_PROFILES } from "../src/data/musicTowns";
import { DUNGEON_PROFILE, DUNGEON_PROFILES } from "../src/data/musicDungeons";
import { parseScore, wrapPitch } from "../src/systems/musicNotation";
import type { MusicProfile } from "../src/data/musicTypes";

const SCORES: Readonly<Record<string, MusicProfile>> = {
  ...BIOME_PROFILES, ...CITY_PROFILES, ...DUNGEON_PROFILES,
  battle: BATTLE_PROFILE, boss: BOSS_PROFILE, title: TITLE_PROFILE, ending: ENDING_PROFILE, defeat: DEFEAT_PROFILE,
  fallback: DEFAULT_PROFILE, town: CITY_PROFILE, dungeon: DUNGEON_PROFILE,
  ...Object.fromEntries(Object.entries(BOSS_OVERRIDES).map(([id, score]) => [id, { ...BOSS_PROFILE, ...score }])),
};

describe("written scores", () => {
  it.each(Object.entries(SCORES))("%s has eight bars, a bridge and a singable range", (_name, profile) => {
    const score = parseScore(profile);
    expect(score.theme).toHaveLength(8);
    expect(score.bridge).toHaveLength(4);
    const pitches = [...score.theme, ...score.bridge].flatMap((bar) => bar.melody.map((note) => profile.key + note.pitch));
    expect(Math.min(...pitches)).toBeGreaterThanOrEqual(50);
    expect(Math.max(...pitches)).toBeLessThanOrEqual(88);
    // A question that stays open, then an answer that comes home.
    expect(score.theme[7].chords[0].tones[0]).toBe(0);
  });

  it.each(Object.entries(SCORES))("%s never holds a harsh note against its chord", (name, profile) => {
    const score = parseScore(profile);
    const clashes: string[] = [];
    for (const [part, bars] of [["theme", score.theme], ["bridge", score.bridge]] as const) {
      bars.forEach((bar, index) => {
        for (const chord of bar.chords) {
          for (const note of bar.melody) {
            const sounding = Math.min(note.beat + note.length, chord.beat + chord.length) - Math.max(note.beat, chord.beat);
            const strong = note.beat === chord.beat || sounding > 1;
            if (sounding < 1 || !strong || chord.tones.includes(wrapPitch(note.pitch))) continue;
            // One semitone above a chord tone is the interval that sounds like a mistake.
            if (chord.tones.some((tone) => wrapPitch(note.pitch - tone) === 1)) {
              clashes.push(`${name} ${part} bar ${index + 1} beat ${note.beat + 1}`);
            }
          }
        }
      });
    }
    expect(clashes).toEqual([]);
  });

  it("reads lengths, octaves, accidentals and split bars", () => {
    const [bar] = parseScore({
      mode: "minor", meter: "4/4", theme: "1q. 5,e #7q 0", harmony: "4+5M", bridge: "1'w", bridgeHarmony: "1",
    }).theme;
    expect(bar.melody).toEqual([
      { pitch: 0, beat: 0, length: 1.5 }, { pitch: -5, beat: 1.5, length: 0.5 }, { pitch: 11, beat: 2, length: 1 },
    ]);
    expect(bar.chords).toEqual([
      { beat: 0, length: 2, tones: [5, 8, 0] }, { beat: 2, length: 2, tones: [7, 11, 2] },
    ]);
  });

  it("names a mistake instead of playing it", () => {
    const base = { mode: "major", meter: "3/4", harmony: "1", bridge: "1h.", bridgeHarmony: "1" } as const;
    expect(() => parseScore({ ...base, theme: "1w" })).toThrow("lasts 4 beats instead of 3");
    expect(() => parseScore({ ...base, theme: "9h." })).toThrow('cannot read note "9h."');
    expect(() => parseScore({ ...base, theme: "1h.", harmony: "8" })).toThrow('cannot read chord "8"');
    expect(() => parseScore({ ...base, theme: "1h. | 1" })).toThrow("2 melody bars but 1 harmony bars");
  });
});
