# Agent guide

High-signal operating guide for changes to 2D&D. Read the relevant detailed
page in [`docs/`](docs/README.md) and matching
`.github/skills/*/SKILL.md` before editing. Repository-wide constraints remain
authoritative in [`.github/copilot-instructions.md`](.github/copilot-instructions.md).

## Snapshot

| Contract | Current value |
| --- | --- |
| Product | Browser/Electron JRPG, release v2.0.0 |
| Development/CI Node | 26.12.1, pinned in `.nvmrc`; embedded Node remains Electron-owned |
| Runtime | Phaser 4.3.0 |
| Language | TypeScript 7.0.2, strict, ES2020 |
| Build/test | Vite 8.4.2, Electron 45.7.0, electron-builder 26.18.0, Vitest 5.1.2, Playwright 1.66.0 |
| DOM tests | happy-dom 21.0.4 |
| Save schema | 29 |
| Deployment | `synctune-gaming/2dnd` Pages showcase at `https://2dnd.synctune.it/`, game at `game.html`; tagged unsigned desktop releases |
| Assets | Procedural graphics and Web Audio only |

Only current `main` is shipped behavior. Treat issues and open pull requests as
future work until merged.

## Task routing

| Domain | Data/contracts | Mechanics/state | Phaser/presentation | Tests |
| --- | --- | --- | --- | --- |
| Combat/status/elements | `src/data/{abilities,spells,elements}.ts` | `src/systems/{combat,groupCombat,battleActions,statusEffects}.ts` | `Battle.ts`, battle managers/renderers | `combat`, `groupCombat`, `battleActions`, `statusEffects`, Battle E2E |
| Difficulty/rules | `src/data/difficulty.ts` | `difficulty.ts`, `difficultyState.ts`, `difficultyEditor.ts`, `enemyTactics.ts` | focused difficulty manager, creation/settings/slots | frozen baseline, per-mode domain suites, difficulty E2E |
| Timed decisions | `src/data/battleTiming.ts` | `battleTiming.ts`, `battleTimingSettings.ts` | Battle/timing/decision-menu managers | timing/scene/save/input tests + timed-battle E2E |
| Physical/anatomy combat | `damageTypes.ts`, `anatomy.ts`, `itemCombat.ts`, monster metadata | `physicalCombat.ts`, existing combat/action owners and Codex normalization | shared `battleBodyTarget.ts`, hero/manual companion adapters | physicalCombat/physicalCombatSave and physical-combat E2E |
| Resolved dice | immutable `rollResults.ts` receipts | `dice.ts`, `effectRolls.ts`, redacted `dicePresentation.ts`, visual `diceMotion.ts` | scene-local dice/battleDice managers, procedural SVG scene overlay, existing Battle log | dicePresentation/diceManager/effectRollReceipts/rollReceipts/diceMotion/diceRenderer and dice E2E |
| Hero progression | `src/data/classProgression.ts`, canonical class/action/talent definitions | `classProgression.ts`, `classProgressionState.ts`, `heroItemState.ts`, `classProgressionDebug.ts` | `heroProgression.ts`, rest/equipment adapters | progression/state/item/debug/battle/layout suites, multiclass E2E |
| Prestige paths | `prestige.ts`, `prestigeActions.ts`, `prestigeLore.ts` | same progression engine/context/normalizer; `systems/prestige.ts` for inspection | existing hero progression manager | prestige/entry/save/battle suites, prestige browser/Electron flows |
| NG+/epic | `newGamePlus.ts`, `newGamePlusContent.ts`, `epicProgression.ts` | NG+ factory/state/slots/scaling; existing progression engine and runtime companion owner policy | title/save-slot NG+ manager, existing progression/result UI | carry/slots/save/scaling/epic suites and NG+ browser/Electron paths |
| Party/gambits/inventory | `src/data/companions.ts` | `party.ts`, `gambits.ts`, `inventory.ts` | `partyOverlay.ts`, `battleParty.ts`, followers/renderers | party/companion/gambit/inventory suites |
| Quests/cutscenes | `quests.ts`, focused `cutscene*.ts` | `quests.ts`, `questState.ts`, `cutscenes.ts` | quest/cutscene managers, `Cutscene.ts`, `Ending.ts` | quest/cutscene/campaign E2E |
| Cutscene scenery | exhaustive `cutsceneScenery.ts` profiles | deterministic five-layer `systems/cutsceneScenery.ts` | shared `renderers/cutsceneBackdrop.ts`, Cutscene/Ending | geometry/contrast/transport + every-scene replay catalog |
| World/map/traps | `map*.ts`, `chunks.ts`, `cities.ts`, `dungeons.ts`, `traps.ts` | `movement.ts`, `traps.ts` | map/city/trap/fog managers/renderers | map, city, trap, fog, movement |
| Sea navigation | `nautical.ts`, `islands.ts`, `seaMonsters.ts` | `nautical*.ts` | Overworld/map/audio | nautical unit and E2E |
| NG+ secret island | nautical island metadata, `islands.ts`, Codex lore | `islandAccess.ts`, `systems/islands.ts`, nautical/save normalization | existing sailing, city, map, inn and lore adapters | island access/recovery/carry and actual sailing/reload flows |
| Events/social/achievements | matching `src/data/` modules | matching `src/systems/` modules | managers/overlays/social renderer | matching unit and E2E |
| Fictional devotion | `devotion.ts`, focused `devotion*.ts` content | `devotion.ts`, `devotionState.ts`, `devotionTemples.ts`, profile/debug | devotion manager + native accessibility bridge | devotion, temple, integration, save and browser suites |
| Gathering/crafting | matching `src/data/` modules | matching systems + state normalizers | matching managers | matching unit and E2E |
| Tavern/festival games | `minigames.ts`, focused lore/event data | `minigame*.ts`, nautical/weather helpers | minigame manager/renderers | rules/economy/recovery/layout + web/Electron multi-input |
| Saves | owning interfaces/defaults | `save.ts`, `saveActor.ts`, `saveSlots.ts`, `saveStorage.ts`, plus focused state normalizers | `managers/saveSlots.ts`, Boot/load/recovery callers | save/slot/validation/availability/domain migration suites |
| Accessibility/input | tutorial/feature definitions | `accessibility.ts`, `input.ts`, `featureDiscovery.ts` | input/tutorial/layout managers | accessibility/input/layout/feature E2E |
| Audio | `music*.ts`, `instruments.ts`, typed data cues | `music.ts`, `musicNotation.ts`, `instrumentSynthesis.ts`, `musicPlayback.ts`, `audio.ts`, `trapAudio.ts` | location-aware callers, read-only party pressure | audio/music/arrangement/playback/lifecycle + browser flows |
| UI/layout | stable IDs/content definitions | `systems/layout.ts` | `managers/layout.ts`, owning manager/renderer | layout unit + clean-layout E2E |
| Raster art/buildings | `cityInteriors.ts`, `interiorBooks.ts`, dungeon visual themes | `pixelArt.ts`, `terrainArt.ts`, `sculptArt.ts`, `humanoidArt.ts`, `monsterArt.ts`, `monsterBodies.ts`, `actionEffects.ts` (one recipe per move), guarded interior claims/study | focused texture, room, landmark, minimap and shop renderers | raster/footprint/recovery suites and actual graphics journeys |
| Desktop shell | typed preload contracts | `electron/security.ts` | `electron/main.ts`, `preload.cts` | security Vitest + Electron Playwright |
| Steam preparation | `steam/config.ts`, placeholder VDFs, emulation recipe | preparation/upload utilities, `hacks/lib/steam-payload.mjs` | existing Electron shell, shared `textEntry.ts` | Steam contracts + Deck/install-lifecycle equivalents |
| Release command | npm patch or explicit SemVer, manifest/lock/release references, `release.yml` | `hacks/release.mjs` | `scripts/release.sh` entry point | mocked version/commit/pull-request/tag/CI/rollback integration |
| Game patches | signed renderer bundle per release, `src/data/patchNotes.ts` must match the released version, `PATCH_SHELL` for `electron/` changes | `electron/patches.ts`, `hacks/build-patch.mjs` | title **What's New** page | `tests/patches.test.ts`, `electron-tests/patching.spec.ts` |

