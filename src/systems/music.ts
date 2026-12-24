import {
  BIOME_ALIASES,
  BIOME_PROFILES,
  BOSS_OVERRIDES,
  BOSS_PROFILE,
  DEFAULT_PROFILE,
} from "../data/music";
import { DUNGEON_PROFILE, DUNGEON_PROFILES } from "../data/musicDungeons";
import { BASS_LINES, FIGURES, GROOVES, URGENT_GROOVE } from "../data/musicPatterns";
import { CITY_PROFILE, CITY_PROFILES } from "../data/musicTowns";
import { MUSIC_SECTIONS, type DrumStep, type MusicProfile, type MusicSection, type MusicTrackKind } from "../data/musicTypes";
import { INSTRUMENTS, type InstrumentId, type TonalInstrumentId } from "../data/instruments";
import { parseScore, wrapPitch, type Chord, type MelodyNote, type Score } from "./musicNotation";
import { WeatherType } from "./weather";

export interface MusicContext {
  readonly kind: MusicTrackKind;
  readonly isNight: boolean;
  readonly weather: WeatherType;
  readonly pressure: number;
}

export const MUSIC_ROLES = ["lead", "counter", "pad", "figure", "bass", "percussion"] as const;
/** Each role has its own seat on the stage and its own share of the hall. */
export type MusicRole = typeof MUSIC_ROLES[number];

export interface MusicNote {
  readonly role: MusicRole;
  readonly instrument: InstrumentId;
  /** Sounding MIDI pitch; drums ignore it. */
  readonly pitch: number;
  readonly offsetBeats: number;
  readonly durationBeats: number;
  /** Playing strength from 0 to 1, before the instrument's own level. */
  readonly velocity: number;
}

export interface MusicBar {
  readonly section: MusicSection;
  readonly beats: number;
  readonly notes: readonly MusicNote[];
}

const DANGER_PRESSURE = 0.65;
const NIGHT_TRANSPOSE = -2;
const NIGHT_PACE = 0.88;
const PAD_CENTER = 59;
const LOWEST_BASS = 36;
const LOWEST_FIGURE = 45;
/** Loudness of the four phrases, and of the bars inside each one. */
const SECTION_LEVEL: Readonly<Record<MusicSection, number>> = { statement: 0.84, answer: 0.92, breath: 0.72, lift: 1 };
const PHRASE_ARC = [0.92, 0.97, 1, 0.93] as const;

const scores = new WeakMap<MusicProfile, Score>();

/** Concert-pitch A4 plus a signed semitone offset. */
export function noteFreq(semitonesFromA4: number): number {
  return 440 * Math.pow(2, semitonesFromA4 / 12);
}

export function midiFrequency(pitch: number): number {
  return noteFreq(pitch - 69);
}

/** Named legacy areas resolve to the same score as their surrounding biome. */
export function resolveBiomePrefix(chunkName: string): string {
  const prefix = chunkName.split(" ")[0];
  return BIOME_PROFILES[prefix] ? prefix : BIOME_ALIASES[prefix] ?? "";
}

export function getProfileForBiome(chunkName: string): MusicProfile {
  return BIOME_PROFILES[resolveBiomePrefix(chunkName)] ?? DEFAULT_PROFILE;
}

export function getProfileForCity(cityName: string): MusicProfile {
  return CITY_PROFILES[cityName] ?? CITY_PROFILE;
}

export function getProfileForDungeon(dungeonId: string): MusicProfile {
  return DUNGEON_PROFILES[dungeonId] ?? DUNGEON_PROFILE;
}

export function getProfileForBoss(bossId: string): MusicProfile {
  return { ...BOSS_PROFILE, ...BOSS_OVERRIDES[bossId] };
}

/** Night plays the same tune lower and slower; weather and danger never touch the pace. */
export function getMusicTempo(profile: MusicProfile, isNight: boolean): number {
  return isNight ? profile.bpm * NIGHT_PACE : profile.bpm;
}

/** The written melody as MIDI pitches, without arrangement or randomness. */
export function buildMusicPhrase(profile: MusicProfile, isNight: boolean): number[] {
  const key = getKey(profile, isNight);
  return getScore(profile).theme.flatMap((bar) => bar.melody.map((note) => key + note.pitch));
}

/**
 * Sixteen bars make one verse: theme, its answer, the bridge, then the answer
 * again with everyone playing. Every second verse trades the soloists.
 */
