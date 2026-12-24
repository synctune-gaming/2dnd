import {
  INSTRUMENTS,
  type DrumInstrument,
  type InstrumentDefinition,
  type InstrumentId,
  type StruckInstrument,
  type SustainedInstrument,
} from "../data/instruments";
import { createSeededRandom } from "../utils/seededRandom";

export const SAMPLE_RATE = 32000;
const LOOP_SAMPLES = 1 << 16;
const HIGHEST_PARTIAL = 11000;
const MIDDLE_C = 261.63;
/** Cents of pitch spread below which an instrument is a single player. */
const SOLO_SPREAD = 8;
const MIN_LEVEL = 0.0008;

export interface RenderedTone {
  readonly left: Float32Array;
  readonly right: Float32Array;
  readonly loops: boolean;
}

export function getInstrument(id: InstrumentId): InstrumentDefinition {
  return INSTRUMENTS[id];
}

/** Synthesize one stereo sample. The same instrument and pitch always give the same sound. */
export function renderTone(id: InstrumentId, frequency: number): RenderedTone {
  const instrument = getInstrument(id);
  const random = createSeededRandom(Math.round(frequency * 16) + 1, id);
  if (instrument.kind === "sustained") return renderSustained(instrument, frequency, random);
  return instrument.kind === "struck"
    ? renderStruck(instrument, frequency, random)
    : renderDrum(instrument, random);
}

/**
 * Spread each harmonic over nearby frequency bins with random phases, then
 * transform once. Every bin completes whole cycles, so the loop has no seam,
 * and the real and imaginary halves are two independent stereo channels.
 */
function renderSustained(
  instrument: SustainedInstrument,
  frequency: number,
  random: () => number,
): RenderedTone {
  const real = new Float32Array(LOOP_SAMPLES);
  const imaginary = new Float32Array(LOOP_SAMPLES);
  const binWidth = SAMPLE_RATE / LOOP_SAMPLES;
  const addBin = (bin: number, level: number): void => {
    const phase = random() * Math.PI * 2;
    real[bin] += Math.cos(phase) * level;
    imaginary[bin] += Math.sin(phase) * level;
  };
  for (let harmonic = 1; harmonic * frequency < HIGHEST_PARTIAL; harmonic++) {
    const center = harmonic * frequency;
    let level = Math.pow(harmonic, -instrument.rolloff) / (1 + Math.pow(center / instrument.brightness, 4));
    if (harmonic % 2 === 0) level *= instrument.even ?? 1;
    let resonance = 1;
    for (const { frequency: peak, width, gain } of instrument.formants) {
      resonance += gain * Math.exp(-0.5 * ((center - peak) / width) ** 2);
    }
    level *= resonance;
    if (level < MIN_LEVEL) continue;
    const deviation = Math.max(binWidth * 0.35, center * (Math.pow(2, instrument.spread / 1200) - 1));
    const first = Math.max(1, Math.floor((center - deviation * 3) / binWidth));
    const last = Math.min(LOOP_SAMPLES / 2 - 1, Math.ceil((center + deviation * 3) / binWidth));
    const normalize = level / Math.sqrt(deviation / binWidth);
    for (let bin = first; bin <= last; bin++) {
      const weight = Math.exp(-0.5 * ((bin * binWidth - center) / deviation) ** 2) * normalize;
      addBin(bin, weight);
      addBin(LOOP_SAMPLES - bin, weight);
    }
  }
  if (instrument.breath) {
    const first = Math.floor(frequency * 1.5 / binWidth);
    const last = Math.floor(6500 / binWidth);
    const level = instrument.breath / Math.sqrt(last - first);
    for (let bin = first; bin < last; bin++) {
      addBin(bin, level);
      addBin(LOOP_SAMPLES - bin, level);
    }
  }
  transform(real, imaginary);
  if (instrument.spread < SOLO_SPREAD) {
    // A section fills the stage; one player stands in one place.
    for (let index = 0; index < LOOP_SAMPLES; index++) {
      imaginary[index] = real[index] * 0.92 + imaginary[index] * 0.39;
    }
  }
  scaleToLoudness(real, imaginary, 0.25);
  return { left: real, right: imaginary, loops: true };
}

