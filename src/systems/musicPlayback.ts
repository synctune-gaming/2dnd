import { InstrumentBank } from "./instrumentBank";
import { getInstrument, renderHall } from "./instrumentSynthesis";
import { buildMusicBar, buildVictoryFanfare, getMusicTempo, MUSIC_ROLES } from "./music";
import type { MusicBar, MusicContext, MusicNote, MusicRole } from "./music";
import type { MusicProfile } from "../data/musicTypes";
import type { WeatherType } from "./weather";

const LOOKAHEAD_SECONDS = 0.15;
const SCHEDULER_INTERVAL_MS = 25;
const FADE_IN_SECONDS = 0.35;
const FADE_OUT_SECONDS = 0.9;
/** Longest stretch of synthesis per tick, so a new score never drops a frame. */
const PREPARE_BUDGET_MS = 6;
const FANFARE_BEAT_SECONDS = 0.46;
const FANFARE_SECONDS = 4.6;
/** Leaves room above the music for effects and dialogue. */
const OUTPUT_LEVEL = 0.36;
const HALL_LEVEL = 0.9;

/** Balance, stage position from -1 left to 1 right, and depth in the hall. The melody leads. */
const STAGE: Readonly<Record<MusicRole, { readonly level: number; readonly pan: number; readonly hall: number }>> = {
  lead: { level: 1.4, pan: -0.08, hall: 0.9 },
  counter: { level: 1.2, pan: 0.34, hall: 1.15 },
  pad: { level: 0.95, pan: 0, hall: 1.2 },
  figure: { level: 0.85, pan: -0.36, hall: 0.9 },
  bass: { level: 0.85, pan: 0.06, hall: 0.35 },
  percussion: { level: 0.6, pan: 0.12, hall: 0.8 },
};

interface MusicVoice {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly endTime: number;
}

interface MusicTrack {
  readonly gain: GainNode;
  /** Fades with the track, so a scene change leaves only the hall's own echo. */
  readonly send: GainNode;
  readonly seats: Readonly<Record<MusicRole, AudioNode>>;
  readonly nodes: readonly AudioNode[];
  readonly voices: Set<MusicVoice>;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

interface MusicLoop {
  readonly track: MusicTrack;
  readonly profile: MusicProfile;
  readonly secondsPerBeat: number;
  context: MusicContext;
  /** Audio time of the current bar's first beat, or null until its samples exist. */
  barTime: number | null;
  barIndex: number;
  bar: MusicBar;
  nextNote: number;
  next: MusicBar | null;
}

export interface MusicPlaybackSnapshot {
  readonly bar: number;
  readonly section: MusicBar["section"] | null;
  readonly pressure: number;
  readonly weather: WeatherType | null;
  readonly activeVoices: number;
  readonly activeTracks: number;
  readonly scheduling: boolean;
}

/** Audio-clock scheduling with bounded lookahead and explicitly owned voices/crossfades. */
export class ProceduralMusicPlayer {
  private readonly tracks = new Set<MusicTrack>();
  private readonly bank: InstrumentBank;
  private readonly output: DynamicsCompressorNode;
  private readonly air: BiquadFilterNode;
  private readonly trim: GainNode;
  private readonly hall: ConvolverNode;
  private current: MusicTrack | null = null;
  private loop: MusicLoop | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private paused = false;

  public constructor(
    private readonly context: AudioContext,
    destination: AudioNode,
  ) {
    this.bank = new InstrumentBank(context);
    this.output = context.createDynamicsCompressor();
    this.output.threshold.value = -16;
    this.output.knee.value = 14;
    this.output.ratio.value = 3;
    this.output.attack.value = 0.012;
    this.output.release.value = 0.28;
    this.trim = context.createGain();
    this.trim.gain.value = OUTPUT_LEVEL;
    this.air = context.createBiquadFilter();
    this.air.type = "highshelf";
    this.air.frequency.value = 2600;
    this.air.gain.value = 5;
    this.output.connect(this.air);
    this.air.connect(this.trim);
    this.trim.connect(destination);
    const [left, right] = renderHall(context.sampleRate);
    const response = context.createBuffer(2, left.length, context.sampleRate);
    response.getChannelData(0).set(left);
    response.getChannelData(1).set(right);
    this.hall = context.createConvolver();
    this.hall.normalize = false;
    this.hall.buffer = response;
    this.hall.connect(this.output);
    context.addEventListener("statechange", this.handleStateChange);
  }

  public get snapshot(): MusicPlaybackSnapshot {
    let activeVoices = 0;
    for (const track of this.tracks) activeVoices += track.voices.size;
    return {
      bar: this.loop?.barIndex ?? 0,
      section: this.loop?.bar.section ?? null,
      pressure: this.loop?.context.pressure ?? 0,
      weather: this.loop?.context.weather ?? null,
      activeVoices,
      activeTracks: this.tracks.size,
      scheduling: this.timer !== null,
    };
  }

