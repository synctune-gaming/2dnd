# Development guide

[Documentation index](README.md) | [Architecture](architecture.md) |
[Testing](testing.md) | [AGENTS.md](../AGENTS.md)

## Working principles

- Use strict TypeScript with explicit parameter and return types.
- Do not use `any`; validate `unknown` with guards.
- Prefer interfaces for object shapes and type aliases for unions/intersections.
- Use `import type` for type-only imports.
- Keep immutable content in `src/data/` and reusable Phaser-free logic in
  `src/systems/`.
- Keep scene orchestration in `src/scenes/`, stateful helpers in
  `src/managers/`, and procedural presentation in `src/renderers/`.
- Reuse existing helpers before adding a parallel implementation.
- Use `debugLog()` and debug-panel APIs; do not add production `console.log`.
- Do not mutate shared monster, item, map, city, dungeon, quest, or recipe data.
- No external image/audio assets and no gameplay network calls.
- When a source file exceeds 1,000 lines, consider extracting a focused module
  before adding another responsibility.

## Where to add common work

| Change | Primary files |
| --- | --- |
| Combat formula or status | `src/systems/combat.ts`, `statusEffects.ts`, `groupCombat.ts` |
| Player/companion action | `src/systems/battleActions.ts`, data action definition, focused tests |
| Prestige path | `data/prestige.ts`, `prestigeActions.ts`, `prestigeLore.ts`; shared class progression/context/normalizer and `systems/prestige.ts` |
| Hero multiclass progression | `data/classProgression.ts`, `systems/classProgression*.ts`, `managers/heroProgression.ts`; see [Hero progression](hero-progression.md) |
| Monster or encounter | `src/data/monsters.ts`, `monsterVariants.ts`, `nightMonsters.ts`, `seaMonsters.ts`, `monsterGroups.ts` |
| Quest | `src/data/quests.ts`, `src/systems/quests.ts`, quest tests |
| Cutscene | focused `src/data/cutscene*.ts`, `src/systems/cutscenes.ts`, cutscene tests |
| World/city/dungeon | `src/data/map*.ts`, `chunks.ts`, `cities.ts`, `dungeons.ts`, map helpers |
| Sea navigation | `src/data/nautical.ts`, `src/systems/nautical*.ts`, `src/data/islands.ts` |
| Fictional devotion | `src/data/devotion*.ts`, `src/systems/devotion*.ts`, `src/managers/devotion*.ts` |
| Gathering/crafting | matching `src/data/`, `src/systems/`, and `src/managers/` modules |
| Tavern/festival games | `data/minigames.ts`, focused `systems/minigame*.ts`, `managers/minigames.ts`, procedural renderers |
| Save field or slot | owning interface/default, normalization module, `save.ts`, `saveSlots.ts`, `saveStorage.ts`, migration/recovery tests |
| Input/control | `src/systems/input.ts`, `src/managers/input.ts`; title selection in `src/managers/titleMenu.ts`; never a scene-local gamepad map |
| UI layout | `src/systems/layout.ts`, `src/managers/layout.ts`, owning manager/renderer |
| Public showcase | `index.html`, `src/landing.css`, generated captures in `public/screenshots/` |
| Texture | focused renderer aggregated by `src/renderers/textures.ts` |
| Audio | `src/systems/audio.ts` and typed domain profile helpers |
| Desktop shell or packaging | `electron/`, `electron-tests/`, `package.json`, desktop workflow |
| Steam depot preparation | `steam/`, `hacks/prepare-steam.mjs`, protected workflow, `docs/steam.md` |
| Shared controller text entry | `systems/textEntry.ts`, `managers/textEntry.ts`, semantic input adapter |

Read the matching `.github/skills/*/SKILL.md` before implementing domain work.

## Dependency and build workflow

Local development and every Node-based CI job use Node.js 26.12.1, the stable
Current release pinned in [`.nvmrc`](../.nvmrc). With nvm installed, run
`nvm install` and `nvm use` before the commands below. GitHub Actions reads the
same file through `node-version-file`; do not add separate version literals.
Existing release and Steam helper minimums remain Node.js 24+.
This tooling selection does not replace Electron's embedded Node.js, which is
controlled by the Electron dependency.