## Required workflow

1. **Inspect:** check current branch/base, related data/system/manager/renderer,
   callers, tests, docs, skills, and merged history. Search for an existing
   helper before creating one.
2. **Implement:** change the authoritative layer first, then adapters and
   presentation. Keep IDs stable and edits focused.
3. **Targeted validate:** run the smallest related Vitest files and focused
   Playwright specs.
4. **Full gate:** run install/audit, typecheck, full Vitest, browser and Electron
   Playwright, web/desktop builds, and `git diff --check`.
5. **PR/CI:** push a review branch, open a PR, wait for PR CI and CodeQL, and
   resolve every failure and review comment. Do not merge without explicit
   instruction.

PR/desktop CI concurrency is ref-scoped (`pr-${{ github.ref }}` and
`desktop-${{ github.ref }}`), with `cancel-in-progress: false`. Preserve the
complete gate, existing permissions, and triggers; never weaken checks to
accelerate an independent feature branch.

Tagged release and main-only Steam preparation use five balanced browser shards
after preliminary verification; every shard must pass before native packaging.
Only superseded PR CodeQL runs may be cancelled. Main-push/scheduled scans and
active Pages publications must not be cancelled by newer runs.

```bash
npm ci
npm audit
npm run typecheck
npm test
npm run test:browser
npm run test:desktop
npm run build
npm run build:desktop
git diff --check
```

