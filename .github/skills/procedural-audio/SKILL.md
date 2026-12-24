---
name: procedural-audio
description: Create and modify procedural audio (music, SFX, footsteps) using Web Audio API in 2D&D
license: MIT
---

# Procedural Audio System

All audio in 2D&D is synthesized at runtime via the Web Audio API — no external audio files.
The main engine lives in `src/systems/audio.ts`; immutable scores and motifs
live in `src/data/music*.ts`, notation in `src/systems/musicNotation.ts`,
arrangement in `src/systems/music.ts`, instruments in `src/data/instruments.ts`
and `src/systems/instrumentSynthesis.ts`, and audio-clock scheduling/owned
voices in `src/systems/musicPlayback.ts`.
Focused trap synthesis lives in `src/systems/trapAudio.ts`. See
[`docs/audio.md`](../../../docs/audio.md).

## Architecture

### Audio Engine Singleton
```typescript
import { audioEngine } from "../systems/audio";

// Must be called from a user gesture (click/keydown) — browsers block autoplay
audioEngine.init();
```

### Gain Node Graph
```
AudioContext.destination
  └── masterGain (volume * muted)
       ├── musicGain  (music tracks)
       ├── sfxGain    (attack, chest, dungeon, potion, trap SFX)
       ├── dialogGain (NPC dialogue blips)
       └── footstepGain (terrain footsteps, very low volume)
```

### Volume Persistence
All volume settings are persisted with accessibility settings in the versioned
`2dnd_preferences` document. `audioEngine` subscribes to that shared store so
title and in-game controls update the live gain graph immediately. The legacy
`2dnd_audio_prefs` key migrates automatically and preferences remain separate
from `2dnd_save`.

```typescript
audioEngine.setMasterVolume(0.8);  // Affects all channels
audioEngine.setMusicVolume(0.6);   // Music only
audioEngine.setSFXVolume(0.4);     // SFX + footsteps
audioEngine.setDialogVolume(0.5);  // Dialog blips
audioEngine.toggleMute();          // All persisted to localStorage
```

## Scores

Each `MusicProfile` is a written piece: mode, meter, `theme` (8 bars),
`harmony` (8), `bridge` (4), `bridgeHarmony` (4), plus key (MIDI), bpm and the
players (`lead`, `partner`, `pad`, `figure`, `bass`, accompaniment, bass and
percussion styles, `hall`). The notation is described in `docs/audio.md`.

- Regions, battles and story moments: `src/data/music.ts`.
- Towns by canonical city name: `src/data/musicTowns.ts`.
- Dungeons by canonical ID: `src/data/musicDungeons.ts`.
- Bosses: `BOSS_OVERRIDES` spreads one of four themes, then sets key, bpm and players.

Write a singable melody with a repeated rhythm, end bar 4 open and bar 8 on the
tonic chord, and run `tests/musicNotation.test.ts`: it reports wrong bar
lengths and held notes a semitone above a chord tone.

### Area routing

Overworld prioritizes dungeon, city, sailing, then the outdoor region.
`playDungeonMusic(dungeonId)` uses `DUNGEON_PROFILES` keyed by canonical dungeon
ID, including Tideglass Grotto. `playCityMusic(cityName, period)` supports the
same dusk/night shift as outdoor music. Shop resolves the canonical `cityId`;
never select a score from a title containing district/shop names.

Always refresh music at a chunk boundary, even if `changeZoneWeather()` returns
false. The engine deduplicates kind/ID/day-night, so updates within an unchanged
area do not restart the phrase. Return from Battle or Shop restores area music
through normal Overworld creation. Music selection never mutates campaign state.

## Orchestral Layers

`buildMusicBar()` arranges a sixteen-bar verse: statement, answer, breath
(bridge) and lift. State the written theme plainly first. Every note has a role
(`lead`, `counter`, `pad`, `figure`, `bass`, `percussion`), and `STAGE` in
`musicPlayback.ts` sets that role's level, pan and hall share. Keep the melody
loudest. Layers are deterministic and never consume gameplay RNG.

Night/snow/fog reduce layers. Title, ending and defeat stay drum-free.
Battle derives pressure from the actual combined party HP, including KO actors;
damage/healing refresh context, and 35% HP or less adds urgency at the next bar.
Never restart the track or change tempo for an arrangement update.

`ProceduralMusicPlayer` uses 150-ms lookahead against the audio clock.
Rejoin at the current bar after stalls, pause scheduling for hidden/suspended audio,
and resume only one scheduler. Own every voice/envelope/filter and independently
gained crossfade; disconnect ended/cancelled nodes, cap outgoing tracks at one,
and cancel fanfare voices too. Reuse the engine noise buffer for weather
and traps. Set a voice's gain to 0 before scheduling its envelope, or the note
can open with a full-volume click. Audio variation uses the existing seeded helper with its own stream.
Retire music voices on the existing audio-clock tick, not per-note EventTarget
handlers, so strict DOM-listener cleanup assertions do not depend on musical phase.
Do not persist any arrangement/clock/voice/pressure state.

### Night Mode
Dusk/night plays the same score two semitones lower and 12% slower, without drums. Dungeon themes ignore
outdoor time. `buildMusicPhrase()` is deterministic and consumes no shared RNG.

## Campaign ending music

