import { getInstrument, renderTone, SAMPLE_RATE } from "./instrumentSynthesis";
import type { InstrumentId } from "../data/instruments";
import { midiFrequency } from "./music";

/** Neighbouring notes share a sample, so nothing is stretched by more than a tone. */
const ZONE_SEMITONES = 4;
const MAX_SAMPLES = 96;

export interface BankSample {
  readonly buffer: AudioBuffer;
  readonly loops: boolean;
  readonly rate: number;
}

interface StoredSample {
  readonly buffer: AudioBuffer;
  readonly loops: boolean;
}

/** Synthesizes instrument samples on first use and keeps the most recent ones. */
export class InstrumentBank {
  private readonly samples = new Map<string, StoredSample>();

  public constructor(private readonly context: BaseAudioContext) {}

  public get size(): number { return this.samples.size; }

  public has(instrument: InstrumentId, pitch: number): boolean {
    return this.samples.has(sampleKey(instrument, samplePitch(instrument, pitch)));
  }

  public get(instrument: InstrumentId, pitch: number): BankSample {
    const source = samplePitch(instrument, pitch);
    const key = sampleKey(instrument, source);
    const sample = this.samples.get(key) ?? this.render(instrument, source);
    // Reinsert so the map stays ordered from least to most recently used.
    this.samples.delete(key);
    this.samples.set(key, sample);
    if (this.samples.size > MAX_SAMPLES) {
      for (const oldest of this.samples.keys()) {
        this.samples.delete(oldest);
        break;
      }
    }
    return { ...sample, rate: source === 0 ? 1 : Math.pow(2, (pitch - source) / 12) };
  }

  private render(instrument: InstrumentId, pitch: number): StoredSample {
    const tone = renderTone(instrument, midiFrequency(pitch));
    const buffer = this.context.createBuffer(2, tone.left.length, SAMPLE_RATE);
    buffer.getChannelData(0).set(tone.left);
    buffer.getChannelData(1).set(tone.right);
    return { buffer, loops: tone.loops };
  }
}

function samplePitch(instrument: InstrumentId, pitch: number): number {
  return getInstrument(instrument).kind === "drum" ? 0 : Math.round(pitch / ZONE_SEMITONES) * ZONE_SEMITONES;
}

function sampleKey(instrument: InstrumentId, pitch: number): string {
  return `${instrument}:${pitch}`;
}