Run `npm run test:browser:install` once when Chromium is absent.
Run `npm run benchmark:baseline` on the current base commit before
performance-affecting work and record its commit, environment, and output in the
owning issue or pull request.

PR verification, browser shards and paired measurements run independently;
`build` still requires every applicable job to succeed.
Performance validation retains raw samples, host load and deterministic frame-work
counts. PR CI compares exact clean base/head builds with one harness in
base/head/head/base order and runs all browser cases across five single-worker
shards. The existing `build` check aggregates the complete gate; do not disable
slow-test warnings, raise bundle limits or treat busy-host timings as portable
budgets. Vitest uses isolated bounded threads and content-aware transform caching.
The browser wrapper's balanced shard plan verifies native test-list selection
and retains every case exactly once plus JSON receipts for clean passing shards.

Local validation is headless only. Never launch visible native windows or
control the developer's desktop. The Chromium configuration explicitly selects
headless mode; native release gates belong on isolated CI/virtual displays.

## Non-negotiable invariants

- Strict TypeScript, explicit types, no `any`, no unsafe nested save casts.
- No external image/audio assets, gameplay network calls, or runtime mutation
  of shared definitions.
- Electron uses `app://2dnd`, sandboxed context isolation, denied permissions
  and remote requests, traversal-safe protocol resolution, and narrow typed IPC.
- Desktop diagnostics use bounded rotating logs under Electron user data.
  Save & Return to Title remains autosave-first; only the title renderer may
  request application quit through the validated zero-argument IPC.
- Build scene payloads with `createSharedSceneState()`; preserve player, bosses,
  Codex, time, weather, and special NPCs.
- `SceneTransitionManager` owns fades. Fade-complete is authoritative; the
  duration-plus-grace timer is recovery only.
- `battleActions.ts` owns party action validation, targets, resources, and
  one-action/one-bonus-action economy.
- Aimable parts share monster HP and the normal status clock. Keep whole-target
  confirmation unchanged; validate optional parts before RNG/resources. Apply
  statuses, physical profile/local override, then elements; never stack whole
  and part weakness or bypass whole-body immunity. Persist only observed Codex
  scope/type IDs in schema v23; retain exact old/custom weapon ownership and
  valid v22 activity/physical-preview authority during migration.
- Body armor declares type-specific physical resistances independently of AC.
  Party wrappers resolve live equipped armor, including old canonical copies;
  basic/physical special monster hits share the physical modifier and receipts.
  Pure elemental abilities bypass it. Preserve pre-shield HP when applying
  shield defense so overkill never restores a defeated target.