`audioEngine.playEndingMusic()` selects the warm, resolved `ENDING_PROFILE`.
Keep `ending` as its own `TrackKind`, include it in `playAllSounds()`, and call
`playTitleMusic()` before Ending hands off to Boot so the ending loop does not
continue on the title screen.

## Defeat result music

`audioEngine.playDefeatMusic()` selects the slow natural-minor
`DEFEAT_PROFILE`. Keep `defeat` as its own `TrackKind`, include it in
`playAllSounds()`, and start it from `DefeatScene` rather than Battle so the
result sequence owns its music lifecycle. Stop the weather overlay first with
`playWeatherSFX(WeatherType.Clear)` without mutating the persisted weather state.

## Campaign cutscene cues

`audioEngine.playCutsceneCue()` accepts the typed cues exported by the cutscene
data hub. Keep cue selection in immutable cutscene definitions and synthesis in
`audio.ts`. Route cues through the existing SFX channel, keep them short, and
disconnect each oscillator and gain node after `ended` so long cutscene chains
do not retain Web Audio graph nodes.

## Adding New SFX

SFX methods follow this pattern using the `sfxGain` node:

```typescript
playNewSFX(): void {
  if (!this.ctx || !this.sfxGain) return;
  const ctx = this.ctx;
  const dest = this.sfxGain;

  // Create oscillators/noise, connect through gain nodes to dest
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = 440;
  gain.gain.setValueAtTime(0.15, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(ctx.currentTime);
  osc.stop(ctx.currentTime + 0.25);
}
```

### Existing SFX Catalog

| Method | Sound Design | Trigger |
|--------|-------------|---------|
| `playAttackSFX()` | Swoosh + impact thump + metallic clang | Normal melee/spell hit |
| `playMissSFX()` | Airy highpass whoosh + descending pitch | Missed attack |
| `playCriticalHitSFX()` | Deep slam + noise crunch + rising sting + bell | Critical hit (nat 20) |
| `playChestOpenSFX()` | 4-note ascending twinkle + shimmer | Opening a chest |
| `playDungeonEnterSFX()` | Deep boom + eerie tone + stone scrape | Entering a dungeon |
| `playTrapSFX(type)` | Per-type oscillator/noise profile | Triggering a dungeon trap |
| `playPotionSFX()` | 3 glug bubbles + healing shimmer | Using a consumable |
| `playSpellSFX()` | Rising magical charge + bright release | Spell presentation |
| `playAbilitySFX()` | Compact class-action pulse | Ability presentation |
| `playDefendSFX()` | Two-tone shield brace | Defend presentation |
| `playFleeSFX()` | Rising filtered retreat sweep | Flee attempt |
| `playFaintSFX()` | Descending collapse tone | Once-only faint state |
| `playFootstepSFX(terrain)` | Filtered noise burst, varies by terrain | Every player step |
| `playDialogueBlip(pitch)` | Quick square wave blip | NPC dialogue (future) |
| `playCutsceneCue(cue)` | Typed procedural sting | Campaign cutscene step |
| `playGatheringStartSFX(discipline)` | Discipline-specific start cue | Gathering begins |
| `playGatheringActionSFX(discipline, action)` | Short input feedback | Gathering input |
| `playGatheringResultSFX(success, rarity)` | Success/failure rarity phrase | Gathering resolves |
| `playDiceCue(outcome)` | Deterministic short oscillator phrase; returns cleanup | Already-resolved dice presentation |

### Footstep Terrain Mapping
The `playFootstepSFX(terrainType)` method uses the Terrain enum value to pick filter parameters:
- Grass (0): soft rustle, high filter, low volume
- Sand (4): shifting sound, highpass filter
- Mountain (2): rocky crunch, low filter
- Swamp (14): squelch, lowpass filter
- DungeonFloor (9): echoing stone tap

## Weather Ambient SFX

Weather SFX use looping noise buffers routed through `sfxGain`:
- **Rain**: Lowpass-filtered white noise (800Hz cutoff)
- **Snow**: Very soft highpass noise (3000Hz)
- **Sandstorm**: Bandpass noise (1200Hz, Q=0.8)
- **Storm**: Heavy lowpass rain + periodic sine thunder rumble
- **Fog**: Sustained low sine drone (80Hz)

## Testing

Audio tests verify the API surface and state (no actual audio output in test env).
`music.test.ts` covers every canonical chunk/city/dungeon, distinct melodies,
day/night, unchanged definitions/RNG and track deduplication.
`e2e/area-music.spec.ts` drives actual travel, interiors and returns in muted
headless Chromium:
```typescript
expect(typeof audioEngine.playAttackSFX).toBe("function");
expect(() => audioEngine.playAttackSFX()).not.toThrow(); // no-op without AudioContext
```

## Common Pitfalls
- ❌ Never add external audio files — synthesize everything
- ❌ Never call `audioEngine.init()` outside a user gesture — browsers will block it
- ❌ Don't forget to add new SFX methods to the `playAllSounds()` demo and test file
- Trap profiles belong in `trapAudio.ts`; keep `audio.ts` as the public routing
  surface.
- ❌ Don't use volumes above 0.3 for individual oscillators — they stack up quickly
- ❌ Don't leave ended cutscene oscillators or gain nodes connected
- Battle presentation owns action-cue selection so scenes do not play the same
  synthesized cue twice.
- Dice cues must not use shared RNG or noise buffers. Their scene-owned manager
  cancels cues on replacement, skip, preference changes, and shutdown.