  public play(profile: MusicProfile, context: MusicContext): void {
    if (this.context.state === "closed") return;
    this.retireCurrentTrack();
    const track = this.createTrack(profile.hall);
    const now = this.context.currentTime;
    track.gain.gain.setValueAtTime(0, now);
    track.gain.gain.linearRampToValueAtTime(1, now + FADE_IN_SECONDS);
    this.loop = {
      track, profile, context, secondsPerBeat: 60 / getMusicTempo(profile, context.isNight),
      barTime: null, barIndex: 0, bar: buildMusicBar(profile, 0, context), nextNote: 0, next: null,
    };
    this.startScheduler();
  }

  public setWeather(weather: WeatherType): void {
    if (this.loop && this.loop.context.weather !== weather) {
      this.loop.context = { ...this.loop.context, weather };
    }
  }

  public setPressure(pressure: number): void {
    if (this.loop && this.loop.context.pressure !== pressure) {
      this.loop.context = { ...this.loop.context, pressure };
    }
  }

  public setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.clearScheduler();
      for (const track of this.tracks) {
        for (const voice of [...track.voices]) this.releaseVoice(track, voice, true);
      }
    } else {
      this.startScheduler();
    }
  }

  public playVictory(): void {
    this.clearScheduler();
    this.retireCurrentTrack();
    if (this.context.state === "closed" || this.paused) return;
    const track = this.createTrack(0.36);
    track.gain.gain.setValueAtTime(1, this.context.currentTime);
    const start = this.context.currentTime + 0.05;
    for (const note of buildVictoryFanfare()) {
      this.scheduleVoice(track, note, start + note.offsetBeats * FANFARE_BEAT_SECONDS, FANFARE_BEAT_SECONDS);
    }
    track.cleanupTimer = setTimeout(() => this.releaseTrack(track), FANFARE_SECONDS * 1000);
  }

  public stop(): void {
    this.clearScheduler();
    this.loop = null;
    for (const track of [...this.tracks]) this.releaseTrack(track);
  }

  public destroy(): void {
    this.stop();
    this.hall.disconnect();
    this.output.disconnect();
    this.air.disconnect();
    this.trim.disconnect();
    this.context.removeEventListener("statechange", this.handleStateChange);
  }

  private readonly handleStateChange = (): void => {
    if (this.context.state === "closed") this.stop();
    else if (this.context.state === "running") this.startScheduler();
    else this.clearScheduler();
  };

  private startScheduler(): void {
    if (!this.loop || this.paused || this.context.state !== "running" || this.timer !== null) return;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), SCHEDULER_INTERVAL_MS);
  }

  private clearScheduler(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    const loop = this.loop;
    if (!loop || this.paused || this.context.state !== "running") return;
    const now = this.context.currentTime;
    this.releaseFinishedVoices(now);
    if (loop.barTime === null) {
      if (!this.prepare(loop.bar)) return;
      loop.barTime = now + 0.05;
    }
    const barSeconds = loop.bar.beats * loop.secondsPerBeat;
    // A throttled or resumed tab rejoins at the current bar instead of replaying what it missed.
    if (loop.barTime + barSeconds < now) {
      const missed = Math.floor((now - loop.barTime) / barSeconds);
      loop.barTime += missed * barSeconds;
      this.enterBar(loop, loop.barIndex + missed);
    }
    for (;;) {
      while (loop.nextNote < loop.bar.notes.length) {
        const note = loop.bar.notes[loop.nextNote];
        const time = loop.barTime + note.offsetBeats * loop.secondsPerBeat;
        if (time >= now + LOOKAHEAD_SECONDS) break;
        if (time >= now - 0.05) this.scheduleVoice(loop.track, note, Math.max(now, time), loop.secondsPerBeat);
        loop.nextNote++;
      }
      if (loop.barTime + barSeconds >= now + LOOKAHEAD_SECONDS) break;
      loop.barTime += barSeconds;
      this.enterBar(loop, loop.barIndex + 1);
    }
    loop.next ??= buildMusicBar(loop.profile, loop.barIndex + 1, loop.context);
    this.prepare(loop.next);
  }

  private enterBar(loop: MusicLoop, barIndex: number): void {
    loop.barIndex = barIndex;
    // Rebuilt here so weather and danger that changed mid-bar are heard from its first beat.
    loop.bar = buildMusicBar(loop.profile, barIndex, loop.context);
    loop.nextNote = 0;
    loop.next = null;
  }

  /** Synthesize the bar's missing samples within the budget; true once all exist. */
  private prepare(bar: MusicBar): boolean {
    const start = performance.now();
    for (const { instrument, pitch } of bar.notes) {
      if (this.bank.has(instrument, pitch)) continue;
      if (performance.now() - start >= PREPARE_BUDGET_MS) return false;
      this.bank.get(instrument, pitch);
    }
    return true;
  }

  private createTrack(hall: number): MusicTrack {
    const gain = this.context.createGain();
    gain.connect(this.output);
    const send = this.context.createGain();
    send.gain.value = hall * HALL_LEVEL;
    send.connect(this.hall);
    const nodes: AudioNode[] = [gain, send];
    const seats = {} as Record<MusicRole, AudioNode>;
    for (const role of MUSIC_ROLES) {
      const seat = this.context.createStereoPanner();
      seat.pan.value = STAGE[role].pan;
      seat.connect(gain);
      const depth = this.context.createGain();
      depth.gain.value = STAGE[role].hall;
      seat.connect(depth);
      depth.connect(send);
      nodes.push(seat, depth);
      seats[role] = seat;
    }
    const track: MusicTrack = { gain, send, seats, nodes, voices: new Set(), cleanupTimer: null };
    this.tracks.add(track);
    this.current = track;
    return track;
  }

  private retireCurrentTrack(): void {
    const track = this.current;
    this.current = null;
    this.loop = null;
    // Rapid location changes retain at most one outgoing track.
    for (const stale of [...this.tracks]) {
      if (stale !== track) this.releaseTrack(stale);
    }
    if (!track || !this.tracks.has(track)) return;
    const now = this.context.currentTime;
    for (const { gain } of [track.gain, track.send]) {
      const level = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(level, now);
      gain.linearRampToValueAtTime(0, now + FADE_OUT_SECONDS);
    }
    if (track.cleanupTimer !== null) clearTimeout(track.cleanupTimer);
    track.cleanupTimer = setTimeout(() => this.releaseTrack(track), FADE_OUT_SECONDS * 1000 + 50);
  }

  private scheduleVoice(track: MusicTrack, note: MusicNote, time: number, secondsPerBeat: number): void {
    const instrument = getInstrument(note.instrument);
    const sample = this.bank.get(note.instrument, note.pitch);
    const source = this.context.createBufferSource();
    source.buffer = sample.buffer;
    source.loop = sample.loops;
    source.playbackRate.setValueAtTime(sample.rate, time);
    const gain = this.context.createGain();
    // Silent until the envelope starts; otherwise a note can open with one full-volume sample.
    gain.gain.value = 0;
    const level = Math.max(0.0001, note.velocity * instrument.gain * STAGE[note.role].level);
    const length = note.durationBeats * secondsPerBeat;
    let endTime: number;
    let offset = 0;
    if (instrument.kind === "sustained") {
      const attack = Math.min(instrument.attack, length * 0.45);
      const release = Math.min(instrument.release, 0.12 + length * 0.5);
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(level, time + attack);
      gain.gain.setTargetAtTime(level * 0.82, time + attack, 0.35);
      gain.gain.setTargetAtTime(0, time + length, release / 4);
      endTime = time + length + release * 1.4;
      // Different starting points keep equal notes from sounding identical.
      offset = ((note.pitch * 0.37 + note.offsetBeats * 0.61) % 1) * sample.buffer.duration;
      if (instrument.vibrato && length > 0.55) {
        source.playbackRate.setValueCurveAtTime(
          vibratoCurve(sample.rate, instrument.vibrato, length - 0.25), time + 0.25, length - 0.25,
        );
      }
    } else {
      // Harder strokes are louder more than proportionally, as on a real string.
      gain.gain.setValueAtTime(level * (0.55 + note.velocity * 0.45), time);
      const natural = sample.buffer.duration / sample.rate;
      const held = instrument.kind === "drum" ? natural : Math.min(natural, length + 0.25);
      if (held < natural) gain.gain.setTargetAtTime(0, time + length, 0.07);
      endTime = time + held;
    }
    source.connect(gain);
    gain.connect(track.seats[note.role]);
    track.voices.add({ source, gain, endTime });
    source.start(time, offset);
    source.stop(endTime);
  }

  private releaseFinishedVoices(now: number): void {
    // The existing audio clock retires voices without transient per-note EventTarget listeners.
    for (const track of this.tracks) {
      for (const voice of track.voices) {
        if (voice.endTime <= now) this.releaseVoice(track, voice, false);
      }
    }
  }

  private releaseVoice(track: MusicTrack, voice: MusicVoice, stop: boolean): void {
    if (!track.voices.delete(voice)) return;
    if (stop && this.context.state !== "closed") voice.source.stop(this.context.currentTime);
    voice.source.disconnect();
    voice.gain.disconnect();
  }

  private releaseTrack(track: MusicTrack): void {
    if (!this.tracks.delete(track)) return;
    if (this.current === track) this.current = null;
    if (track.cleanupTimer !== null) clearTimeout(track.cleanupTimer);
    for (const voice of [...track.voices]) this.releaseVoice(track, voice, true);
    for (const node of track.nodes) node.disconnect();
  }
}

/** Playback rates for a held note whose vibrato opens up gradually. */
function vibratoCurve(rate: number, cents: number, seconds: number): Float32Array<ArrayBuffer> {
  const points = Math.max(2, Math.ceil(seconds * 48));
  const curve = new Float32Array(points);
  for (let index = 0; index < points; index++) {
    const time = (index / (points - 1)) * seconds;
    const depth = cents * Math.min(1, time / 0.5);
    curve[index] = rate * Math.pow(2, (Math.sin(time * Math.PI * 2 * 5.3) * depth) / 1200);
  }
  return curve;
}