- Hero class ownership lives in `player.classProgression`; `level` mirrors its
  total. Starting identity never changes with appearance or multiclass entry.
  Prepare one frozen receipt at rest, preserve rest credits across reload, and
  commit one expected-level choice atomically. Normal progression stops at 20;
  companions stay single-class. Six registered five-rank prestige paths use
  the same engine and inclusive entry-only world/social checks. NG+ extends
  total to 30 through one registered ten-rank epic track, without raising
  base/prestige ownership above 20. Track-only talents never enter generic scans.
- NG+ uses a protected completed manual source and distinct manual destination;
  Autosave becomes active normally. Strict inspection never restores/migrates/
  names/activates the source. Preserve exact frozen/rest/deferred grants and
  item links; retire pending activities without refunds or replay. See
  [New Game+](docs/new-game-plus.md).
- Starfall Atoll uses validated NG+ metadata and the actual serviceable boat/
  dock, never discovery or lore authority. Hide ordinary markers and travel
  entries, keep base terrain Water, and recover ineligible interiors safely.
- Resolve mechanics before animation; presentation never spends resources or
  controls authoritative outcomes.
- Battle monsters never fly or hover. Place every formation footpoint on the
  ground, use visible per-frame foot anchors, preserve planted poses and contact
  shadows, and derive aiming/effect positions from actual sprite bounds.
- Battle commands keep distinct procedural icons and appear only for accepted
  controlled decisions, never during action presentation. Portrait HP/MP cards
  can compact through preference v4. Enemy HP appears only on a hovered/focused
  valid target with `hpRevealed`, never as persistent rows or hidden values.
- Keep the selected Battle folio visible while choosing an enemy, with command
  inputs disabled until cancel/commit. Read command readiness from
  `data-battle-commands-enabled`, not the separate visibility marker.
- The small portrait timeline is a read-only stable-ID initiative/surprise projection.
  Remove inactive actors immediately without splicing or advancing scheduling;
  never expose initiative arithmetic or persist presentation state.
- Size battle monsters with `getBattleFormation` and place the party with
  `getBattlePartyPlacement`; never hand-place actors. Hit cues come from
  `describeBattleCue` after resolution; flashes and shakes respect reduced
  motion and high contrast.
- The 3D view in `renderers/depth/` only mirrors the flat map. Game code keeps
  creating and moving flat sprites; never store state in the 3D world or place
  actors there. Sprites hidden behind it get their clicks through
  `WorldView`. New tall map objects must stay readable around the hero, and
  every scene must still work without WebGL.
- Inanimate objects are solid models from `systems/propModels.ts`; give every new
  furniture kind, prop terrain or puzzle element a recipe there. Draw interface
  boxes with `paintPanel` and gauges with `paintBar`, never plain rectangles.
- City street art comes from `systems/cityArt.ts` keyed by biome and stable
  building ID; landmarks (fountain, market pavilion, shrine, windmill) keep
  their blocked tiles. Ambient life, smoke and footsteps live only in
  `renderers/ambience.ts`, are planned by `systems/ambientLife.ts` without
  gameplay RNG, and vanish under reduced motion.
- Region cards, charting fees and signposts derive from fog keys and map data
  (`systems/regions.ts`); they add no save fields and never name secret places.
- Reveal dialogue through `TypewriterText`; the first confirm completes the
  line and reduced motion shows it whole. All city/quest/special talk goes
  through the shared `openTalkBox` in `managers/dialogue.ts`.
- Dialogue portraits use explicit staged `speakerActorId` references and the
  same live hero/NPC/boss art as the scene. Cutscene/Ending share measured copy,
  Speaking/Listening labels, reflow and cleanup-safe portrait texture leases.
- World city landmarks span multiple cartographic tiles but preserve the exact
  existing gate, collision and route authority. Share fog-redacted frames across
  initial/reveal/atlas rendering; retain NG+ secrecy and ordinary island Water.
- Every cutscene has distinct illustrated scenery, not a flat-color fallback.
  Keep the exhaustive ID registry, changed boss aftermaths, sea-correct Kraken,
  five bounded layers and one Graphics buffer. Replay/ending share the painter;
  no scene-owned art state enters saves or consumes gameplay RNG.
