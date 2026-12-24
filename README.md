# 2D&D

[![Release](https://img.shields.io/github/v/release/synctune-gaming/2dnd)](https://github.com/synctune-gaming/2dnd/releases/latest)
[![Pull request checks](https://github.com/synctune-gaming/2dnd/actions/workflows/pr.yml/badge.svg)](https://github.com/synctune-gaming/2dnd/actions/workflows/pr.yml)
[![GitHub Pages](https://github.com/synctune-gaming/2dnd/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/synctune-gaming/2dnd/actions/workflows/deploy.yml)
[![Desktop release](https://github.com/synctune-gaming/2dnd/actions/workflows/release.yml/badge.svg)](https://github.com/synctune-gaming/2dnd/actions/workflows/release.yml)
[![CodeQL](https://github.com/synctune-gaming/2dnd/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/synctune-gaming/2dnd/actions/workflows/codeql.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)

**A single-player browser and desktop JRPG with Dragon Quest-style exploration
and D&D 5E-inspired, turn-based combat.**

Build a hero, recruit a party, cross a 90-chunk world, and complete
the seven-chapter Twelvefold Covenant campaign.

![A party facing a goblin raiding group in 2D&D](public/screenshots/showcase-battle.webp)

**[Visit the showcase](https://2dnd.synctune.it/)** |
**[Play 2D&D now](https://2dnd.synctune.it/game.html)** |
**[Download desktop builds](https://github.com/synctune-gaming/2dnd/releases/latest)**

Current release: **v2.0.0**

The browser game and Electron desktop app share the same Phaser game.
Pixel-art textures are generated at runtime, and music and sound effects use
Web Audio synthesis rather than external assets. Regions, cities, islands,
and dungeons have their own written themes, played by synthesized instruments, with night variations outdoors
and in towns, evolving arrangements, and weather- and battle-responsive layers.
Pixel-art combat impacts accompany resolved actions without delaying their
outcomes. A small portrait turn timeline, decision-only commands, fading action
feedback, collapsible portrait HP/MP cards, grounded monsters, shaded terrain,
full-size enterable buildings, furnished interiors, clerk-run shops with
carved signs in each town's own style, 24-hour inns, unmarked one-time discoveries,
town maps that pin shops, homes and temples, and a fog-aware minimap share the
[procedural graphics pipeline](docs/graphics.md). Story and boss cutscenes have distinct illustrated settings, including
changed aftermaths, live character portraits, and the epilogue. Distinct
multi-tile city landmarks appear in exploration and the world atlas.
Campaigns are stored locally; no account
is required.

## Highlights

- **Complete a full campaign:** follow the Twelvefold Covenant through 19
  mainland cities, three keystone dungeons, boss encounters, story cutscenes,
  an epilogue, and post-game continuation. Explore connected city districts,
  multi-level dungeons, fog of war, seeded traps, weather, day/night changes,
  non-combat skill checks, and World Events. Dialogue types in at a natural
  pace with speaker portraits, and an exploration party card keeps HP, MP,
  gold and the time of day in view. Each city has its own paving, roofs and
  market pavilions, windows glow at night, regions announce themselves with a
  charting percentage, and junction signposts point toward the nearest towns.
- **Visit cities with a character of their own:** canals in Serenara, gaslight in
  Fogmere, a town inside a tree's roots, a mine with its own railway, a cemetery
  run by its kindly dead, and a city under the sea. Shop at open-air stalls or
  shared trade halls, and climb buildings of several floors.
- **Fight for the cups:** Colossea's [coliseum](docs/puzzles-and-coliseum.md) runs
  nine group battles and a champion per league, then an endless Eternal Cup.
- **Get lost on purpose:** three mazes and a tower, with
  [puzzles](docs/puzzles-and-coliseum.md) guarding some of their secrets.
- **Build a hero and party:** choose from 12 classes, use 27-point buy or
  4d6-drop-lowest stats, customize hair, eyes, build, clothing and accessories,
  and collect equipment, talents,
  spells, abilities, and mounts. Qualified multiclass choices and six optional
  five-rank prestige paths share the normal level-20 cap. Recruit the Guardian,
  Scout, and Mystic, manage separate equipment and inventories, and control
  their turns manually or with ranked gambits; companions remain single-class.
- **Fight tactical battles:** face up to four enemies with initiative,
  formations, nine elements, status effects, and full-party defeat recovery.
  Match weapons and armor to physical damage types or aim at eligible monster
  parts with accuracy tradeoffs and shared HP. Pixel-art dice show the actual
  resolved rolls without revealing hidden enemy stats or delaying combat.
  Monsters stand at their real size, melee attacks close the distance, and
  hits pop with critical, weakness and resistance cues.
  Decisions are unlimited by default; optional
  [timed decisions](docs/battle-timing.md) pause for interruptions and use a
  validated Defend timeout.
- **Keep adventuring in New Game+:** preserve a completed manual snapshot and
  create a separate cycle with carried gear, companions, and character knowledge
  in a reset world. NG+-only epic ranks extend progression to level 30, and
  sailing can reveal the secret Starfall Atoll. The completed source remains
  unchanged; see the [carry/reset rules](docs/new-game-plus.md).
- **Take optional detours:** fish, mine, forage, craft recipes and equipment
  upgrades, use merchant routes, earn a boat, explore Tidehaven, and challenge
  the Deepwake Kraken. Play Crown & Bones with capped in-game stakes, try
  class-neutral archery or Harbor Regatta, expand the Codex, earn cosmetic
  titles, and replay story scenes in the Chronicle. Alignment, reputation, and
  the original fictional Unfinished Constellation add optional stories without
  requiring an affiliation to finish the campaign.

See the [gameplay guide](docs/gameplay.md) for controls and progression, or
[Tavern and festival activities](docs/minigames.md) for venues, transparent
odds, free practice, capped rewards, and reduced-motion controls.

## Play in a browser or on desktop

Use a current desktop or mobile browser with JavaScript enabled. The
[hosted game](https://2dnd.synctune.it/game.html) needs no installation,
Node.js, or account. Release CI validates Chromium; other current evergreen
browsers are expected to work but are not part of the automated browser gate.

For the standalone Electron app, choose an asset for your operating system from
the [official release](https://github.com/synctune-gaming/2dnd/releases/latest):

| Platform | Release assets |
| --- | --- |
| macOS, Apple silicon | `mac-arm64.dmg` or `mac-arm64.zip` |
| macOS, Intel | `mac-x64.dmg` or `mac-x64.zip` |
| Windows, x64 | `windows-x64-setup.exe` or `windows-x64-portable.exe` |
| Linux, x64 | `linux-x86_64.AppImage` or `linux-x64.tar.gz` |

Asset names include the `2D-and-D-<version>-` prefix. Desktop packages are
unsigned, and macOS packages are not notarized, so the operating system may
warn or block the first launch. See the [desktop guide](docs/desktop.md) for
installation, diagnostic logs, security, and packaging details.

After 1.2.0, the desktop game downloads its own patches in the background. The
title screen's **What's New** page shows the latest changes and the patch status.
See [how patches work](docs/desktop.md#patches).

### macOS installation and launch help

Download the macOS **arm64** build for Apple silicon or **x64** for Intel from
the [official GitHub Releases page](https://github.com/synctune-gaming/2dnd/releases/latest).
Open the DMG or extract the ZIP, then drag `2D-and-D.app` into `/Applications`.

If macOS blocks this unsigned app, only proceed if you **trust the download**
and have verified it came from that official release page. Open Terminal and run:

```bash
xattr -dr com.apple.quarantine "/Applications/2D-and-D.app"
```

This removes quarantine recursively from this app bundle only; it does not
verify its safety. Reopen `2D-and-D.app` from Applications afterward.
Keep Gatekeeper enabled; do not disable it globally. See the
[desktop installation guide](docs/desktop.md#install-and-open-on-macos) for details.

## Run locally

### Prerequisites

Install **Git**, **Node.js 26.12.1 with npm** ([`.nvmrc`](.nvmrc), the CI baseline),
and a current browser. No database, API keys, or application server are needed.
Desktop development additionally requires an operating system supported by Electron;
packaging is documented in the [desktop guide](docs/desktop.md#packaging).

### Install and start

```bash
git clone https://github.com/synctune-gaming/2dnd.git
cd 2dnd
npm ci
npm run dev
```

Vite prints its local URL, normally <http://localhost:3000/>. Open that address
for the showcase, then select **Play in browser**, or open
<http://localhost:3000/game.html> directly. If port 3000 is busy, use the port
Vite prints.

You should see the 2D&D title screen. Select **New Game** and follow
**Name -> Class -> Stats -> Appearance -> Adventure**. The opening scenes lead
into a five-step tutorial; **F1** reopens Tips during exploration.

To run the same game in Electron, use `npm run dev:desktop` instead.
`npm run package:desktop` creates unsigned artifacts for the current host.

### Build and preview

```bash
npm run build          # Type-check and build the web showcase and game in dist/
npm run preview        # Serve that production web build locally
```

Use the URL printed by the preview server, normally
<http://localhost:4173/>, with `game.html` for the game. Serve `dist/` over
HTTP(S); do not open the HTML files directly with `file://`.

Vite uses `/` locally and `/2dnd/` in GitHub Actions by default.
Set `VITE_BASE_PATH` when building for another hosting path. Desktop builds
always use relative paths. See [Getting started](docs/getting-started.md) for
hosting and troubleshooting.

### Development checks

```bash
npm audit              # Check the locked dependency installation
npm run typecheck      # Strict TypeScript validation
npm test               # Full Vitest suite
npm run test:browser   # Full Playwright/Chromium suite
npm run test:desktop   # Production-like Electron smoke suite
npm run build:desktop  # Type-check and build the desktop renderer and shell
npm run benchmark:baseline # Production startup, sizes and measured frame work
```

Install Chromium once before the browser or desktop suites with
`npm run test:browser:install`.

Performance receipts retain raw samples and host load; PR CI compares clean base
and head builds on one runner. Independent PR checks overlap behind one complete
gate, retaining full coverage, bounded isolated workers and five browser shards.
See [Testing](docs/testing.md).

## Controls and settings

| Keyboard | Action |
| --- | --- |
| `WASD` | Move during exploration |
| `Space` | Interact; confirm where prompted |
| `Enter` | Confirm menus where prompted |
| `Esc` | Open the menu or cancel an overlay |
| `F1` | Open Tips during exploration |

Pointer, touch, and standard gamepads are supported. The gamepad's right stick
moves a cursor for pointer-first controls, and shoulder buttons open the map,
journal and party or call the mount. Desktop builds hide mobile control
rails. Mappings are fixed rather than user-remappable; see the
[full control reference](docs/gameplay.md#core-controls).

Open **Settings** from the title screen or in-game menu for audio, text at
100%/125%/150%, high contrast, reduced motion, cutscene advance, dice display,
and prompt preferences. Dice motion can be skipped; attack criticals and
fumbles remain visible even when ordinary dice displays are Off.
Choose Story, Standard, Veteran, Legendary, or bounded Custom rules during
creation; later changes require safe exploration and explicit confirmation.
[Campaign rules](docs/difficulty.md) and [Battle Timing](docs/battle-timing.md)
are separate from accessibility settings. Feature-specific menus and shortcuts
appear as you discover their systems, rather than all being available at once.

## Saves and limitations

Each browser or desktop profile has **one autosave and three named manual
slots**, with per-slot backup recovery and validated JSON import/export.
Use **Esc > Save Game** for a manual snapshot, **Save & Return to Title** for
the autosave, and **Load / Manage Saves** on the title screen to manage or
export campaigns. Export important saves before clearing data or moving devices.

Saves stay in local storage. The hosted site, a local development server, and
the packaged desktop app (`app://2dnd`) use separate origins and do not share
saves automatically. Transfer campaigns with JSON export/import. Clearing site
data, deleting desktop user data, changing profiles, or using private browsing
can remove or hide saves. If storage is blocked, the game reports that campaigns
cannot be saved. Invalid imports cannot overwrite valid campaigns.
Audio/accessibility and inventory-view preferences are stored separately from
campaigns. There is no account system, analytics, or server-side save service.

Steam distribution is **preparation work, not a published Steam release**.
Depot-preview tools and controller/reinstall equivalents exist, but Steam SDK,
Steam achievements, Steam Cloud, and native Steam Input API integration remain
disabled. No Proton support or Deck Verified status is claimed; see
[Steam preparation](docs/steam.md) for outstanding client, hardware, and human
release gates.

## Documentation

| Guide | Contents |
| --- | --- |
| [Documentation index](docs/README.md) | Complete documentation map |
| [Getting started](docs/getting-started.md) | Installation, local hosting, saves, troubleshooting |
| [Gameplay](docs/gameplay.md) | Controls, campaign, combat, exploration, accessibility |
| [Hero progression](docs/hero-progression.md) | Multiclass prerequisites, rest choices, resource rules, lossless hero saves |
| [Prestige paths](docs/prestige.md) | Six optional traditions, qualification, complete rank tables, gear and tradeoffs |
| [New Game+](docs/new-game-plus.md) | Protected source snapshots, carry/reset policy, epic ranks, Starfall Atoll |
| [Puzzles and coliseum](docs/puzzles-and-coliseum.md) | Puzzle places and rules, cups, prizes, endless league |
| [Architecture](docs/architecture.md) | Scene flow, domain ownership, input, transitions, procedural assets |
| [Development](docs/development.md) | Conventions, feature placement, debug tools, dependencies |
| [Testing](docs/testing.md) | Vitest, Playwright, layout/accessibility checks, CI gates |
| [Save system](docs/save-system.md) | Schema v29, slots, migration, recovery, persistence rules |
| [Difficulty and Custom rules](docs/difficulty.md) | Profiles, bounds, economy, recovery, eligibility, extension APIs |
| [Physical combat](docs/physical-combat.md) | Weapon types, monster sizes, aimed parts, local defenses and discovery |
| [Fictional devotion](docs/devotion.md) | Original pantheon, temples, rites, independent scores, optional stories |
| [Desktop application](docs/desktop.md) | macOS installation, Electron security, storage, development, packaging |
| [Steam preparation](docs/steam.md) | Depot previews, controller equivalent, disabled services, store/human release gates |
| [Release](docs/release.md) | GitHub Pages and release checklist |
| [Companions and gambits](docs/companions.md) | Party state, recruitment, AI, combat integration |
| [Inventory presentation](docs/inventory.md) | Ownership-safe sorting, filtering, controls, transfers |
| [Tavern and festival activities](docs/minigames.md) | Dice, archery, regatta, personal boards, local economy |
| [Dice presentation](docs/dice-presentation.md) | Exact resolved dice, discovery policy, controls, runtime logs |
| [Procedural audio](docs/audio.md) | Location-aware music, synthesized sound, preferences, cleanup |

## Contributing

Bug reports, documentation fixes, and feature proposals are welcome.
Read [AGENTS.md](AGENTS.md), the
[development guide](docs/development.md), and the
[testing guide](docs/testing.md) before changing the game. Open an
[issue](https://github.com/synctune-gaming/2dnd/issues) for bugs or proposals and
submit changes through a pull request. Maintainers should follow the
[release guide](docs/release.md) before publishing Pages or desktop builds.

## License

2D&D is licensed under the
[GNU Affero General Public License v3.0 only](LICENSE) (`AGPL-3.0-only`).
