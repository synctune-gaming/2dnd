/** Resonance peak of an instrument body or a sung vowel. */
export interface Formant {
  readonly frequency: number;
  readonly width: number;
  readonly gain: number;
}

interface InstrumentBase {
  /** Level in the mix, so parts can be written with musical velocities only. */
  readonly gain: number;
}

/** Bowed, blown and sung tones: a seamless loop shaped by a live envelope. */
export interface SustainedInstrument extends InstrumentBase {
  readonly kind: "sustained";
  /** Harmonic k falls as 1 / k^rolloff before the formants. */
  readonly rolloff: number;
  /** Multiplier for even harmonics; closed pipes and reeds have weak ones. */
  readonly even?: number;
  readonly formants: readonly Formant[];
  readonly brightness: number;
  /** Pitch spread in cents: a few for a soloist, tens for a section. */
  readonly spread: number;
  readonly breath?: number;
  readonly attack: number;
  readonly release: number;
  /** Vibrato depth in cents, reached only on held notes. */
  readonly vibrato?: number;
}

/** Plucked, hammered and struck tones: every partial rings out on its own. */
export interface StruckInstrument extends InstrumentBase {
  readonly kind: "struck";
  /** Pluck point along the string; omitted instruments list their own partials. */
  readonly pluck?: number;
  readonly rolloff?: number;
  readonly partials?: readonly (readonly [ratio: number, level: number, ring: number])[];
  /** Seconds for the fundamental at middle C to fall by 1/e. */
  readonly ring: number;
  readonly inharmonicity?: number;
  /** Cents between paired strings. */
  readonly pair?: number;
  readonly knock?: number;
}

/** Drums and metal: tuned modes plus shaped noise, played at one pitch. */
export interface DrumInstrument extends InstrumentBase {
  readonly kind: "drum";
  readonly seconds: number;
  readonly modes: readonly (readonly [frequency: number, level: number, ring: number])[];
  /** How far the skin's pitch falls after the hit. */
  readonly drop?: number;
  readonly noise?: {
    readonly level: number; readonly ring: number; readonly low: number; readonly high: number;
    readonly swell?: number;
  };
}

export type InstrumentDefinition = SustainedInstrument | StruckInstrument | DrumInstrument;

const formant = (frequency: number, width: number, gain: number): Formant => ({ frequency, width, gain });