function renderStruck(
  instrument: StruckInstrument,
  frequency: number,
  random: () => number,
): RenderedTone {
  // Short strings die sooner than long ones.
  const ring = instrument.ring * Math.min(1.8, Math.pow(MIDDLE_C / frequency, 0.45));
  const length = Math.ceil(Math.min(3.2, ring * 4 + 0.05) * SAMPLE_RATE);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const strings = instrument.pair
    ? [Math.pow(2, -instrument.pair / 2400), Math.pow(2, instrument.pair / 2400)]
    : [1];
  const addPartial = (ratio: number, level: number, decay: number): void => {
    if (ratio * frequency > HIGHEST_PARTIAL || Math.abs(level) < MIN_LEVEL) return;
    strings.forEach((detune, index) => {
      const pan = strings.length === 1 ? 0.5 : index === 0 ? 0.36 : 0.64;
      addDecay(left, right, ratio * frequency * detune, level / strings.length, decay, pan, random() * 0.6);
    });
  };
  if (instrument.partials) {
    for (const [ratio, level, share] of instrument.partials) addPartial(ratio, level, ring * share);
  } else {
    const pluck = instrument.pluck ?? 0.25;
    const rolloff = instrument.rolloff ?? 1.4;
    for (let harmonic = 1; harmonic <= 28; harmonic++) {
      const stretch = Math.sqrt(1 + (instrument.inharmonicity ?? 0) * harmonic * harmonic);
      addPartial(
        harmonic * stretch,
        Math.sin(Math.PI * harmonic * pluck) * Math.pow(harmonic, -rolloff),
        ring / (1 + (harmonic - 1) * 0.32),
      );
    }
  }
  if (instrument.knock) {
    addNoise(left, right, { level: instrument.knock, ring: 0.007, low: 250, high: 3200 }, random);
  }
  finishDecay(left, right);
  scaleToPeak(left, right, 0.8);
  return { left, right, loops: false };
}

function renderDrum(instrument: DrumInstrument, random: () => number): RenderedTone {
  const length = Math.ceil(instrument.seconds * SAMPLE_RATE);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  for (const [frequency, level, ring] of instrument.modes) {
    const drop = instrument.drop ?? 0;
    let phase = 0;
    for (let index = 0; index < length; index++) {
      const time = index / SAMPLE_RATE;
      phase += (Math.PI * 2 * frequency * (1 + drop * Math.exp(-time / 0.028))) / SAMPLE_RATE;
      const value = Math.sin(phase) * level * Math.exp(-time / ring);
      left[index] += value;
      right[index] += value;
    }
  }
  if (instrument.noise) addNoise(left, right, instrument.noise, random);
  finishDecay(left, right);
  scaleToPeak(left, right, 0.8);
  return { left, right, loops: false };
}

/** Add an exponentially decaying sine with a rotating phasor instead of one Math.sin per sample. */
function addDecay(
  left: Float32Array, right: Float32Array,
  frequency: number, level: number, ring: number, pan: number, phase: number,
): void {
  const step = (Math.PI * 2 * frequency) / SAMPLE_RATE;
  const decay = Math.exp(-1 / (ring * SAMPLE_RATE));
  const turnReal = Math.cos(step) * decay;
  const turnImaginary = Math.sin(step) * decay;
  let x = Math.cos(phase) * level;
  let y = Math.sin(phase) * level;
  const leftLevel = Math.cos(pan * Math.PI / 2) * Math.SQRT2;
  const rightLevel = Math.sin(pan * Math.PI / 2) * Math.SQRT2;
  const end = Math.min(left.length, Math.ceil(ring * 8 * SAMPLE_RATE));
  for (let index = 0; index < end; index++) {
    left[index] += y * leftLevel;
    right[index] += y * rightLevel;
    const next = x * turnReal - y * turnImaginary;
    y = x * turnImaginary + y * turnReal;
    x = next;
  }
}

function addNoise(
  left: Float32Array, right: Float32Array,
  noise: NonNullable<DrumInstrument["noise"]>, random: () => number,
): void {
  const highPass = Math.exp(-2 * Math.PI * noise.low / SAMPLE_RATE);
  const lowPass = 1 - Math.exp(-2 * Math.PI * Math.min(noise.high, SAMPLE_RATE * 0.45) / SAMPLE_RATE);
  const swell = noise.swell ?? 0.0008;
  for (const channel of [left, right]) {
    let smooth = 0;
    let rumble = 0;
    const end = Math.min(channel.length, Math.ceil((noise.ring * 8 + swell) * SAMPLE_RATE));
    for (let index = 0; index < end; index++) {
      const time = index / SAMPLE_RATE;
      smooth += lowPass * (random() * 2 - 1 - smooth);
      rumble = highPass * rumble + (1 - highPass) * smooth;
      const envelope = time < swell ? time / swell : Math.exp(-(time - swell) / noise.ring);
      channel[index] += (smooth - rumble) * envelope * noise.level;
    }
  }
}

