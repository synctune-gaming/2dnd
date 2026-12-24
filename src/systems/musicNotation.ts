import {
  METERS,
  MODES,
  type Mode,
  type MusicTheme,
} from "../data/musicTypes";

export interface MelodyNote {
  /** Semitones from the melody's first degree. */
  readonly pitch: number;
  readonly beat: number;
  readonly length: number;
}

export interface Chord {
  readonly beat: number;
  readonly length: number;
  /** Root, third and fifth as semitones above the first degree, from 0 to 11. */
  readonly tones: readonly [root: number, third: number, fifth: number];
}

export interface ScoreBar {
  readonly melody: readonly MelodyNote[];
  readonly chords: readonly Chord[];
}

export interface Score {
  readonly beats: number;
  readonly theme: readonly ScoreBar[];
  readonly bridge: readonly ScoreBar[];
}

const NOTE_LENGTHS: Readonly<Record<string, number>> = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };
const NOTE = /^([#b]?)([0-7])([',]?)(?:([whqes])(\.?))?$/;
const CHORD = /^([#b]?)([1-7])([Mm]?)$/;

/** Read a written theme once; a mistake in the notation names itself instead of playing wrong. */
export function parseScore(source: MusicTheme): Score {
  const beats = METERS[source.meter];
  return {
    beats,
    theme: parseBars(source.theme, source.harmony, source, beats),
    bridge: parseBars(source.bridge, source.bridgeHarmony, source, beats),
  };
}

function parseBars(melody: string, harmony: string, source: MusicTheme, beats: number): ScoreBar[] {
  const melodyBars = melody.split("|");
  const harmonyBars = harmony.split("|");
  if (melodyBars.length !== harmonyBars.length) {
    throw new Error(`Music: ${melodyBars.length} melody bars but ${harmonyBars.length} harmony bars in "${melody}"`);
  }
  let length = 1;
  return melodyBars.map((bar, index) => {
    const notes: MelodyNote[] = [];
    let beat = 0;
    for (const token of bar.trim().split(/\s+/)) {
      const match = NOTE.exec(token);
      if (!match) throw new Error(`Music: cannot read note "${token}" in "${bar.trim()}"`);
      const [, accidental, degree, octave, letter, dot] = match;
      if (letter) length = NOTE_LENGTHS[letter] * (dot ? 1.5 : 1);
      if (degree !== "0") {
        notes.push({
          pitch: degreePitch(source.mode, Number(degree), accidental)
            + (octave === "'" ? 12 : octave === "," ? -12 : 0),
          beat, length,
        });
      }
      beat += length;
    }
    if (Math.abs(beat - beats) > 1e-6) {
      throw new Error(`Music: bar "${bar.trim()}" lasts ${beat} beats instead of ${beats}`);
    }
    return { melody: notes, chords: parseChords(harmonyBars[index].trim(), source.mode, source.meter) };
  });
}

function parseChords(bar: string, mode: Mode, meter: MusicTheme["meter"]): Chord[] {
  const names = bar.split("+");
  const beats = METERS[meter];
  if (names.length > 2) throw new Error(`Music: more than two chords in "${bar}"`);
  const first = names.length === 1 ? beats : meter === "3/4" ? 2 : beats / 2;
  return names.map((name, index) => {
    const match = CHORD.exec(name);
    if (!match) throw new Error(`Music: cannot read chord "${name}"`);
    const [, accidental, degreeName, quality] = match;
    const degree = Number(degreeName);
    const root = degreePitch(mode, degree, accidental);
    const third = quality ? root + (quality === "M" ? 4 : 3) : degreePitch(mode, degree + 2, "");
    const fifth = quality ? root + 7 : degreePitch(mode, degree + 4, "");
    return {
      beat: index === 0 ? 0 : first,
      length: index === 0 ? first : beats - first,
      tones: [wrapPitch(root), wrapPitch(third), wrapPitch(fifth)],
    };
  });
}

function degreePitch(mode: Mode, degree: number, accidental: string): number {
  const scale = MODES[mode];
  const index = degree - 1;
  return scale[index % 7] + Math.floor(index / 7) * 12 + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0);
}

export function wrapPitch(pitch: number): number {
  return ((pitch % 12) + 12) % 12;
}