export const INSTRUMENTS = {
  strings: {
    kind: "sustained", gain: 0.3, rolloff: 1.25, brightness: 5000, spread: 17, attack: 0.28, release: 0.55,
    formants: [formant(480, 260, 1.2), formant(1150, 500, 0.8), formant(2600, 900, 0.5)],
  },
  lowStrings: {
    kind: "sustained", gain: 0.42, rolloff: 1.2, brightness: 2300, spread: 13, attack: 0.14, release: 0.4,
    formants: [formant(220, 130, 1.3), formant(600, 300, 0.8)],
  },
  violin: {
    kind: "sustained", gain: 0.34, rolloff: 1.1, brightness: 6000, spread: 3.5, attack: 0.09, release: 0.22, vibrato: 16,
    formants: [formant(530, 180, 1.3), formant(1200, 400, 1), formant(2700, 700, 0.9)],
  },
  cello: {
    kind: "sustained", gain: 0.44, rolloff: 1.1, brightness: 3600, spread: 3.5, attack: 0.1, release: 0.28, vibrato: 14,
    formants: [formant(250, 120, 1.2), formant(620, 260, 1), formant(1500, 500, 0.6)],
  },
  flute: {
    kind: "sustained", gain: 0.36, rolloff: 2, brightness: 4800, spread: 3, breath: 0.05, attack: 0.07, release: 0.16,
    vibrato: 12, formants: [formant(800, 500, 0.7)],
  },
  oboe: {
    kind: "sustained", gain: 0.3, rolloff: 1.05, brightness: 5600, spread: 2.5, attack: 0.05, release: 0.14, vibrato: 11,
    formants: [formant(1100, 300, 2), formant(2900, 600, 0.9)],
  },
  clarinet: {
    kind: "sustained", gain: 0.36, rolloff: 1.3, even: 0.16, brightness: 3900, spread: 2.5, breath: 0.015,
    attack: 0.06, release: 0.15, vibrato: 5, formants: [formant(1500, 600, 0.6)],
  },
  horn: {
    kind: "sustained", gain: 0.44, rolloff: 1.35, brightness: 2000, spread: 6, attack: 0.09, release: 0.28, vibrato: 4,
    formants: [formant(440, 220, 1.6)],
  },
  brass: {
    kind: "sustained", gain: 0.32, rolloff: 0.95, brightness: 4200, spread: 10, attack: 0.05, release: 0.2, vibrato: 5,
    formants: [formant(620, 300, 1), formant(1250, 500, 1.1)],
  },
  choir: {
    kind: "sustained", gain: 0.34, rolloff: 1.2, brightness: 4000, spread: 20, breath: 0.02, attack: 0.4, release: 0.8,
    formants: [formant(620, 130, 3), formant(1060, 160, 1.6), formant(2600, 300, 0.6)],
  },
  reed: {
    kind: "sustained", gain: 0.27, rolloff: 0.95, brightness: 4800, spread: 7, attack: 0.05, release: 0.12, vibrato: 6,
    formants: [formant(900, 500, 0.8), formant(2100, 700, 0.6)],
  },
  glass: {
    kind: "sustained", gain: 0.3, rolloff: 2.6, brightness: 3600, spread: 9, attack: 0.5, release: 1, formants: [],
  },
  harp: { kind: "struck", gain: 0.38, pluck: 0.36, rolloff: 1.3, ring: 1.1, knock: 0.05 },
  lute: { kind: "struck", gain: 0.44, pluck: 0.17, rolloff: 1.15, ring: 0.6, knock: 0.12, pair: 3 },
  dulcimer: { kind: "struck", gain: 0.36, pluck: 0.12, rolloff: 1.2, ring: 0.95, knock: 0.08, pair: 5 },
  piano: { kind: "struck", gain: 0.44, pluck: 0.125, rolloff: 1.4, ring: 1.3, knock: 0.06, inharmonicity: 0.0004, pair: 1.5 },
  pizzicato: { kind: "struck", gain: 0.5, pluck: 0.24, rolloff: 1.4, ring: 0.17, knock: 0.12 },
  spiccato: { kind: "struck", gain: 1.15, pluck: 0.07, rolloff: 0.95, ring: 0.13, knock: 0.2, pair: 9 },
  marimba: { kind: "struck", gain: 0.5, ring: 0.32, knock: 0.08, partials: [[1, 1, 1], [3.93, 0.22, 0.35], [9.4, 0.06, 0.15]] },
  kalimba: { kind: "struck", gain: 0.42, ring: 0.7, knock: 0.08, partials: [[1, 1, 1], [2, 0.12, 0.7], [5.4, 0.12, 0.2]] },
  celesta: { kind: "struck", gain: 0.3, ring: 1.2, knock: 0.03, partials: [[1, 1, 1], [2, 0.12, 0.7], [4, 0.2, 0.45], [6.7, 0.05, 0.2]] },
  bells: {
    kind: "struck", gain: 0.26, ring: 1.7,
    partials: [[0.5, 0.4, 1.3], [1, 1, 1], [1.19, 0.28, 0.8], [1.5, 0.22, 0.7], [2, 0.6, 0.6], [2.74, 0.18, 0.4], [3.76, 0.1, 0.25]],
  },
  timpani: {
    kind: "struck", gain: 0.62, ring: 0.42, knock: 0.25,
    partials: [[1, 1, 1], [1.5, 0.5, 0.7], [1.98, 0.32, 0.5], [2.44, 0.18, 0.4]],
  },
  taiko: {
    kind: "drum", gain: 0.5, seconds: 1.3, drop: 0.55, modes: [[62, 1, 0.34], [104, 0.4, 0.17], [151, 0.2, 0.1]],
    noise: { level: 0.28, ring: 0.03, low: 150, high: 1800 },
  },
  frameDrum: {
    kind: "drum", gain: 0.42, seconds: 0.7, drop: 0.3, modes: [[96, 1, 0.16], [162, 0.4, 0.09], [231, 0.2, 0.06]],
    noise: { level: 0.2, ring: 0.025, low: 300, high: 2600 },
  },
  tek: {
    kind: "drum", gain: 0.24, seconds: 0.3, modes: [[410, 0.7, 0.035], [890, 0.5, 0.025]],
    noise: { level: 0.7, ring: 0.028, low: 1200, high: 6000 },
  },
  snare: {
    kind: "drum", gain: 0.24, seconds: 0.45, modes: [[186, 0.7, 0.06], [330, 0.4, 0.04]],
    noise: { level: 0.9, ring: 0.075, low: 900, high: 6500 },
  },
  shaker: {
    kind: "drum", gain: 0.1, seconds: 0.22, modes: [],
    noise: { level: 1, ring: 0.035, low: 4200, high: 10000, swell: 0.018 },
  },
  cymbal: {
    kind: "drum", gain: 0.17, seconds: 2.4, modes: [],
    noise: { level: 1, ring: 0.6, low: 2600, high: 11000 },
  },
  anvil: {
    kind: "drum", gain: 0.11, seconds: 0.9, modes: [[1240, 1, 0.16], [2110, 0.7, 0.12], [3380, 0.5, 0.09], [4710, 0.3, 0.05]],
    noise: { level: 0.3, ring: 0.01, low: 2500, high: 8000 },
  },
} as const satisfies Readonly<Record<string, InstrumentDefinition>>;

export type InstrumentId = keyof typeof INSTRUMENTS;

export type DrumId = {
  [Id in InstrumentId]: (typeof INSTRUMENTS)[Id]["kind"] extends "drum" ? Id : never
}[InstrumentId];
export type TonalInstrumentId = Exclude<InstrumentId, DrumId>;