- World animation preserves externally owned positions and facing textures.
  Remove idle tweens on unbind and settle live reduced motion immediately.
  Pixel impacts use one owned Graphics/tween per actor, at most eight active.
- Music plays written scores through synthesized instruments: deterministic bars, audio-clock lookahead, isolated audio
  RNG and owned voices/track gains. Weather and party pressure adapt layers at
  bar boundaries without restarting tempo or serializing presentation state.
  Retire voices on that clock without per-note EventTarget listeners.
- Standard is unlimited. Timed mode persists only bounded per-campaign settings,
  counts accepted hero/manual decision time, and validates Defend once at timeout.
  Pause real input/presentation blockers, not normal logs or non-blocking notices.
  Never serialize a deadline or let runtime duration suggestions enable timing.
- Timing settings are Overworld-only. Clear actor/companion combat effects after
  result/reward hooks and before outgoing Battle autosave, not only at handoff.
- Dice views consume exact immutable receipts, redact hidden AC/DC and enemy
  modifiers/totals, never use shared RNG, and never create an input-block reason.
  Match pixel-art faces and bitmap numerals to the game. Battle has a fading
  action notice and one on-demand history; do not add a duplicate dice strip.
  Dice use the measured game viewport, not a dock. Battle details join its
  existing log; no history survives exit. Non-battle results expire after a
  short reading interval. Event reset and scene cleanup clear views/cues/timers.
- Damage/healing receipts separate real faces/signed modifiers, recorded
  adjustments, resolved amounts and actual HP deltas. Capture at the existing
  roll/write owner, preserve RNG/hook timing and finite fractional legacy
  effects, render shared area pools once, and never fabricate fixed/derived dice.
- Physical dice motion uses deterministic measured travel/tumble/bounce over
  the game, not outcome-deciding physics/RNG. Keep its layer pointer-transparent,
  its faces exact and its objects/listeners cleanup-owned. Instant/reduced
  motion and skip stay immediate; never wait on a throw to advance mechanics.
- Ordinary roll displays default to All and may be turned Off. Canonical attack
  critical/fumble feedback always remains visible, including with Off, while
  Instant/reduced motion stays static. Never reclassify checks/saves/initiative.
- Use stable IDs for combatants, quests/stages/objectives/rewards, cutscenes,
  shops, traps, events, recipes, transactions, features, and layout items.
- Persist authority, not derived presentation. Every schema change requires
  defaults, normalization, cross-field validation, migration, and corruption
  tests.
- Standard difficulty is exact baseline. Compose canonical profile and future
  scale once; keep base monster stats for Codex, clamp encounter pressure last,
  preserve neutral currency rounding, and keep accessibility/dice preferences
  outside profile classification. See [Difficulty](docs/difficulty.md).
- Mid-campaign edits require explicit confirmation and safe exploration with
  no pending authoritative outcome. Use `changeCampaignDifficulty()` for
  no-op detection, bounded causes, atomic save rollback and irreversible preset
  challenge loss; never replay old rewards or recovery.
- Minigame histories never authorize payment. Use exact pending IDs/revisions,
  permanent settlement watermarks, finite milestone claims, and save-before-reveal
  rollback; archery preview motion never writes saves.
- Devotion uses an original fictional pantheon only, independent bounded
  scores and canonical once-only sources. Legacy heroes remain unaffiliated;
  every choice retains the campaign. Blessings use the normal status clock;
  qualification queries are optional extension points, not campaign gates.
- Route all release input through semantic contexts; do not add scene-local
  gamepad/touch mappings or conflicting production/debug keys.
- Release-based Phaser controls use `bindPointerRelease()` from `utils/ui.ts`
  unless they already capture stable intent, as Battle targets and atlas drags
  do. Require the same live control's press, clean up held gestures on blur/
  visibility/replacement/shutdown, and shield modal interiors from the backdrop.
- Shared `systems/textEntry.ts` / `managers/textEntry.ts` own the controller
  keyboard for names/slot labels/search, modal isolation, cancellation and
  focus restoration; the input adapter re-exports the existing text-entry API.