```bash
npm ci
npm audit
npm run typecheck
npm test
npm run test:browser
npm run build
npm run test:desktop
npm run build:desktop
```

Do not add a new linter, test runner, formatter, or build system for a one-off
task. Change dependencies only when the feature requires it, keep
`package-lock.json` synchronized, and verify the audit result.
Review install scripts with `npm install-scripts ls`. Keep approvals pinned to
the exact reviewed versions, omit unused packaging peers, and do not suppress
deprecation warnings with incompatible major-version overrides.
Scope security overrides to affected dependency ranges so older API consumers
remain compatible; see [Desktop packaging](desktop.md#packaging).

Electron development uses `npm run dev:desktop`. Keep preload single-file for
Chromium sandbox compatibility, expose only narrow typed IPC, and load
`game.html` directly while the browser root remains the showcase. The Phaser
browser build stays the authoritative renderer. Packaging commands and security
rules are documented in [Desktop application](desktop.md).

Steam review payloads use `npm run package:steam:ci` and
`npm run steam:prepare`. Public previews need no SDK, account or IDs. Keep
services disabled and follow the protected human gates in
[Steam preparation](steam.md). Source notices are generated before signing,
and byte-preserving staging rejects development/profile/secret content.

## Debug tools

On local hosts, turn debug mode on with the checkbox above the canvas or
Ctrl+Shift+D (Cmd+Shift+D on a Mac). In the desktop app only the shortcut works,
and the checkbox stays hidden until then. The public website has no debug mode.
`src/managers/debugTools.ts` owns this wiring; to take debug mode out of the
desktop app, drop `isDesktopApp()` from `installDebugTools`.
Shared commands live in `src/systems/debug.ts`; scene-specific adapters provide
validated callbacks.

### Jump to a later phase

Press **Random campaign** in the debug panel, or type `/jump` from any scene, to
start a random campaign partway through the story. It rolls a matching class,
level, gear, party, defeated bosses, quests, explored map, place, time and weather.

```text
/jump            any later phase (3 to 8)
/jump 5          phase 5: the fifth main-quest chapter; 8 is after the story
/jump 5 42       the same phase 5 campaign every time
```

The panel prints the phase and seed, so a campaign that shows a bug can be
replayed. A jump replaces the autosave. If that holds a real campaign it is
copied to a free manual slot first, and the jump stops when none is free.
Campaigns come from `src/systems/randomCampaign.ts`, earn no achievements for
what they start with, and are named `Test <phase>-<seed>`.

Useful command families include:

```text
/jump
/spawn
/battleview
/backdrop
/quest
/near
/cutsceneview
/companion
/class
/event
/alignment
/reputation
/achievement
/feature
/gather
/craft
/minigame
/devotion
/prestige
```

Use `?forceGroup=<templateId>` on a local game URL to force the next random
encounter to a known group, for example `?forceGroup=slimeSwarm`.

Use debug commands to create deterministic browser states, then synchronize
Playwright on debug-state transitions or stable layout IDs instead of arbitrary
sleep durations and coordinates.

## Utility scripts

Repository utilities belong in `hacks/` and must be documented in
`hacks/instructions.md`. Temporary scripts must be removed when the task is
finished. Do not add planning or summary Markdown files to the repository.

The permanent `hacks/run-browser-tests.mjs` wrapper allocates a fresh local port
for the Playwright suite.

For performance work, use `npm run benchmark:baseline` and retain the complete
receipt, not just its best run. The shared frame-workload helper measures actual
DOM writes and JS/frame samples without modifying gameplay; PR CI compares clean
base/head builds on one runner. See [Testing](testing.md#performance-baseline).
Production uses the supported modular no-physics Phaser entry and entry-aware
Rolldown chunks; keep both rendering backends and the default bundle warning.

## Documentation ownership

Update documentation in the same change when behavior, commands, architecture,
versions, controls, or persistent data change:

- public discovery and quick start: root `README.md`
- detailed topic guidance: `docs/`
- agent workflow and ownership routing: root `AGENTS.md`
- repository-wide constraints: `.github/copilot-instructions.md`
- domain implementation rules: `.github/skills/*/SKILL.md`

Do not describe issue proposals or open pull requests as shipped behavior.
Verify claims against current `main`.