export function buildMusicBar(
  profile: MusicProfile,
  barIndex: number,
  context: MusicContext,
): MusicBar {
  const score = getScore(profile);
  const phrase = Math.floor(barIndex / 4) % MUSIC_SECTIONS.length;
  const section = MUSIC_SECTIONS[phrase];
  const verse = Math.floor(barIndex / 16);
  const swapped = verse % 2 === 1;
  const barInPhrase = barIndex % 4;
  const bar = section === "breath" ? score.bridge[barInPhrase]
    : score.theme[section === "statement" ? barInPhrase : barInPhrase + 4];

  const combat = context.kind === "battle" || context.kind === "boss";
  const solemn = context.kind === "defeat" || context.kind === "ending" || context.kind === "title";
  const storm = context.kind === "biome"
    && (context.weather === WeatherType.Storm || context.weather === WeatherType.Sandstorm);
  const danger = combat && context.pressure >= DANGER_PRESSURE;
  const quiet = !combat
    && (context.isNight || context.weather === WeatherType.Snow || context.weather === WeatherType.Fog);
  const full = section === "lift" || combat;
  const level = (combat ? 0.95 : SECTION_LEVEL[section]) * PHRASE_ARC[barInPhrase] * (quiet ? 0.72 : 1);
  const key = getKey(profile, context.isNight);
  const notes: MusicNote[] = [];
  const add = (
    role: MusicRole, instrument: InstrumentId, pitch: number,
    offsetBeats: number, durationBeats: number, velocity: number,
  ): void => {
    notes.push({ role, instrument, pitch, offsetBeats, durationBeats, velocity });
  };

  const answering = section === "answer" || section === "breath";
  const [soloist, second] = answering !== swapped
    ? [profile.partner, profile.lead] : [profile.lead, profile.partner];
  for (const note of bar.melody) {
    const downbeat = note.beat % 1 === 0 ? 1 : 0.9;
    add("lead", soloist, key + note.pitch, note.beat, note.length, level * downbeat);
  }
  if ((full && !quiet) || danger || (swapped && section === "answer")) {
    for (const note of harmonize(bar.melody, bar.chords)) {
      add("counter", second, key + note.pitch, note.beat, note.length, level * (danger ? 0.62 : 0.5));
    }
  }

  for (const chord of bar.chords) {
    const roots = placeTones(chord, key);
    for (const pitch of roots.pad) {
      add("pad", profile.pad, pitch, chord.beat, chord.length, level * (section === "breath" ? 0.5 : 0.4));
    }
    if (section === "lift" && !quiet && !combat) {
      // A high held third gives the last phrase its shine.
      add("pad", profile.pad, liftAbove(key + chord.tones[1], 72), chord.beat, chord.length, level * 0.2);
    }
    for (const [beat, tones, accent] of FIGURES[section === "breath" && !combat ? "sparse" : profile.accompaniment][profile.meter]) {
      if (beat < chord.beat || beat >= chord.beat + chord.length) continue;
      if (quiet && beat % 1 !== 0) continue;
      const ring = rings(profile.figure) ? chord.beat + chord.length - beat : 0.5;
      tones.forEach((tone, strum) => {
        add("figure", profile.figure, stackTone(roots.figure, tone), beat + strum * 0.018, ring,
          level * accent * (tones.length > 1 ? 0.4 : 0.55));
      });
    }
    const line = BASS_LINES[combat ? "drive" : section === "breath" || quiet ? "hold" : profile.bassStyle][profile.meter];
    for (const [beat, tone, length] of line) {
      const start = Math.max(beat, chord.beat);
      const end = Math.min(beat + length, chord.beat + chord.length);
      if (end <= start) continue;
      const pitch = tone === 0 ? roots.bass : tone === 2 ? roots.bass + 12
        : liftAbove(key + chord.tones[2], roots.bass);
      add("bass", profile.bass, pitch, start, end - start, level * (beat === 0 ? 0.8 : 0.66));
    }
  }

  if (!solemn && !quiet) {
    const root = liftAbove(key + bar.chords[0].tones[0], 38);
    const beat = (steps: readonly DrumStep[], strength: number): void => {
      for (const [drum, beats, accent] of steps) {
        for (const offset of beats) add("percussion", drum, root, offset, 1, accent * strength);
      }
    };
    // The drums wait for the tune to be known, and rest in the bridge.
    if (combat || (section !== "breath" && (barIndex >= 4 || storm))) {
      beat(GROOVES[profile.percussion][profile.meter], combat ? 0.9 : 1);
    }
    if (danger || storm) beat(URGENT_GROOVE[profile.meter], danger ? 0.85 : 0.6);
    if (barInPhrase === 0 && (section === "lift" || (combat && section === "statement"))) {
      add("percussion", "cymbal", root, 0, 1, combat ? 0.7 : 0.35);
    }
  }
  return { section, beats: score.beats, notes: notes.sort((a, b) => a.offsetBeats - b.offsetBeats) };
}