- Shared discrete pulses release after Phaser poststep, with owned tokens and
  listeners cleaned on blur/visibility/disconnect/context/scene/destruction.
  A pulse never releases another held owner or reaches a replacement scene.
  Held touch directions release the same way, never on a timer, and a new
  press settles a pending release of its key before sending its keydown.
- Steam SDK, Steam achievements, Cloud and native Steam Input API are disabled.
  Stage native Linux x64, Windows x64 and inspected macOS universal payloads;
  bind format-v2 receipts to current versions/notices and platform-qualified
  corresponding source. Reverify private copies/VDFs and the approved workflow
  commit before SDK invocation. Packaged same-version reinstall is equivalent
  evidence, not a Steam-client or cross-version update claim.
  Keep legal/source text LF-stable across checkouts; compare Windows native
  read/write flags without relaxing POSIX execute bits or any file hashes.
  Native icon PNG/ICO/ICNS files are ignored generated outputs; packaging
  regenerates them before source notices, and tests use owned temp directories.
  Never sync Chromium profiles or claim Proton/Deck/partner validation from
  equivalent tests. Upload requires explicit protected human authorization;
  `SetLive` stays empty.
- `TitleMenuManager` owns title selection, large pointer targets, and semantic
  D-pad/confirm activation; keep overwrite confirmation usable in landscape.
- Own and clean up listeners, timers, tweens, emitters, DOM controls, texture
  leases, and transient containers.
- Keep art RNG-independent and preserve explicit actor frames and anatomy
  anchors. Building rooms append after street districts; persist furnishing
  claims and canonical study tokens, not redundant room fog or presentation.
  Keep original shop identities for negotiations and crafting. See
  [Graphics and buildings](docs/graphics.md).
- Shop/library/home facades use blocked street footprints and real doors;
  walk-through floors remain freely traversable. Closed residences have no
  connection or hit target. Scene scenery shares
  `pixelArt.ts` scan conversion through `pixelScenery.ts`, retaining depth bands.
- `uiTheme.ts` resolves local heading/body/data fonts before measurement.
  Appearance choices/normalization live in `appearance.ts`; schema-v28 optional
  cosmetics share the hero descriptor, cache key and texture leases without
  changing class identity, equipment or mechanics.
- Reveal the current city's complete interior/districts through
  `FogOfWar.revealCity()` on entry and recovery, without revealing other places.
  Archery/dice venues are tangible props, not letter flags. Named cutscene NPCs
  share canonical city palettes/textures; bosses use monster-family art.
- City services share `systems/cityServices.ts` hours and real doorway checks:
  Night closes every non-inn service, including shipwright work; inns stay open.
  Keep exterior signs, town map pins (both from `cityEmblems.ts`; new services
  need an emblem) and accessible service descriptions,
  retain clerks after inn rest, and
  derive non-interactive rugs for walk-through floors without changing tiles.
  Optional supplies/books have no plus signs, automatic search hints or minimap
  loot markers; keep story guidance and the underlying interactions.
- Install accessibility in every scene; support text scales, high contrast,
  reduced motion, non-color cues, touch, and gamepad cursor flows.
- Inject `installSceneLayoutAudit` into `installSceneAccessibility`. Keep pure
  preferences Phaser-free, settled DOM/text updates idempotent, and changed layout
  groups next-frame audited with shutdown/stale-owner guards.
- Use `debugLog()`/debug panels, never production `console.log`.
- At 1,000 source lines, consider extraction before adding responsibility.

## Frequent regressions and the correct pattern