/** Fade both ends so neither the strike nor the cut-off tail clicks. */
function finishDecay(left: Float32Array, right: Float32Array): void {
  const attack = Math.round(0.0015 * SAMPLE_RATE);
  const release = Math.min(left.length, Math.round(0.06 * SAMPLE_RATE));
  for (const channel of [left, right]) {
    for (let index = 0; index < attack; index++) channel[index] *= index / attack;
    for (let index = 0; index < release; index++) channel[channel.length - 1 - index] *= index / release;
  }
}

function scaleToPeak(left: Float32Array, right: Float32Array, target: number): void {
  let peak = 0;
  for (let index = 0; index < left.length; index++) {
    peak = Math.max(peak, Math.abs(left[index]), Math.abs(right[index]));
  }
  scale(left, right, peak > 0 ? target / peak : 0);
}

function scaleToLoudness(left: Float32Array, right: Float32Array, target: number): void {
  let energy = 0;
  for (let index = 0; index < left.length; index++) energy += left[index] ** 2 + right[index] ** 2;
  scale(left, right, energy > 0 ? target / Math.sqrt(energy / (left.length * 2)) : 0);
}

function scale(left: Float32Array, right: Float32Array, factor: number): void {
  for (let index = 0; index < left.length; index++) {
    left[index] *= factor;
    right[index] *= factor;
  }
}

/** In-place radix-2 Fourier transform; the caller normalizes the level. */
function transform(real: Float32Array, imaginary: Float32Array): void {
  const size = real.length;
  for (let index = 1, target = 0; index < size; index++) {
    let bit = size >> 1;
    for (; target & bit; bit >>= 1) target ^= bit;
    target ^= bit;
    if (index < target) {
      [real[index], real[target]] = [real[target], real[index]];
      [imaginary[index], imaginary[target]] = [imaginary[target], imaginary[index]];
    }
  }
  for (let span = 1; span < size; span *= 2) {
    const angle = Math.PI / span;
    for (let group = 0; group < span; group++) {
      const cosine = Math.cos(angle * group);
      const sine = Math.sin(angle * group);
      for (let low = group; low < size; low += span * 2) {
        const high = low + span;
        const x = real[high] * cosine - imaginary[high] * sine;
        const y = real[high] * sine + imaginary[high] * cosine;
        real[high] = real[low] - x;
        imaginary[high] = imaginary[low] - y;
        real[low] += x;
        imaginary[low] += y;
      }
    }
  }
}

/** Stereo impulse response of a stone hall: a few early echoes, then a tail that darkens as it fades. */
export function renderHall(sampleRate: number, seconds = 2.8): readonly [Float32Array, Float32Array] {
  const random = createSeededRandom(0x4a11, "hall");
  const length = Math.max(1, Math.floor(sampleRate * seconds));
  const channels = [new Float32Array(length), new Float32Array(length)] as const;
  let energy = 0;
  channels.forEach((channel, side) => {
    let smooth = 0;
    const start = Math.floor(sampleRate * 0.022);
    for (let index = start; index < length; index++) {
      const progress = (index - start) / (length - start);
      const cutoff = 0.55 * Math.pow(1 - progress, 1.6) + 0.06;
      smooth += cutoff * (random() * 2 - 1 - smooth);
      const bloom = Math.min(1, (index - start) / (sampleRate * 0.035));
      channel[index] = smooth * bloom * Math.exp(-6.2 * progress) * (1 - progress);
    }
    for (const [time, level] of [[0.013, 0.5], [0.021, 0.4], [0.034, 0.34], [0.047, 0.26]] as const) {
      const index = Math.floor(sampleRate * (time + side * 0.0031));
      if (index < length) channel[index] += level;
    }
    for (const value of channel) energy += value * value;
  });
  const factor = energy > 0 ? 1 / Math.sqrt(energy / 2) : 0;
  scale(channels[0], channels[1], factor);
  return channels;
}
