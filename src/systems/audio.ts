/**
 * Procedural audio system using the Web Audio API.
 *
 * Provides biome-based background music, weather ambient SFX, boss/battle
 * themes, city/dungeon scores, day/night tone shifts, defeat music, and dialogue blips.
 *
 * All audio is synthesised at runtime – no external assets required.
 */

import { WeatherType } from "./weather";
import { TimePeriod } from "./daynight";
import { TRAP_TYPES, type TrapType } from "../data/traps";
import { playTrapSound } from "./trapAudio";
import { playDiceSound } from "./diceAudio";
import type { DiceOutcome } from "./dicePresentation";
import type { CutsceneAudioCue } from "../data/cutscenes";
import type {
  GatheringDiscipline,
  GatheringRarity,
} from "../data/gathering";
import {
  gamePreferences,
  type AudioPreferences,
} from "./accessibility";
import {
  BATTLE_PROFILE,
  BOSS_OVERRIDES,
  BOSS_PROFILE,
  DEFEAT_PROFILE,
  ENDING_PROFILE,
  TITLE_PROFILE,
} from "../data/music";
import {
  getProfileForBiome,
  getProfileForCity,
  getProfileForDungeon,
  getMusicPressure,
  noteFreq,
  resolveBiomePrefix,
} from "./music";
import { ProceduralMusicPlayer, type MusicPlaybackSnapshot } from "./musicPlayback";
import { createSeededRandom } from "../utils/seededRandom";
import type { BiomeProfile, MusicTrackKind } from "../data/music";

export { BIOME_PROFILES, type BiomeProfile } from "../data/music";
export { getProfileForBiome, resolveBiomePrefix } from "./music";

// ── Audio Engine ──────────────────────────────────────────────

/** Current track identifier so we avoid restarting the same music. */
export type TrackKind = MusicTrackKind | "victory" | "none";

export interface AudioState {
  trackKind: TrackKind;
  /** Identifier within the kind (e.g. biome prefix, boss id, city name). */
  trackId: string;
  /** Whether night mode tone shift is active. */
  nightMode: boolean;
  muted: boolean;
  volume: number;
  /** Per-channel volumes (0–1). */
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  dialogVolume: number;
}

export function createAudioState(): AudioState {
  return {
    trackKind: "none", trackId: "", nightMode: false, muted: false, volume: 0.35,
    masterVolume: 1.0, musicVolume: 0.6, sfxVolume: 0.4, dialogVolume: 0.5,
  };
}