| Pitfall | Correct pattern |
| --- | --- |
| Fixed UI coordinates or raw menu indexes | Stable layout IDs, measured bounds, filtered entries, focus restoration |
| Timer-driven scene start | Fade-complete listener plus delayed recovery watchdog |
| Partial scene payload | `createSharedSceneState()` and update every caller/test |
| New field without migration | Interface + default + unknown normalization + cross-field repair + schema bump + tests |
| Duplicate combat logic in scene/AI | Plan and execute through `battleActions.ts` and existing combat/status/element helpers |
| Keyboard fix that breaks touch/gamepad | Semantic action/context in system layer, browser adapter in `managers/input.ts` |
| Browser test on stale server/root path | `npm run test:browser`; fresh strict port and `/2dnd/` default |
| Docs copied from an issue or branch | Verify current `main`, source constants, package manifest, and merged PR |
| Parallel features merged in arbitrary order | Identify shared files, choose dependency order, rebase after prerequisite, preserve both contracts |
| Targeted tests only | Full typecheck, Vitest, Playwright, build, audit, CI, and CodeQL before completion |
| Other branches replacing queued CI | Scope the PR web concurrency group to `github.ref`; retain `cancel-in-progress: false` |
| Growing scenes/overlays | Extract focused system, manager, renderer, or data module |

## Change checklists

### Persistence

- [ ] Owning interface and creation default updated
- [ ] Parsed value treated as `unknown`
- [ ] IDs, ranges, duplicates, and cross-fields normalized
- [ ] `SAVE_VERSION` incremented for shape changes
- [ ] Deterministic pending state cannot reroll or double-apply
- [ ] Legacy and corrupt data tests added
- [ ] README/docs/instructions/save skill synchronized

### Scene

- [ ] `init()` stores input and resets transient state
- [ ] `create()` calls transition preparation and accessibility installation
- [ ] Every caller passes the complete typed contract
- [ ] Input is blocked while handoff is pending
- [ ] Listeners/timers/tweens/emitters/DOM/textures cleaned on shutdown
- [ ] Reduced motion completes immediately and exactly once
- [ ] Transition contract and browser flow covered

### UI/layout

- [ ] Hidden/disabled entries filtered before layout
- [ ] Stable item/layout IDs used
- [ ] Actual scaled bounds and safe areas measured
- [ ] Hit areas synchronized after reflow
- [ ] Focus restored by ID and clamped
- [ ] Keyboard, pointer, touch, gamepad, 150% text, high contrast, and reduced motion checked
- [ ] Layout audit reports no unintended overlap or clipping
- [ ] Fixed text surfaces fit their natural glyph/padding bounds, not just their outer boxes
- [ ] Resize/preference reflow preserves choices, scores, action IDs and held-input ownership
- [ ] Active notices are deferred behind menus without consuming queued feedback
- [ ] Combined panels are covered; clean individual groups alone do not prove safe coexistence
- [ ] Native desktop has no mobile rails/options; focused physical typing is isolated from WASD gameplay
- [ ] Controller/heading hints use shared icons without changing stable direction or action IDs

### Combat

- [ ] Stable combatant/target IDs used
- [ ] Existing target/resource/action-economy validator reused
- [ ] MP/items/actions consumed only after validation
- [ ] Status then element ordering preserved
- [ ] Duplicate monsters retain independent state and defeat records
- [ ] Mechanics resolve before animation
- [ ] Victory/flee/defeat report once and share guarded cleanup

### Integration and conflicts

- [ ] Confirm prerequisite merge order before combining cross-cutting work
- [ ] Rebase onto current `main` after prerequisites
- [ ] Preserve newer layout, discovery, accessibility, and semantic-input contracts
- [ ] Resolve by ownership layer, not by choosing an entire side blindly
- [ ] Rerun all affected focused suites after conflict resolution
- [ ] Run the complete release gate after integration

## Detailed references

- [Architecture](docs/architecture.md)
- [Physical combat](docs/physical-combat.md)
- [Development](docs/development.md)
- [Testing](docs/testing.md)
- [Save system](docs/save-system.md)
- [Difficulty and Custom rules](docs/difficulty.md)
- [Hero progression](docs/hero-progression.md)
- [Prestige paths](docs/prestige.md)
- [Companions and gambits](docs/companions.md)
- [Inventory presentation](docs/inventory.md)
- [Procedural area music](docs/audio.md)
- [Timed battle decisions](docs/battle-timing.md)
- [Tavern and festival activities](docs/minigames.md)
- [Fictional devotion](docs/devotion.md)
- [Steam preparation](docs/steam.md)
