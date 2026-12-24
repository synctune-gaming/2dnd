import type { DrumId, TonalInstrumentId } from "./instruments";

export type MusicTrackKind =
  | "biome" | "dungeon" | "battle" | "boss" | "city" | "title" | "ending" | "defeat";

export const MUSIC_SECTIONS = ["statement", "answer", "breath", "lift"] as const;
export type MusicSection = typeof MUSIC_SECTIONS[number];

/** Bar lengths in quarter notes; 6/8 counts two groups of three eighths. */
export const METERS = { "4/4": 4, "3/4": 3, "6/8": 3 } as const;
export type Meter = keyof typeof METERS;

export const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  hijaz: [0, 1, 4, 5, 7, 8, 10],
} as const satisfies Readonly<Record<string, readonly number[]>>;
export type Mode = keyof typeof MODES;

/**
 * Melodies are written bar by bar as scale degrees 1 to 7, `0` for a rest.
 * `'` and `,` move an octave up or down, `#` and `b` a semitone. A letter sets
 * the length (w h q e s, dotted with `.`) and stays in force until the next one.
 *
 * Harmony names one chord per bar by its scale degree, or two joined by `+`.
 * Chords follow the mode unless `M` or `m` asks for a major or minor third.
 */
export interface MusicTheme {
  readonly mode: Mode;
  readonly meter: Meter;
  /** Eight bars: a question of four, then its answer. */
  readonly theme: string;
  readonly harmony: string;
  /** Four contrasting bars that lead back to the theme. */
  readonly bridge: string;
  readonly bridgeHarmony: string;
}

export type AccompanimentStyle =
  | "arpeggio" | "strum" | "waltz" | "sparse" | "pulse" | "ostinato";
export type BassStyle = "hold" | "walk" | "drive";
export type PercussionStyle =
  | "none" | "folk" | "march" | "desert" | "forge" | "ritual" | "battle" | "boss";

export interface MusicProfile extends MusicTheme {
  /** MIDI note of the melody's first degree. */
  readonly key: number;
  /** Quarter notes per minute. */
  readonly bpm: number;
  readonly lead: TonalInstrumentId;
  /** Second soloist: answers the lead, then harmonizes with it. */
  readonly partner: TonalInstrumentId;
  readonly pad: TonalInstrumentId;
  readonly figure: TonalInstrumentId;
  readonly bass: TonalInstrumentId;
  readonly accompaniment: AccompanimentStyle;
  readonly bassStyle: BassStyle;
  readonly percussion: PercussionStyle;
  /** Reverb amount: about 0.2 in a street, 0.6 in a cavern. */
  readonly hall: number;
}

/** One hit or strum: when, which chord tones counted up from the bass, how hard. */
export type FigureStep = readonly [beat: number, tones: readonly number[], accent: number];
export type DrumStep = readonly [drum: DrumId | "timpani", beats: readonly number[], accent: number];