/**
 * The global audio engine instance.
 *
 * Uses Web Audio API directly (not Phaser's sound manager) so we can
 * procedurally synthesise every note in real time.
 *
 * Call `initAudio()` from a user-interaction handler to create the
 * AudioContext (browsers block autoplay).
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private dialogGain: GainNode | null = null;
  private footstepGain: GainNode | null = null;

  /** Pre-allocated 1-second white noise buffer, reused for hihat, footsteps, etc. */
  private noiseBuffer: AudioBuffer | null = null;

  private musicPlayer: ProceduralMusicPlayer | null = null;
  private battleMusicPressure = 0;
  private readonly audioRandom = createSeededRandom(0x2d0d, "audio");

  // Weather ambient nodes
  private readonly weatherVoices = new Map<AudioScheduledSourceNode, readonly AudioNode[]>();
  private weatherTimer: ReturnType<typeof setInterval> | null = null;
  private currentWeather: WeatherType | null = null;

  // State
  state: AudioState = createAudioState();

  constructor() {
    this.applyPreferences(gamePreferences.getAudio());
    gamePreferences.subscribe((preferences) => {
      this.applyPreferences(preferences.audio);
    });
  }

  // ─── Init ──────────────────────────────────────────────────

  /** Must be called from a user gesture (click / keydown). */
  init(): void {
    if (this.ctx) return;
    this.ctx = new AudioContext();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.state.muted ? 0 : this.state.volume;
    this.masterGain.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.state.musicVolume;
    this.musicGain.connect(this.masterGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.state.sfxVolume;
    this.sfxGain.connect(this.masterGain);

    this.dialogGain = this.ctx.createGain();
    this.dialogGain.gain.value = this.state.dialogVolume;
    this.dialogGain.connect(this.masterGain);

    this.footstepGain = this.ctx.createGain();
    this.footstepGain.gain.value = this.state.sfxVolume * 0.3; // very low footstep volume
    this.footstepGain.connect(this.masterGain);

    // Pre-allocate a 1-second white noise buffer for reuse in hihat, footsteps, etc.
    const noiseDuration = 1;
    const noiseBufSize = Math.floor(this.ctx.sampleRate * noiseDuration);
    this.noiseBuffer = this.ctx.createBuffer(1, noiseBufSize, this.ctx.sampleRate);
    const noiseData = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseBufSize; i++) noiseData[i] = this.audioRandom() * 2 - 1;
    this.musicPlayer = new ProceduralMusicPlayer(this.ctx, this.musicGain, this.noiseBuffer);
    if (typeof document !== "undefined") {
      const updateVisibility = (): void => this.musicPlayer?.setPaused(document.hidden);
      document.addEventListener("visibilitychange", updateVisibility);
      updateVisibility();
    }
  }

  get initialized(): boolean {
    return this.ctx !== null;
  }

  /** Read-only runtime evidence; voices, clocks and arrangements are never saved. */
  get musicPlaybackState(): MusicPlaybackSnapshot | null {
    return this.musicPlayer?.snapshot ?? null;
  }

  setBattleMusicPressure(
    party: readonly { readonly currentHp: number; readonly maxHp: number }[],
  ): void {
    this.battleMusicPressure = getMusicPressure(party);
    if (this.state.trackKind === "battle" || this.state.trackKind === "boss") {
      this.musicPlayer?.setPressure(this.battleMusicPressure);
    }
  }

  // ─── Volume / mute ────────────────────────────────────────

  /** Create a BufferSource from the pre-allocated noise buffer.
   *  Callers control duration via gain envelopes or explicit stop(). */
  private createNoiseSource(): AudioBufferSourceNode | null {
    if (!this.ctx || !this.noiseBuffer) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    return src;
  }

  setVolume(v: number): void {
    this.state.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain) {
      this.masterGain.gain.value = this.state.muted ? 0 : this.state.volume;
    }
  }

  setMuted(m: boolean): void {
    gamePreferences.setAudio({ muted: m });
  }

  toggleMute(): boolean {
    this.setMuted(!this.state.muted);
    return this.state.muted;
  }

  /** Set master volume (0–1). Affects all channels. */
  setMasterVolume(v: number): void {
    gamePreferences.setAudio({ masterVolume: v });
  }

  /** Set music volume (0–1). */
  setMusicVolume(v: number): void {
    gamePreferences.setAudio({ musicVolume: v });
  }

  /** Set SFX volume (0–1). */
  setSFXVolume(v: number): void {
    gamePreferences.setAudio({ sfxVolume: v });
  }

  /** Set dialog volume (0–1). */
  setDialogVolume(v: number): void {
    gamePreferences.setAudio({ dialogVolume: v });
  }

  private applyPreferences(preferences: Readonly<AudioPreferences>): void {
    this.state.masterVolume = preferences.masterVolume;
    this.state.musicVolume = preferences.musicVolume;
    this.state.sfxVolume = preferences.sfxVolume;
    this.state.dialogVolume = preferences.dialogVolume;
    this.state.muted = preferences.muted;
    this.state.volume = preferences.masterVolume * 0.35;
    if (this.masterGain) {
      this.masterGain.gain.value = preferences.muted ? 0 : this.state.volume;
    }
    if (this.musicGain) {
      this.musicGain.gain.value = preferences.musicVolume;
    }
    if (this.sfxGain) {
      this.sfxGain.gain.value = preferences.sfxVolume;
    }
    if (this.dialogGain) {
      this.dialogGain.gain.value = preferences.dialogVolume;
    }
    if (this.footstepGain) {
      this.footstepGain.gain.value = preferences.sfxVolume * 0.3;
    }
  }

  // ─── Stop helpers ─────────────────────────────────────────

  private stopMusic(): void {
    this.musicPlayer?.stop();
  }

  private stopWeather(): void {
    if (this.weatherTimer) {
      clearInterval(this.weatherTimer);
      this.weatherTimer = null;
    }
    for (const [source, nodes] of this.weatherVoices) {
      source.onended = null;
      if (this.ctx?.state !== "closed") source.stop();
      source.disconnect();
      for (const node of nodes) node.disconnect();
    }
    this.weatherVoices.clear();
    this.currentWeather = null;
  }

  private trackWeatherVoice(source: AudioScheduledSourceNode, nodes: readonly AudioNode[]): void {
    this.weatherVoices.set(source, nodes);
    source.onended = () => {
      if (!this.weatherVoices.delete(source)) return;
      source.onended = null;
      source.disconnect();
      for (const node of nodes) node.disconnect();
    };
  }

  stopAll(): void {
    this.stopMusic();
    this.stopWeather();
    this.state.trackKind = "none";
    this.state.trackId = "";
    this.state.nightMode = false;
  }

  // ─── Music playback ───────────────────────────────────────

  private playProfile(profile: BiomeProfile, isNight: boolean, kind: MusicTrackKind): void {
    this.musicPlayer?.play(profile, {
      kind,
      isNight,
      weather: kind === "dungeon" ? WeatherType.Clear : this.currentWeather ?? WeatherType.Clear,
      pressure: kind === "battle" || kind === "boss" ? this.battleMusicPressure : 0,
    });
  }

  // ─── Public music API ─────────────────────────────────────

  /** Play biome-appropriate overworld music. */
  playBiomeMusic(chunkName: string, period: TimePeriod): void {
    if (!this.ctx) return;
    const isNight = period === TimePeriod.Night || period === TimePeriod.Dusk;
    const prefix = resolveBiomePrefix(chunkName) || "default";
    const trackId = `${prefix}_${isNight ? "night" : "day"}`;

    if (this.state.trackKind === "biome" && this.state.trackId === trackId) return;

    const profile = getProfileForBiome(chunkName);
    this.state.trackKind = "biome";
    this.state.trackId = trackId;
    this.state.nightMode = isNight;
    this.playProfile(profile, isNight, "biome");
  }

  playSailingMusic(period: TimePeriod): void {
    this.playBiomeMusic("Sea Passage", period);
  }

  playSailingSFX(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    noise.buffer = this.noiseBuffer;
    filter.type = "highpass";
    filter.frequency.value = 900;
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.2);
  }

  /** Play battle music (non-boss). */
  playBattleMusic(): void {
    if (!this.ctx) return;
    if (this.state.trackKind === "battle") return;
    this.state.trackKind = "battle";
    this.state.trackId = "battle";
    this.state.nightMode = false;
    this.playProfile(BATTLE_PROFILE, false, "battle");
  }

  /** Play boss-specific battle music. */
  playBossMusic(bossId: string): void {
    if (!this.ctx) return;
    if (this.state.trackKind === "boss" && this.state.trackId === bossId) return;
    const overrides = BOSS_OVERRIDES[bossId] ?? {};
    const profile: BiomeProfile = { ...BOSS_PROFILE, ...overrides };
    this.state.trackKind = "boss";
    this.state.trackId = bossId;
    this.state.nightMode = false;
    this.playProfile(profile, false, "boss");
  }

  /** Play city / shop music. */
  playCityMusic(cityName: string, period: TimePeriod = TimePeriod.Day): void {
    if (!this.ctx) return;
    const isNight = period === TimePeriod.Night || period === TimePeriod.Dusk;
    const trackId = `${cityName}_${isNight ? "night" : "day"}`;
    if (this.state.trackKind === "city" && this.state.trackId === trackId) return;
    this.state.trackKind = "city";
    this.state.trackId = trackId;
    this.state.nightMode = isNight;
    this.playProfile(getProfileForCity(cityName), isNight, "city");
  }

  /** Dungeon scores are independent of the outdoor biome and time of day. */
  playDungeonMusic(dungeonId: string): void {
    if (!this.ctx) return;
    if (this.state.trackKind === "dungeon" && this.state.trackId === dungeonId) return;
    this.state.trackKind = "dungeon";
    this.state.trackId = dungeonId;
    this.state.nightMode = false;
    this.playProfile(getProfileForDungeon(dungeonId), false, "dungeon");
  }

  /** Play title screen music. */
  playTitleMusic(): void {
    if (!this.ctx) return;
    this.playWeatherSFX(WeatherType.Clear);
    if (this.state.trackKind === "title") return;
    this.state.trackKind = "title";
    this.state.trackId = "title";
    this.state.nightMode = false;
    this.playProfile(TITLE_PROFILE, false, "title");
  }

  /** Play the campaign ending theme. */
  playEndingMusic(): void {
    if (!this.ctx) return;
    this.playWeatherSFX(WeatherType.Clear);
    if (this.state.trackKind === "ending") return;
    this.state.trackKind = "ending";
    this.state.trackId = "campaign-ending";
    this.state.nightMode = false;
    this.playProfile(ENDING_PROFILE, false, "ending");
  }

  /** Play defeat / game-over music. */
  playDefeatMusic(): void {
    if (!this.ctx) return;
    if (this.state.trackKind === "defeat") return;
    this.state.trackKind = "defeat";
    this.state.trackId = "defeat";
    this.state.nightMode = false;
    this.playProfile(DEFEAT_PROFILE, false, "defeat");
  }

  /**
   * Play a short victory fanfare (ascending arpeggio).
   * Stops the current music, plays the jingle, then goes silent.
   */
  playVictoryJingle(): void {
    if (!this.ctx || !this.musicGain) return;
    this.state.trackKind = "victory";
    this.state.trackId = "victory";
    this.state.nightMode = false;
    this.musicPlayer?.playVictory();
  }

  // ─── Weather SFX ──────────────────────────────────────────

  /** Start weather ambient sound effect overlay. */
  playWeatherSFX(weather: WeatherType): void {
    this.musicPlayer?.setWeather(weather);
    if (!this.ctx || !this.sfxGain) return;
    if (this.currentWeather === weather) return;
    this.stopWeather();
    this.currentWeather = weather;
    if (weather === WeatherType.Clear) return;

    const ctx = this.ctx;
    const dest = this.sfxGain;

    switch (weather) {
      case WeatherType.Rain: {
        // Filtered white noise — gentle rain patter
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 800;
        const gain = ctx.createGain();
        gain.gain.value = 0.06;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        src.start();
        this.trackWeatherVoice(src, [filter, gain]);
        break;
      }
      case WeatherType.Snow: {
        // Very soft high-filtered noise
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = 3000;
        const gain = ctx.createGain();
        gain.gain.value = 0.03;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        src.start();
        this.trackWeatherVoice(src, [filter, gain]);
        break;
      }
      case WeatherType.Sandstorm: {
        // Harsh midrange noise
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1200;
        bp.Q.value = 0.8;
        const gain = ctx.createGain();
        gain.gain.value = 0.07;
        src.connect(bp);
        bp.connect(gain);
        gain.connect(dest);
        src.start();
        this.trackWeatherVoice(src, [bp, gain]);
        break;
      }
      case WeatherType.Storm: {
        // Heavy rain + periodic low rumble
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 600;
        const gain = ctx.createGain();
        gain.gain.value = 0.10;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        src.start();
        this.trackWeatherVoice(src, [filter, gain]);

        // Thunder rumble — periodic low osc
        const rumble = () => {
          if (!this.ctx || this.ctx.state === "closed") return;
          const osc = ctx.createOscillator();
          const rGain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.value = 40 + this.audioRandom() * 30;
          rGain.gain.setValueAtTime(0.12, ctx.currentTime);
          rGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
          osc.connect(rGain);
          rGain.connect(dest);
          this.trackWeatherVoice(osc, [rGain]);
          osc.start(ctx.currentTime);
          osc.stop(ctx.currentTime + 1.5);
        };
        rumble();
        this.weatherTimer = setInterval(rumble, 3000 + this.audioRandom() * 5000);
        break;
      }
      case WeatherType.Fog: {
        // Very low drone
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = 80;
        gain.gain.value = 0.04;
        osc.connect(gain);
        gain.connect(dest);
        osc.start();
        this.trackWeatherVoice(osc, [gain]);
        break;
      }
    }
  }

  // ─── Dialogue blip (future use) ───────────────────────────

  /**
   * Play a quick "blabla" blip for NPC dialogue.
   * Each character can have a different pitch offset.
   * @param pitchOffset Semitones from A4 (default 0).
   */
  playDialogueBlip(pitchOffset = 0): void {
    if (!this.ctx || !this.dialogGain) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.value = noteFreq(pitchOffset + 12);
    gain.gain.setValueAtTime(0.10, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
    osc.connect(gain);
    gain.connect(this.dialogGain);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.08);
  }

  /**
   * Play a sequence of dialogue blips whose count and rhythm is
   * derived from the text length, giving a dynamic "tic-tic-tic" feel.
   * Short lines get 2–3 blips, long lines get up to 8.
   * Pitch varies slightly per blip for a natural speech cadence.
   */
  playDialogueBlips(text: string, basePitch = 0): void {
    if (!this.ctx || !this.dialogGain) return;
    const len = text.length;
    // 2–8 blips depending on text length (roughly 1 per 12 chars, min 2, max 8)
    const count = Math.min(8, Math.max(2, Math.ceil(len / 12)));
    const interval = 70; // ms between blips
    for (let i = 0; i < count; i++) {
      // Vary pitch ±4 semitones for natural cadence; last blip goes up (like a question)
      const pitchVar = i === count - 1 ? 3 : Math.floor(this.audioRandom() * 9) - 4;
      setTimeout(() => this.playDialogueBlip(basePitch + pitchVar), i * interval);
    }
  }

  // ─── Interaction SFX ──────────────────────────────────────

  /** Play the distinct synthesized trigger sound for a dungeon trap. */
  playTrapSFX(type: TrapType): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    playTrapSound(this.ctx, this.sfxGain, type, this.noiseBuffer);
  }

  /** Play a weapon attack swoosh + impact (normal hit). */
  playAttackSFX(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;

    // Swoosh — band-pass filtered noise sweep (reuses pre-allocated buffer)
    const swSrc = this.createNoiseSource();
    if (!swSrc) return;
    const swFilter = ctx.createBiquadFilter();
    swFilter.type = "bandpass";
    swFilter.frequency.setValueAtTime(3000, ctx.currentTime);
    swFilter.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.12);
    swFilter.Q.value = 2;
    const swGain = ctx.createGain();
    swGain.gain.setValueAtTime(0.25, ctx.currentTime);
    swGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
    swSrc.connect(swFilter);
    swFilter.connect(swGain);
    swGain.connect(dest);
    swSrc.start(ctx.currentTime);

    // Impact thump — low sine hit
    const impOsc = ctx.createOscillator();
    const impGain = ctx.createGain();
    impOsc.type = "sine";
    impOsc.frequency.setValueAtTime(120, ctx.currentTime + 0.08);
    impOsc.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.22);
    impGain.gain.setValueAtTime(0, ctx.currentTime);
    impGain.gain.linearRampToValueAtTime(0.20, ctx.currentTime + 0.08);
    impGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    impOsc.connect(impGain);
    impGain.connect(dest);
    impOsc.start(ctx.currentTime);
    impOsc.stop(ctx.currentTime + 0.35);

    // Metallic clang overtone for extra audibility
    const clang = ctx.createOscillator();
    const clGain = ctx.createGain();
    clang.type = "square";
    clang.frequency.value = 800;
    clGain.gain.setValueAtTime(0.06, ctx.currentTime + 0.06);
    clGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
    clang.connect(clGain);
    clGain.connect(dest);
    clang.start(ctx.currentTime + 0.06);
    clang.stop(ctx.currentTime + 0.2);
  }

  /** Play a miss / whiff sound — swoosh with no impact. */
  playMissSFX(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;

    // Airy swoosh that fades to nothing — high to low sweep (reuses pre-allocated buffer)
    const swSrc = this.createNoiseSource();
    if (!swSrc) return;
    const swFilter = ctx.createBiquadFilter();
    swFilter.type = "highpass";
    swFilter.frequency.setValueAtTime(4000, ctx.currentTime);
    swFilter.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.2);
    const swGain = ctx.createGain();
    swGain.gain.setValueAtTime(0.18, ctx.currentTime);
    swGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
    swSrc.connect(swFilter);
    swFilter.connect(swGain);
    swGain.connect(dest);
    swSrc.start(ctx.currentTime);

    // Descending "whoop" — sine pitch drop that conveys a miss
    const whoop = ctx.createOscillator();
    const wGain = ctx.createGain();
    whoop.type = "sine";
    whoop.frequency.setValueAtTime(500, ctx.currentTime + 0.05);
    whoop.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.25);
    wGain.gain.setValueAtTime(0.08, ctx.currentTime + 0.05);
    wGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    whoop.connect(wGain);
    wGain.connect(dest);
    whoop.start(ctx.currentTime + 0.05);
    whoop.stop(ctx.currentTime + 0.3);
  }

  /** Play a critical hit sound — powerful slam with rising sting. */
  playCriticalHitSFX(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;

    // Heavy impact — deep and loud
    const impOsc = ctx.createOscillator();
    const impGain = ctx.createGain();
    impOsc.type = "sine";
    impOsc.frequency.setValueAtTime(180, ctx.currentTime);
    impOsc.frequency.exponentialRampToValueAtTime(30, ctx.currentTime + 0.3);
    impGain.gain.setValueAtTime(0.30, ctx.currentTime);
    impGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    impOsc.connect(impGain);
    impGain.connect(dest);
    impOsc.start(ctx.currentTime);
    impOsc.stop(ctx.currentTime + 0.4);

    // Crunchy noise layer — distorted impact (reuses pre-allocated buffer)
    const crSrc = this.createNoiseSource();
    if (crSrc) {
    const crFilter = ctx.createBiquadFilter();
    crFilter.type = "lowpass";
    crFilter.frequency.value = 1200;
    const crGain = ctx.createGain();
    crGain.gain.setValueAtTime(0.22, ctx.currentTime);
    crGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    crSrc.connect(crFilter);
    crFilter.connect(crGain);
    crGain.connect(dest);
    crSrc.start(ctx.currentTime);
    }

    // Rising metallic sting — ascending pitch for "critical!" emphasis
    const sting = ctx.createOscillator();
    const stGain = ctx.createGain();
    sting.type = "sawtooth";
    sting.frequency.setValueAtTime(400, ctx.currentTime + 0.08);
    sting.frequency.exponentialRampToValueAtTime(1600, ctx.currentTime + 0.25);
    const stFilter = ctx.createBiquadFilter();
    stFilter.type = "bandpass";
    stFilter.frequency.value = 1000;
    stFilter.Q.value = 2;
    stGain.gain.setValueAtTime(0.10, ctx.currentTime + 0.08);
    stGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    sting.connect(stFilter);
    stFilter.connect(stGain);
    stGain.connect(dest);
    sting.start(ctx.currentTime + 0.08);
    sting.stop(ctx.currentTime + 0.35);

    // High-pitched bell accent
    const bell = ctx.createOscillator();
    const bGain = ctx.createGain();
    bell.type = "triangle";
    bell.frequency.value = noteFreq(19); // high G#
    bGain.gain.setValueAtTime(0.12, ctx.currentTime + 0.12);
    bGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    bell.connect(bGain);
    bGain.connect(dest);
    bell.start(ctx.currentTime + 0.12);
    bell.stop(ctx.currentTime + 0.45);
  }

  /** Play a chest-opening jingle — ascending twinkle. */
  playChestOpenSFX(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;

    // 4-note ascending music-box twinkle
    const notes = [0, 4, 7, 12]; // root, 3rd, 5th, octave
    const noteDuration = 0.1;

    for (let i = 0; i < notes.length; i++) {
      const startTime = ctx.currentTime + i * noteDuration;
      const freq = noteFreq(notes[i] + 12); // high register

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.14, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + noteDuration * 2);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(startTime);
      osc.stop(startTime + noteDuration * 2.5);

      // Shimmer on the last note
      if (i === notes.length - 1) {
        const shim = ctx.createOscillator();
        const sGain = ctx.createGain();
        shim.type = "sine";
        shim.frequency.value = freq * 2;
        sGain.gain.setValueAtTime(0.06, startTime);
        sGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.4);
        shim.connect(sGain);
        sGain.connect(dest);
        shim.start(startTime);
        shim.stop(startTime + 0.5);
      }

    }
  }

  playGatheringStartSFX(discipline: GatheringDiscipline): void {
    if (!this.ctx || !this.sfxGain) return;
    const frequencies: Record<GatheringDiscipline, readonly [number, number]> = {
      fishing: [330, 440],
      mining: [180, 120],
      foraging: [392, 523],
    };
    const [start, end] = frequencies[discipline];
    const oscillator = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    oscillator.type = discipline === "mining" ? "square" : "sine";
    oscillator.frequency.setValueAtTime(start, this.ctx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(
      end,
      this.ctx.currentTime + 0.18,
    );
    gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.24);
    oscillator.connect(gain);
    gain.connect(this.sfxGain);
    oscillator.start();
    oscillator.stop(this.ctx.currentTime + 0.25);
    oscillator.addEventListener("ended", () => {
      oscillator.disconnect();
      gain.disconnect();
    }, { once: true });
  }

  playGatheringActionSFX(
    discipline: GatheringDiscipline,
    action: string,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const oscillator = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const base = discipline === "fishing"
      ? 520
      : discipline === "mining"
        ? 150
        : 420;
    const offset = action === "confirm" ? 80 : action === "tick" ? -40 : 20;
    oscillator.type = discipline === "mining" ? "square" : "triangle";
    oscillator.frequency.value = Math.max(80, base + offset);
    gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.1);
    oscillator.connect(gain);
    gain.connect(this.sfxGain);
    oscillator.start();
    oscillator.stop(this.ctx.currentTime + 0.11);
    oscillator.addEventListener("ended", () => {
      oscillator.disconnect();
      gain.disconnect();
    }, { once: true });
  }

  playGatheringResultSFX(
    success: boolean,
    rarity?: GatheringRarity,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const rarityLift: Partial<Record<GatheringRarity, number>> = {
      uncommon: 2,
      rare: 4,
      epic: 7,
      legendary: 12,
    };
    const notes = success
      ? [0, 4, 7 + (rarityLift[rarity ?? "common"] ?? 0)]
      : [5, 2, -2];
    notes.forEach((offset, index) => {
      const oscillator = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      const start = this.ctx!.currentTime + index * 0.08;
      oscillator.type = success ? "sine" : "sawtooth";
      oscillator.frequency.value = noteFreq(-5 + offset);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.1, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      oscillator.connect(gain);
      gain.connect(this.sfxGain!);
      oscillator.start(start);
      oscillator.stop(start + 0.21);
      oscillator.addEventListener("ended", () => {
        oscillator.disconnect();
        gain.disconnect();
      }, { once: true });
    });
  }

  /** Play a dungeon-enter boom — ominous deep impact. */
  playDungeonEnterSFX(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;

    // Deep reverberating boom
    const boom = ctx.createOscillator();
    const bGain = ctx.createGain();
    boom.type = "sine";
    boom.frequency.setValueAtTime(80, ctx.currentTime);
    boom.frequency.exponentialRampToValueAtTime(25, ctx.currentTime + 0.8);
    bGain.gain.setValueAtTime(0.18, ctx.currentTime);
    bGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    boom.connect(bGain);
    bGain.connect(dest);
    boom.start(ctx.currentTime);
    boom.stop(ctx.currentTime + 1.0);

    // Descending eerie tone
    const eerie = ctx.createOscillator();
    const eGain = ctx.createGain();
    eerie.type = "sawtooth";
    eerie.frequency.setValueAtTime(400, ctx.currentTime);
    eerie.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.6);
    const eFilter = ctx.createBiquadFilter();
    eFilter.type = "lowpass";
    eFilter.frequency.value = 600;
    eGain.gain.setValueAtTime(0.06, ctx.currentTime);
    eGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    eerie.connect(eFilter);
    eFilter.connect(eGain);
    eGain.connect(dest);
    eerie.start(ctx.currentTime);
    eerie.stop(ctx.currentTime + 0.7);

    // Stone scraping noise (reuses pre-allocated buffer)
    const scSrc = this.createNoiseSource();
    if (scSrc) {
    const scFilter = ctx.createBiquadFilter();
    scFilter.type = "bandpass";
    scFilter.frequency.value = 400;
    scFilter.Q.value = 1.5;
    const scGain = ctx.createGain();
    scGain.gain.setValueAtTime(0.08, ctx.currentTime);
    scGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    scSrc.connect(scFilter);
    scFilter.connect(scGain);
    scGain.connect(dest);
    scSrc.start(ctx.currentTime);
    }
  }

  /** Play a potion drinking / glug sound. */
  playPotionSFX(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;

    // Three quick "glug" bubbles — rapid frequency wobble
    for (let i = 0; i < 3; i++) {
      const t = ctx.currentTime + i * 0.1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(300 + i * 60, t);
      osc.frequency.exponentialRampToValueAtTime(180, t + 0.07);
      gain.gain.setValueAtTime(0.10, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.1);
    }

    // Healing shimmer after the glugs
    const shimOsc = ctx.createOscillator();
    const shimGain = ctx.createGain();
    shimOsc.type = "triangle";
    shimOsc.frequency.value = noteFreq(12);
    shimGain.gain.setValueAtTime(0, ctx.currentTime);
    shimGain.gain.linearRampToValueAtTime(0.06, ctx.currentTime + 0.3);
    shimGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    shimOsc.connect(shimGain);
    shimGain.connect(dest);
    shimOsc.start(ctx.currentTime);
    shimOsc.stop(ctx.currentTime + 0.7);
  }

  /** Play a magical cast cue with a rising tone and bright release. */
  playSpellSFX(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;
    const start = ctx.currentTime;

    const charge = ctx.createOscillator();
    const chargeGain = ctx.createGain();
    charge.type = "triangle";
    charge.frequency.setValueAtTime(220, start);
    charge.frequency.exponentialRampToValueAtTime(880, start + 0.22);
    chargeGain.gain.setValueAtTime(0.001, start);
    chargeGain.gain.linearRampToValueAtTime(0.11, start + 0.08);
    chargeGain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
    charge.connect(chargeGain);
    chargeGain.connect(dest);
    charge.start(start);
    charge.stop(start + 0.32);

    const release = ctx.createOscillator();
    const releaseGain = ctx.createGain();
    release.type = "sine";
    release.frequency.setValueAtTime(1320, start + 0.16);
    release.frequency.exponentialRampToValueAtTime(440, start + 0.42);
    releaseGain.gain.setValueAtTime(0.08, start + 0.16);
    releaseGain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
    release.connect(releaseGain);
    releaseGain.connect(dest);
    release.start(start + 0.16);
    release.stop(start + 0.48);
  }

  /** Play a compact physical or class-ability cue. */
  playAbilitySFX(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;
    const start = ctx.currentTime;

    const pulse = ctx.createOscillator();
    const pulseGain = ctx.createGain();
    pulse.type = "square";
    pulse.frequency.setValueAtTime(180, start);
    pulse.frequency.exponentialRampToValueAtTime(420, start + 0.16);
    pulseGain.gain.setValueAtTime(0.09, start);
    pulseGain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
    pulse.connect(pulseGain);
    pulseGain.connect(dest);
    pulse.start(start);
    pulse.stop(start + 0.24);
  }

  /** Play a shielded defensive stance cue. */
  playDefendSFX(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;
    const start = ctx.currentTime;

    for (const [offset, frequency] of [[0, 180], [0.055, 260]] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.1, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, start + offset + 0.18);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(start + offset);
      osc.stop(start + offset + 0.2);
    }
  }

  /** Play a quick retreat cue for flee attempts. */
  playFleeSFX(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;
    const start = ctx.currentTime;

    const source = this.createNoiseSource();
    if (source) {
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(500, start);
      filter.frequency.exponentialRampToValueAtTime(2800, start + 0.28);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      source.start(start);
      source.stop(start + 0.34);
    }
  }

  /** Play a descending cue when an actor faints. */
  playFaintSFX(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;
    const start = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(300, start);
    osc.frequency.exponentialRampToValueAtTime(70, start + 0.42);
    gain.gain.setValueAtTime(0.09, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.48);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + 0.5);
  }

  /** Play a campfire crackling sound for short rest. */
  playCampfireSFX(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;

    // Crackling pops — short bursts of filtered noise (reuses pre-allocated buffer)
    for (let i = 0; i < 6; i++) {
      const t = ctx.currentTime + i * 0.15 + this.audioRandom() * 0.05;
      const src = this.createNoiseSource();
      if (!src) continue;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 800 + this.audioRandom() * 1200;
      filter.Q.value = 5;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.08 + this.audioRandom() * 0.04, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      src.start(t);
      src.stop(t + 0.1);
    }

    // Warm low hum (fire ambience)
    const hum = ctx.createOscillator();
    const humGain = ctx.createGain();
    hum.type = "sine";
    hum.frequency.value = 120;
    humGain.gain.setValueAtTime(0, ctx.currentTime);
    humGain.gain.linearRampToValueAtTime(0.04, ctx.currentTime + 0.2);
    humGain.gain.linearRampToValueAtTime(0.03, ctx.currentTime + 0.7);
    humGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
    hum.connect(humGain);
    humGain.connect(dest);
    hum.start(ctx.currentTime);
    hum.stop(ctx.currentTime + 1.3);
  }

  /** Play a whoosh sound for teleportation effects. */
  playTeleportSFX(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;

    // Rising whoosh — filtered noise sweep (reuses pre-allocated buffer)
    const src = this.createNoiseSource();
    if (!src) return;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 3;
    filter.frequency.setValueAtTime(200, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(4000, ctx.currentTime + 0.4);
    filter.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.6);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.15);
    gain.gain.linearRampToValueAtTime(0.08, ctx.currentTime + 0.4);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(ctx.currentTime);
    src.stop(ctx.currentTime + 0.8);

    // Magical shimmer on top
    const shimmer = ctx.createOscillator();
    const shimGain = ctx.createGain();
    shimmer.type = "sine";
    shimmer.frequency.setValueAtTime(600, ctx.currentTime);
    shimmer.frequency.exponentialRampToValueAtTime(1800, ctx.currentTime + 0.3);
    shimmer.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.6);
    shimGain.gain.setValueAtTime(0, ctx.currentTime);
    shimGain.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 0.1);
    shimGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    shimmer.connect(shimGain);
    shimGain.connect(dest);
    shimmer.start(ctx.currentTime);
    shimmer.stop(ctx.currentTime + 0.8);
  }

  // ─── Terrain Footstep SFX ────────────────────────────────

  /**
   * Play a very quiet footstep sound that varies by terrain type.
   * @param terrainType Terrain enum value from map data.
   */
  playFootstepSFX(terrainType: number): void {
    if (!this.ctx || !this.footstepGain) return;
    const ctx = this.ctx;
    const dest = this.footstepGain;

    // Determine filter parameters based on terrain
    let filterFreq = 1200;
    let filterQ = 1;
    let volume = 0.12;
    let duration = 0.08;
    let filterType: BiquadFilterType = "bandpass";

    // Terrain constants (matching map.ts Terrain enum):
    // 0=Grass, 1=Forest, 2=Mountain, 4=Sand, 8=Path, 9=DungeonFloor,
    // 13=Tundra, 14=Swamp, 15=DeepForest, 16=Volcanic, 17=Canyon,
    // 19=CityFloor, 22=Carpet
    switch (terrainType) {
      case 0: // Grass — soft rustle
        filterFreq = 2000; filterQ = 0.5; volume = 0.08; duration = 0.06;
        break;
      case 1: case 15: // Forest / DeepForest — twig snap + leaf crunch
        filterFreq = 3000; filterQ = 1.5; volume = 0.10; duration = 0.05;
        break;
      case 2: case 17: // Mountain / Canyon — rocky crunch
        filterFreq = 800; filterQ = 2; volume = 0.14; duration = 0.07;
        break;
      case 4: // Sand — soft shifting
        filterFreq = 4000; filterQ = 0.3; volume = 0.06; duration = 0.1;
        filterType = "highpass";
        break;
      case 8: case 19: // Path / CityFloor — hard tap
        filterFreq = 1500; filterQ = 3; volume = 0.12; duration = 0.04;
        break;
      case 9: // DungeonFloor — echoing stone
        filterFreq = 600; filterQ = 4; volume = 0.13; duration = 0.09;
        break;
      case 13: // Tundra — crunchy snow
        filterFreq = 5000; filterQ = 0.5; volume = 0.09; duration = 0.08;
        filterType = "highpass";
        break;
      case 14: // Swamp — squelch
        filterFreq = 400; filterQ = 2; volume = 0.11; duration = 0.12;
        filterType = "lowpass";
        break;
      case 16: // Volcanic — hot gravel crunch
        filterFreq = 700; filterQ = 2.5; volume = 0.13; duration = 0.06;
        break;
      case 22: // Carpet — very muffled
        filterFreq = 300; filterQ = 0.5; volume = 0.04; duration = 0.05;
        filterType = "lowpass";
        break;
    }

    // Reuse pre-allocated noise buffer instead of generating per-call
    const src = this.createNoiseSource();
    if (!src) return;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    filter.Q.value = filterQ;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(ctx.currentTime);
  }

  /** Play a hoofbeat sound for mounted movement. Two rapid taps to mimic a trotting gait. */
  playMountedFootstepSFX(): void {
    if (!this.ctx || !this.footstepGain) return;
    const ctx = this.ctx;
    const dest = this.footstepGain;

    for (let tap = 0; tap < 2; tap++) {
      const offset = tap * 0.06; // delay second tap by 60ms for trotting rhythm
      const duration = 0.04;
      const src = this.createNoiseSource();
      if (!src) continue;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 500; // deep thud for hooves
      filter.Q.value = 5;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.18, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      src.start(ctx.currentTime + offset);
    }
  }

  playDiceCue(outcome: DiceOutcome): () => void {
    return this.ctx && this.sfxGain
      ? playDiceSound(this.ctx, this.sfxGain, outcome)
      : (): void => {};
  }

  /** Play a short procedural cue used by data-driven campaign cutscenes. */
  playCutsceneCue(cue: CutsceneAudioCue): void {
    const ctx = this.ctx;
    const dest = this.sfxGain;
    if (!ctx || !dest) return;
    const profiles: Record<CutsceneAudioCue, {
      notes: readonly number[];
      waveform: OscillatorType;
      duration: number;
    }> = {
      opening: { notes: [-12, -5, 0, 7], waveform: "triangle", duration: 0.75 },
      stage: { notes: [-12, -5, 0, 4], waveform: "triangle", duration: 0.75 },
      oath: { notes: [-12, 0, 4, 7], waveform: "sine", duration: 0.9 },
      dungeon: { notes: [-12, -8, -3, 2], waveform: "sine", duration: 0.85 },
      bossReveal: { notes: [-24, -17, -13], waveform: "square", duration: 0.9 },
      bossDefeat: { notes: [-12, -5, 0, 4, 7], waveform: "triangle", duration: 1.1 },
      keystone: { notes: [-12, 0, 7, 12], waveform: "sine", duration: 1.1 },
      recruitment: { notes: [-12, -5, 0, 7], waveform: "triangle", duration: 0.9 },
      routeOpen: { notes: [-12, -7, -3, 2], waveform: "sine", duration: 0.85 },
      finale: { notes: [-12, -5, 0, 7, 12], waveform: "triangle", duration: 1.1 },
    };
    const profile = profiles[cue];
    profile.notes.forEach((note, index) => {
      const start = ctx.currentTime + index * 0.12;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = profile.waveform;
      oscillator.frequency.setValueAtTime(noteFreq(note), start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + profile.duration);
      oscillator.connect(gain);
      gain.connect(dest);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
      oscillator.start(start);
      oscillator.stop(start + profile.duration + 0.02);
    });
  }

  // ─── Debug: play all sounds ───────────────────────────────

  /**
   * Sequentially demo every sound the engine can produce.
   * Returns total duration in seconds so callers can show a countdown.
   */
  async playAllSounds(): Promise<number> {
    if (!this.ctx) {
      this.init();
    }
    const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    const demos: { label: string; fn: () => void }[] = [
      { label: "Title",          fn: () => this.playTitleMusic() },
      { label: "Campaign ending", fn: () => this.playEndingMusic() },
      { label: "Biome: Woodland", fn: () => this.playBiomeMusic("Woodland Frontier", TimePeriod.Day) },
      { label: "Biome: Frozen (night)", fn: () => this.playBiomeMusic("Frozen Reach", TimePeriod.Night) },
      { label: "Biome: Murky",   fn: () => this.playBiomeMusic("Murky Expanse", TimePeriod.Day) },
      { label: "Biome: Arid",    fn: () => this.playBiomeMusic("Arid Ridge", TimePeriod.Day) },
      { label: "Biome: Scorched", fn: () => this.playBiomeMusic("Scorched Hollow", TimePeriod.Day) },
      { label: "Battle",         fn: () => this.playBattleMusic() },
      { label: "Boss: dragon",   fn: () => this.playBossMusic("dragon") },
      { label: "Boss: frostGiant", fn: () => this.playBossMusic("frostGiant") },
      { label: "Victory jingle", fn: () => this.playVictoryJingle() },
      { label: "City: Willowdale", fn: () => this.playCityMusic("Willowdale") },
      { label: "City: Frostheim", fn: () => this.playCityMusic("Frostheim") },
      { label: "Dungeon: Crypt", fn: () => this.playDungeonMusic("heartlands_dungeon") },
      { label: "Dungeon: Frost", fn: () => this.playDungeonMusic("frost_cavern") },
      { label: "Dungeon: Forge", fn: () => this.playDungeonMusic("volcanic_forge") },
      { label: "Dungeon: Grotto", fn: () => this.playDungeonMusic("tideglass_grotto") },
      { label: "Dungeon: Briar maze", fn: () => this.playDungeonMusic("briar_labyrinth") },
      { label: "Dungeon: Sunscar maze", fn: () => this.playDungeonMusic("sunscar_labyrinth") },
      { label: "Dungeon: Catacombs", fn: () => this.playDungeonMusic("gloamveil_catacombs") },
      { label: "Dungeon: Stormspire", fn: () => this.playDungeonMusic("stormspire_tower") },
      { label: "Defeat",         fn: () => this.playDefeatMusic() },
      { label: "SFX: Attack",    fn: () => { this.stopMusic(); this.playAttackSFX(); } },
      { label: "SFX: Miss",      fn: () => this.playMissSFX() },
      { label: "SFX: Crit Hit",  fn: () => this.playCriticalHitSFX() },
      { label: "SFX: Chest",     fn: () => this.playChestOpenSFX() },
      { label: "SFX: Fishing",   fn: () => this.playGatheringStartSFX("fishing") },
      { label: "SFX: Mining",    fn: () => this.playGatheringActionSFX("mining", "confirm") },
      { label: "SFX: Rare find", fn: () => this.playGatheringResultSFX(true, "rare") },
      { label: "SFX: Resolved dice", fn: () => { this.playDiceCue("rolled"); } },
      { label: "SFX: Critical dice", fn: () => { this.playDiceCue("critical"); } },
      { label: "SFX: Dungeon",   fn: () => this.playDungeonEnterSFX() },
      { label: "SFX: Potion",    fn: () => this.playPotionSFX() },
      { label: "SFX: Spell",     fn: () => this.playSpellSFX() },
      { label: "SFX: Ability",   fn: () => this.playAbilitySFX() },
      { label: "SFX: Defend",    fn: () => this.playDefendSFX() },
      { label: "SFX: Flee",      fn: () => this.playFleeSFX() },
      { label: "SFX: Faint",     fn: () => this.playFaintSFX() },
      { label: "SFX: Campfire",  fn: () => this.playCampfireSFX() },
      { label: "SFX: Teleport",  fn: () => this.playTeleportSFX() },
      { label: "SFX: Footstep (grass)", fn: () => { for (let i = 0; i < 4; i++) setTimeout(() => this.playFootstepSFX(0), i * 200); } },
      { label: "SFX: Footstep (stone)", fn: () => { for (let i = 0; i < 4; i++) setTimeout(() => this.playFootstepSFX(9), i * 200); } },
      { label: "SFX: Footstep (sand)",  fn: () => { for (let i = 0; i < 4; i++) setTimeout(() => this.playFootstepSFX(4), i * 200); } },
      { label: "SFX: Mounted hoofbeat", fn: () => { for (let i = 0; i < 4; i++) setTimeout(() => this.playMountedFootstepSFX(), i * 200); } },
      { label: "Cutscene: Opening", fn: () => this.playCutsceneCue("opening") },
      { label: "Cutscene: Boss", fn: () => this.playCutsceneCue("bossReveal") },
      { label: "Cutscene: Victory", fn: () => this.playCutsceneCue("bossDefeat") },
      { label: "Weather: Rain",  fn: () => { this.playWeatherSFX(WeatherType.Rain); } },
      { label: "Weather: Storm", fn: () => { this.playWeatherSFX(WeatherType.Storm); } },
      { label: "Weather: Snow",  fn: () => { this.playWeatherSFX(WeatherType.Snow); } },
      { label: "Weather: Sandstorm", fn: () => { this.playWeatherSFX(WeatherType.Sandstorm); } },
      { label: "Weather: Fog",   fn: () => { this.playWeatherSFX(WeatherType.Fog); } },
      { label: "Dialogue blip (low)", fn: () => { this.stopWeather(); for (let i = 0; i < 5; i++) setTimeout(() => this.playDialogueBlip(-5), i * 80); } },
      { label: "Dialogue blip (high)", fn: () => { for (let i = 0; i < 5; i++) setTimeout(() => this.playDialogueBlip(8), i * 80); } },
    ];
    for (const trapType of TRAP_TYPES) {
      demos.push({
        label: `Trap: ${trapType}`,
        fn: () => this.playTrapSFX(trapType),
      });
    }

    const durationPerDemo = 3; // seconds
    for (const demo of demos) {
      demo.fn();
      await pause(durationPerDemo * 1000);
    }
    this.stopAll();
    return demos.length * durationPerDemo;
  }
}

// ── Singleton ──────────────────────────────────────────────────

export const audioEngine = new AudioEngine();
