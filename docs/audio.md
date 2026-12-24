# Procedural area music

[Documentation index](README.md) | [Architecture](architecture.md)

All music and sound effects are synthesized with Web Audio. No external tracks
are downloaded. Master, Music, SFX, Dialog and mute remain shared title/in-game
preferences, separate from campaign saves.

## Area scores

Every region, town, dungeon and battle has a written score: an eight-bar melody
in a question-and-answer form, a four-bar bridge, and a chord progression. City
interiors use the city's score rather than the surrounding chunk's music. Named
shops retain their canonical city's score, including when their display title
contains district and shop names.

| Area | Musical character |
| --- | --- |
| Plains and Heartlands | Flute and violin over harp, D major |
| Woodlands and highlands | Folk jig with oboe and lute; horn calls in 3/4 |
| Frozen reaches | Celesta and glass, slow and sparse |
| Deserts | Oboe in the hijaz mode with hand drums |
| Marshes and scorched lands | Low clarinet and choir; horn over short strings |
| Towns | A theme each: waltz, harbor jig, dwarven march, bazaar, arena fanfare |
| Dungeons | Cello and choir, celesta, forge hammers, kalimba, bells |
| Battles | Brass, driving strings and war drums |
| Bosses | Four themes (doom, dragon, giant, spirit) in each boss's key, pace and voices |
| Sailing | Fiddle shanty in 6/8 |

At dusk and night, outdoor and city scores play lower, slower and with fewer
players. Dungeon
scores are independent of outdoor time and weather. Title and ending music clear
outdoor ambience without changing saved weather. Battle, boss, victory, title, ending
and defeat themes keep their existing roles. Returning from a battle or shop,
entering/leaving an interior and crossing a region boundary selects the correct
area track. Region changes refresh music even when the weather stays unchanged;
updates inside the same track do not restart its phrase.
Local debug `/time` changes refresh the score's day/night variant immediately.

## Adaptive arrangements

A verse is sixteen bars: the theme, its answer, the bridge, then the answer
again with everyone playing. A partner instrument takes the answer and later
harmonizes a third to a sixth below the melody, and every second verse the two
soloists trade places. Drums wait until the theme has been heard once and rest
in the bridge. Night, snow and fog use quieter, sparser layers. Outdoor storms
add rhythmic energy, while title, ending and defeat scores have no drums.

Battle and boss scores derive pressure from the active party's actual combined
HP, including knocked-out allies. At 35% remaining HP or less, additional drums
and a harmony line increase urgency. Healing and damage refresh that
read-only context. The danger drums share the battle's beat. Layer changes take effect at the next bar, never restart the
track or change its tempo, and cannot affect decisions, difficulty or rewards.

## Instruments and hall

`src/data/instruments.ts` describes each instrument by its physics, and
`src/systems/instrumentSynthesis.ts` renders it once into a short stereo sample:

- Bowed, blown and sung tones spread every harmonic over a narrow band and pass
  through body or vowel resonances. The result loops without a seam; sections
  fill the stage and soloists stand in one place. Held notes gain vibrato.
- Plucked, hammered and struck tones add up partials that each ring out at
  their own speed.
- Drums combine tuned modes with shaped noise.

Each part has a fixed level, stage position and share of a generated stone-hall
reverb. A gentle compressor and a treble lift finish the mix. All of it is
deterministic and made in the browser; nothing is downloaded.

`InstrumentBank` renders samples on first use, in slices of about 6 ms per
tick, one bar ahead. A new score starts once its first bar is ready. Notes up to
two semitones apart share a sample, and only the 96 most recent are kept.

## Writing a score

Scores are text in `src/data/music.ts`, `musicTowns.ts` and `musicDungeons.ts`:

```text
theme:   "5,q. 1e 2q 3 | 5h 3 | ..."
harmony: "1 | 3 | 4 | 5 | 1 | 6 | 2+5 | 1"
```

Numbers are scale degrees, `0` is a rest, `'` and `,` move an octave up or down,
and `#` or `b` a semitone. `w h q e s` set the length (`.` adds half) until the
next one. Harmony has one chord per bar, or two joined with `+`; `M` or `m`
forces a major or minor chord. `tests/musicNotation.test.ts` rejects bars of the
wrong length, notes outside the range and held notes that clash with the chord.

## Playback and resource ownership

The player schedules notes against the AudioContext clock with a 150-ms
lookahead, rather than sounding notes on JavaScript interval ticks. A delayed
tab rejoins at the current bar instead of allocating a burst of catch-up voices.
Suspended audio and hidden documents stop music scheduling; returning resumes
without duplicating a scheduler.

Independent track gains overlap for a short crossfade while the hall rings out.
Every sample voice and envelope disconnects after playback or cancellation.
Finished music voices retire on the existing audio-clock tick without per-note
EventTarget listeners, keeping DOM-listener cleanup budgets independent of the
musical phase. The victory fanfare fades into the next track.
Rapid travel retains at most one outgoing track; stop also cancels fanfare
voices and delayed cleanup. Weather refreshes reuse an unchanged overlay.
Ambience and traps share one noise buffer, and audio variation uses
an isolated seeded stream instead of consuming gameplay RNG.

All arrangement, pressure, clock and voice state is runtime-only. Existing
Master, Music, SFX, Dialog and mute controls are unchanged; there are no new save
fields or settings.

## Ownership

`src/data/music.ts`, `musicTowns.ts` and `musicDungeons.ts` own the immutable
scores, boss themes and legacy named-region aliases; `musicPatterns.ts` owns
accompaniment, bass and drum patterns.
`src/systems/musicNotation.ts` reads written scores.
`src/systems/music.ts` resolves profiles, arranges deterministic bars and derives party pressure.
`src/systems/musicPlayback.ts` owns the music clock, voices and crossfades.
`src/systems/audio.ts` routes tracks/cues and owns the shared Web Audio channels.
Initialize the engine only from a user gesture.

Overworld selects music from authoritative city/dungeon/sailing/location state.
Shop resolves `cityId` before considering its legacy town name. Music does not
modify location, weather, RNG, quests or campaign ownership.

`tests/music.test.ts` covers complete map/interior coverage and track deduplication.
`musicNotation.test.ts` checks every written score and
`instrumentSynthesis.test.ts` tuning, loops and levels. `musicArrangement.test.ts`, `musicPlayback.test.ts` and `audioLifecycle.test.ts`
cover deterministic form, adaptive layers, exact scheduling, bounded voices,
stalled/hidden/suspended clocks, crossfades, cancellation and shared noise.
`e2e/area-music.spec.ts` exercises actual chunk crossings, city/dungeon entry,
shop/battle return, dungeon exit, weather changes, phrase development and
damage-driven battle pressure in muted headless Chromium.