/** A short brass flourish in D major with a rolled harp chord to finish. */
export function buildVictoryFanfare(): readonly MusicNote[] {
  const notes: MusicNote[] = [];
  const add = (
    role: MusicRole, instrument: InstrumentId, pitches: readonly number[],
    offsetBeats: number, durationBeats: number, velocity: number,
  ): void => {
    for (const pitch of pitches) notes.push({ role, instrument, pitch, offsetBeats, durationBeats, velocity });
  };
  add("lead", "brass", [69], 0, 0.3, 0.8);
  add("lead", "brass", [69], 0.33, 0.3, 0.75);
  add("lead", "brass", [69], 0.67, 0.3, 0.8);
  add("lead", "brass", [74], 1, 1, 1);
  add("counter", "horn", [62, 66], 1, 1, 0.6);
  add("lead", "brass", [72], 2, 0.66, 0.9);
  add("counter", "horn", [60, 64], 2, 0.66, 0.6);
  add("lead", "brass", [76], 2.67, 0.33, 0.9);
  add("counter", "horn", [64, 67], 2.67, 0.33, 0.6);
  add("lead", "brass", [78], 3, 2.5, 1);
  add("counter", "horn", [62, 69], 3, 2.5, 0.65);
  add("pad", "strings", [57, 62, 66, 74], 3, 2.6, 0.5);
  add("bass", "lowStrings", [50], 1, 1, 0.8);
  add("bass", "lowStrings", [48], 2, 1, 0.8);
  add("bass", "lowStrings", [38, 50], 3, 2.5, 0.8);
  [62, 66, 69, 74, 78, 81, 86].forEach((pitch, index) =>
    add("figure", "harp", [pitch], 3 + index * 0.08, 2.4, 0.5));
  for (const beat of [0, 1, 2, 3]) add("percussion", "timpani", [beat === 2 ? 48 : 50], beat, 1, 0.6);
  add("percussion", "cymbal", [50], 3, 1, 0.8);
  return notes;
}

/** Read live party resources without retaining actors or altering combat. */
export function getMusicPressure(
  party: readonly { readonly currentHp: number; readonly maxHp: number }[],
): number {
  let hp = 0;
  let maximum = 0;
  for (const actor of party) {
    hp += actor.currentHp;
    maximum += actor.maxHp;
  }
  return maximum > 0 ? Math.max(0, Math.min(1, 1 - hp / maximum)) : 0;
}

function getKey(profile: MusicProfile, isNight: boolean): number {
  return profile.key + (isNight ? NIGHT_TRANSPOSE : 0);
}

function getScore(profile: MusicProfile): Score {
  let score = scores.get(profile);
  if (!score) {
    score = parseScore(profile);
    scores.set(profile, score);
  }
  return score;
}

/** Follow the melody a third to a sixth below, always on a note of the chord. */
function harmonize(melody: readonly MelodyNote[], chords: readonly Chord[]): MelodyNote[] {
  return melody.filter((note) => note.length >= 1).map((note) => {
    const chord = chords.find(({ beat, length }) => note.beat >= beat && note.beat < beat + length) ?? chords[0];
    const below = chord.tones.map((tone) => note.pitch - 3 - wrapPitch(note.pitch - 3 - tone));
    return { ...note, pitch: Math.max(...below) };
  });
}

function placeTones(chord: Chord, key: number): {
  readonly bass: number; readonly pad: readonly number[]; readonly figure: readonly number[];
} {
  const [root, third, fifth] = chord.tones;
  const low = liftAbove(key + root, LOWEST_FIGURE);
  return {
    bass: liftAbove(key + root, LOWEST_BASS),
    // Every tone takes the octave nearest one center, so chords flow instead of jumping.
    pad: chord.tones.map((tone) => liftAbove(key + tone, PAD_CENTER - 6)),
    figure: [low, low + wrapPitch(third - root), low + wrapPitch(fifth - root)],
  };
}

/** Count chord tones upward: 0 root, 1 third, 2 fifth, 3 the octave and so on. */
function stackTone(tones: readonly number[], index: number): number {
  return tones[index % tones.length] + Math.floor(index / tones.length) * 12;
}

/** The same pitch class in the octave that starts at `floor`. */
function liftAbove(pitch: number, floor: number): number {
  return floor + wrapPitch(pitch - floor);
}

function rings(instrument: TonalInstrumentId): boolean {
  const definition = INSTRUMENTS[instrument];
  return definition.kind === "struck" && definition.ring > 0.25;
}
