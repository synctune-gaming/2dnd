import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BATTLE_PROFILE, BIOME_PROFILES } from "../src/data/music";
import { InstrumentBank } from "../src/systems/instrumentBank";
import { ProceduralMusicPlayer } from "../src/systems/musicPlayback";
import { WeatherType } from "../src/systems/weather";
import { MockAudioContext } from "./helpers/audioContext";
import type { MusicContext } from "../src/systems/music";

const DAY: MusicContext = {
  kind: "biome", isNight: false, weather: WeatherType.Clear, pressure: 0,
};
let player: ProceduralMusicPlayer;
let context: MockAudioContext;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", MockAudioContext);
  const nativeContext = new AudioContext();
  context = MockAudioContext.instances[MockAudioContext.instances.length - 1]!;
  player = new ProceduralMusicPlayer(
    nativeContext, nativeContext.createGain(),
  );
});

afterEach(() => {
  player.destroy();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("audio-clock music playback", () => {
  it("schedules exact beat times ahead of the audio clock instead of playing on timer ticks", () => {
    player.play(BIOME_PROFILES.Rolling, DAY);
    vi.advanceTimersByTime(2700);
    const first = context.started[0].time;
    expect(first).toBeCloseTo(0.05);
    const beat = 60 / BIOME_PROFILES.Rolling.bpm;
    // The melody's second and third notes, exactly on the audio clock.
    for (const offset of [1.5, 2]) {
      expect(context.started.some((note) => Math.abs(note.time - first - offset * beat) < 0.00001)).toBe(true);
    }
    expect(player.snapshot.scheduling).toBe(true);
    expect(player.snapshot.bar).toBeGreaterThanOrEqual(1);
  });

  it("disconnects ended voices and keeps graph size bounded over a long session", () => {
    player.play(BATTLE_PROFILE, { ...DAY, kind: "boss", pressure: 1 });
    for (let second = 0; second < 180; second++) {
      vi.advanceTimersByTime(1000);
      expect(player.snapshot.activeVoices).toBeLessThanOrEqual(56);
      expect(player.snapshot.activeTracks).toBe(1);
    }
    expect(context.started.every((note) => note.source.onended === null)).toBe(true);
    player.stop();
    expect(player.snapshot).toMatchObject({ activeVoices: 0, activeTracks: 0, scheduling: false });
    player.destroy();
    expect(context.nodes.slice(1).every((node) => node.disconnect.mock.calls.length === 1)).toBe(true);
    expect(context.started.every((note) => note.source.onended === null)).toBe(true);
  });

  it("overlaps two independently gained tracks, then removes the outgoing track", () => {
    player.play(BIOME_PROFILES.Rolling, DAY);
    const firstSources = context.started.map((note) => note.source);
    player.play(BIOME_PROFILES.Arid, DAY);
    expect(player.snapshot.activeTracks).toBe(2);
    vi.advanceTimersByTime(1000);
    expect(player.snapshot.activeTracks).toBe(1);
    expect(firstSources.every((source) => source.disconnect.mock.calls.length === 1)).toBe(true);
  });

  it("cancels every stale crossfade and future voice after rapid track changes or stop", () => {
    for (const profile of Object.values(BIOME_PROFILES)) {
      player.play(profile, DAY);
      expect(player.snapshot.activeTracks).toBeLessThanOrEqual(2);
    }
    player.playVictory();
    expect(player.snapshot.scheduling).toBe(false);
    player.stop();
    const noteCount = context.started.length;
    vi.advanceTimersByTime(5000);
    expect(context.started).toHaveLength(noteCount);
    expect(player.snapshot.activeTracks).toBe(0);
    player.destroy();
    expect(context.nodes.slice(1).every((node) => node.disconnect.mock.calls.length === 1)).toBe(true);
  });

  it("fades the old score instead of cutting it, and lets the fanfare ring into the next one", () => {
    player.play(BIOME_PROFILES.Rolling, DAY);
    vi.advanceTimersByTime(1500);
    const sounding = context.started[context.started.length - 1].source;
    player.playVictory();
    expect(sounding.disconnect).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(player.snapshot.activeTracks).toBe(1);
    const fanfare = context.started[context.started.length - 1].source;
    player.play(BIOME_PROFILES.Arid, DAY);
    expect(fanfare.disconnect).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(fanfare.disconnect).toHaveBeenCalledOnce();
    expect(player.snapshot).toMatchObject({ activeTracks: 1, scheduling: true });
  });

  it("shares samples between neighbouring notes and forgets the oldest ones", () => {
    const bank = new InstrumentBank(new AudioContext());
    const first = bank.get("harp", 60);
    expect(first).toMatchObject({ rate: 1, loops: false });
    expect(bank.get("harp", 62).buffer).not.toBe(bank.get("harp", 59).buffer);
    expect(bank.get("harp", 61).buffer).toBe(first.buffer);
    expect(bank.get("harp", 61).rate).toBeCloseTo(2 ** (1 / 12));
    for (let pitch = 30; pitch < 100; pitch++) {
      for (const instrument of ["marimba", "pizzicato", "timpani", "kalimba", "spiccato", "bells"] as const) {
        bank.get(instrument, pitch);
      }
    }
    expect(bank.size).toBeLessThanOrEqual(96);
    expect(bank.has("harp", 60)).toBe(false);
  });

  it("skips a stalled clock without synthesizing missed beats in a burst", () => {
    player.play(BATTLE_PROFILE, { ...DAY, kind: "battle" });
    const before = context.started.length;
    context.clockOffset = 120;
    vi.advanceTimersByTime(25);
    expect(context.started.length - before).toBeLessThanOrEqual(24);
    expect(context.started.slice(before).every((note) => note.time >= context.currentTime - 0.025)).toBe(true);
  });

  it("adapts weather and pressure at the next bar without restarting the musical clock", () => {
    player.play(BATTLE_PROFILE, { ...DAY, kind: "battle" });
    vi.advanceTimersByTime(2000);
    const bar = player.snapshot.bar;
    player.setPressure(0.9);
    player.setWeather(WeatherType.Storm);
    expect(player.snapshot).toMatchObject({ bar, pressure: 0.9, weather: WeatherType.Storm });
    vi.advanceTimersByTime(2000);
    expect(player.snapshot.bar).toBeGreaterThan(bar);
    expect(player.snapshot.activeTracks).toBe(1);
  });

  it("stops scheduling on suspension/hidden pages and safely resumes or closes", () => {
    player.play(BATTLE_PROFILE, { ...DAY, kind: "battle" });
    context.setState("suspended");
    const count = context.started.length;
    vi.advanceTimersByTime(1000);
    expect(context.started).toHaveLength(count);
    expect(player.snapshot.scheduling).toBe(false);
    context.setState("running");
    expect(player.snapshot.scheduling).toBe(true);
    player.setPaused(true);
    expect(player.snapshot.activeVoices).toBe(0);
    vi.advanceTimersByTime(3000);
    player.setPaused(false);
    expect(player.snapshot.activeTracks).toBe(1);
    expect(player.snapshot.scheduling).toBe(true);
    context.setState("closed");
    expect(player.snapshot).toMatchObject({ activeVoices: 0, activeTracks: 0, scheduling: false });
  });
});
