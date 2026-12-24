---
name: testing
description: Test 2D&D logic and browser/Electron flows with Vitest and Playwright
license: MIT
---

# Testing Guide for 2D&D

See [`AGENTS.md`](../../../AGENTS.md) and
[`docs/testing.md`](../../../docs/testing.md) for the release gate, CI ownership,
and browser-test setup.

Write comprehensive game-mechanics tests with Vitest. Use the committed
Playwright suite only for high-value Phaser browser flows that cannot be proven
through pure logic tests.

`appearance.test.ts` covers each visible cosmetic axis, distinct hair silhouettes,
texture identities and schema-v28/v27 round trips. `uiTheme.test.ts` verifies
local typography, contrast, original icons and shared raster geometry.
`visual-overhaul.spec.ts` exercises all appearance categories at every text scale
on desktop/mobile, real facade entry/exit, closed residences and spatial menus.
Keep the 512-primitive Cutscene plan budget and one-buffer/depth invariants.

`battleTurnOrder.test.ts`, `worldCityArt.test.ts` and
`cutscenePortraits.test.ts` cover read-only scheduling, all eight actors,
unique/fog-redacted city geometry and canonical live portrait binding without
RNG or authority mutation. `visual-followup.spec.ts` exercises a real killing
attack, portrait recovery/replay at every text scale, boss/Ending dialogue and
actual walking/atlas landmarks. Preserve full names/letters and exact hero/NPC
palettes; do not substitute instant victory for the kill under test.

Opening/recruitment dialogue and compact Kraken captures retain platform-specific Linux
references from actual CI images, with unchanged 3%/8% tolerances. Soft snapshot
assertions retain every independent reference while still failing on a mismatch.
Battle goldens wait for `playerTurn` and the current hero initiative entry;
scene creation alone can capture disabled commands before initiative dispatch.
Action journeys wait for `data-battle-commands-enabled="true"` and use stable
`battle-action-*` layout IDs, not the former right-side coordinates. A mechanical
`playerTurn` can coexist with outgoing presentation and is not an input-ready gate.
The folio stays visible but disabled while choosing an enemy; cancellation must
restore command input without spending an action. City service coverage checks
all banners against actual minimap bounds, both HUD corners, Night closure,
retained inn clerks after paid rest, and ordinary unmarked but usable loot.

`pointerRelease.test.ts` protects matching press/release ownership, independent
pointers, disabled controls, blur/visibility cancellation and stale-callback
cleanup. `menu-pointer-lifecycle.spec.ts` exercises Negotiate at every text scale,
sale/details, activity records and difficulty with mouse/touch. Keep interior
clicks inert, reject releases that started on another control, retain fresh
outside dismissal, and prove blur does not consume a held negotiation attempt.
Battle-owned display markers clear on shutdown; assert the new encounter is
accepting decisions before checking a restored display preference. Standard
spell/ability pagers retain `battle-<kind>-next/previous` IDs and reopen on the
canonical first page; paging/reflow within an open menu preserves its selection.
Arm a live dice DOM capture with an awaited handle before dispatching its input;
starting an unawaited evaluation promise does not confirm observer installation.
Reseed a second fixture only from a fresh title document, not a live exploration
scene whose outgoing autosave can overwrite that fixture during reload.

Battle grounding tests cover every family/boss and all pose frames. Use
`data-battle-grounding` to sample actual visible foot/shadow contact during real
actions, not just sprite centers. Grounded actors never hover, lift or tilt;
keep front/back contact points inside the backdrop ground plane.

Battle HUD tests assert six distinct action silhouettes, graphical/native
portrait HP/MP updates, small timeline icons, full/compact persistence, all text
scales, decision-only commands, pointer-release previews and knowledge privacy.
Unknown enemy HP must be
absent from both graphics and accessible meters; known bars use live max HP,
including campaign scaling, and exist only for a hovered/focused valid target.
History stays available after the brief notice fades and pauses a timed budget.
Do not rely on an enemy attack happening to hit:
use canonical deterministic status damage for resource-update fixtures.

Run tooling with the Node.js version in `.nvmrc`, shared by local development and
every Node-based CI job. Electron's embedded Node.js follows Electron instead.

Local validation is headless only; never launch visible native windows or
control the developer's desktop. Native gates run on isolated CI/virtual
displays, not the user's host.
Native test launches select D3D11 WARP on Windows and SwiftShader on Linux/Xvfb.
Keep real WebGL, renderer-error checks and sandbox/security enabled; these
test-only backends avoid virtual-GPU shader failures and change no production
launch policy or physical-hardware claims.

Use `playwright.desktop.config.ts` for the production-like Electron flow. It
must verify the `app://2dnd` origin, sandboxed preload API, fullscreen control,
current-schema autosave/manual-slot creation/relaunch/continue, Save & Return to Title, title-screen
quit, bounded lifecycle logs, and renderer error cleanliness.
`electron-tests/saveParity.spec.ts` additionally downloads a real browser slot
export and imports it through the native renderer's file picker. Assert the same
normalized campaign/metadata while browser and desktop preferences stay isolated.
Use production keyboard controls in Electron. Read-only layout audits are
available on loopback and `app://2dnd`; they never enable desktop cheats.
Native controls tests must require absent mobile rails even with saved Touch On,
type physical WASD in focused fields without gameplay actions, then prove all
four movement keys work after closing. Native activity touch tests use real
canvas venue/action/meter/sailing targets, not a test-only or invisible pad.

`electron-tests/deck.spec.ts` adds a 1280x800 standard-gamepad equivalent with
name/rename/search text entry, normal exploration/Battle, save/reload/recovery,
cursor fullscreen, reconnect/focus/resize, accessibility and controller-only
exit. It records actual atomic slot-write timing, frame/JS/native-memory data
and bounded cleanup samples. Physical Deck, Steam client/Input/overlay,
suspend/dock, long-session endurance and partner/signing approval are not
claimed. `ELECTRON_TEST_EXECUTABLE` selects an explicit packaged test binary.

Steam contract/CLI tests use mock IDs and synthetic architecture/ASAR fixtures;
actual depot payload inspection belongs to the native packaging matrix.
Keep Electron's Windows shader/error-reporting DLLs covered without allowing
unknown DLLs or copies outside the runtime root.
Keep preview generation separate from protected upload and public release.
Clean reviewed-source fixtures use an isolated Git repository and run the
complete prepare/archive/verify/private-render/mock-upload chain. Require
current versions/notices, source archive commit/hash receipts and rejection of
mutated private files/VDFs or stale workflow commits before SDK invocation.
Actual mixed-OS archive verification must preserve LF legal/source text and
Windows native read/write flags while retaining full POSIX execute-bit checks
and exact hashes; same-host synthetic archives cannot prove that portability.
Generate native icons in an owned temporary test directory. Their compressed
PNG/ICO/ICNS products are ignored and produced at packaging time, not committed
inputs whose bytes must match another Node/zlib toolchain.
`electron-tests/installLifecycle.spec.ts` runs only with the actual packaged
depot: copied same-version install directories, unchanged isolated profile,
offline renderer relaunch, exact independent slot/preferences bytes, staging
recovery and controller title exit. It never proves Steam-client install,
cross-version upgrade/rollback or physical Deck readiness.
Apply native outages through `setDesktopOffline()` on the actual game window's
Electron session before reload and play. The native session owns persistent
network emulation; `navigator.onLine` is heuristic diagnostic data, never the
offline oracle or a property to mock.

## Testing Philosophy

NG+ coverage owns the complete carry/reset matrix, exact source sidecars,
snapshot-first selection, stale/occupied/quota/retry cases, activity retirement,
legacy/corrupt cycle metadata, all 21-30 thresholds and six prestige/multiclass
compositions. Browser/compiled Electron journeys must use actual NPC dialogue,
all three keystone battles and final Elowen interaction, not final-stage setters
or instant victory. Disclose checkpoint travel acceleration, preserve source
bytes and validate supported controls/text scales. See `docs/new-game-plus.md`.

Difficulty coverage must retain the pre-change Standard golden matrix, validate
every bounded Custom field, prove neutral/future-scale odd-value rounding with
social adjustments/minimums, and exercise campaign, bosses, groups, companions,
gambits, sea/hazards, economy, recovery, save repair, and challenge continuity
per profile. Never regenerate the baseline or weaken a strict crafting-margin
assertion to accommodate altered mechanics. Keep all preferences independent.
Exercise mid-run confirmation/cancel, unsafe phases and every pending domain,
no-op application, one saved cause, storage failure rollback, manual-source
immutability, Custom/preset round trips, and bounded-history continuity.

### What TO Test
✅ Deterministic bounded raster art, all creature families/poses, stable body
anchors, room footprints/doors, fixed reward rollback and repeat/reload
protection, canonical study recovery, shop identity continuity, fog-redacted
minimaps and exact dice concealment until settling. Real screenshots, all text
scales, actual room input and mask-free trading belong in Playwright.
✅ Dice probability distributions
✅ Combat calculation accuracy  
✅ Group initiative, formation, targeting, synergies, rewards, and encounter budgets
✅ Player stat progression
✅ XP and leveling formulas
✅ Quest objective counters, prerequisites, rewards, gates, danger rules, and
save normalization
✅ Companion definitions, party progression, transfers, KO/reward rules, and
ranked gambit selection/normalization
✅ Data integrity (monsters, spells, items)
✅ Monster family references, membership, variant differentiation, palette
uniqueness, encounter weights, Codex family completion, and texture-key coverage
✅ Codex knowledge IDs, canonical references, every unlock signal, idempotency,
normalization/migration, search/sort/group behavior, and future-hook isolation
✅ Game logic functions
✅ Full world/city/dungeon music coverage, distinct deterministic motifs,
day/night shifts, unchanged RNG and deduplicated track selection
✅ Seeded layouts and persistent state machines
✅ Complete city/district reveal with isolated legacy fog keys, canonical
city/story NPC palettes, tangible venue interactions, and fully mocked release
patch/reference updates, unsigned commits, draft version pull request, tagging only merged main,
current-version retries, tag ownership, exact workflow selection, failure rollback
and uncertain-status preservation without real release/tag/network writes
✅ Non-combat skill-check math, outcomes, and save normalization
✅ Scene-transition event ordering, duplicate guards, and watchdog recovery with
mocked camera/time adapters
✅ Cutscene data integrity, trigger priority, queue recovery, replay immutability,
shared preference normalization/migration, and director cleanup
✅ Runtime hero descriptor normalization, collision-free visual keys, every
cutscene hero-role cue, equipment layer ordering/fallbacks, texture leases, and
current-player rendering across opening, recovery, Chronicle, bosses, and ending
✅ Tutorial content integrity, semantic control references, completion
normalization, progression-aware tip unlocks, and save migration
✅ Feature registry integrity, authoritative reconciliation, irreversible
visibility, dynamic menu/tab filtering, focus clamping, shortcut/touch gating,
debug exclusion, category-specific discovery, and schema-v17 migration
✅ Save-slot migration, staging/backup atomicity, corruption isolation, metadata,
independent overwrite/rename/copy/delete, deterministic import/export, and
keyboard/touch/gamepad management
✅ Timed decision boundaries, overlapping pause/resume reasons, once-only/stale
timeouts, hero/manual/gambit economy, fixed validated Defend, schema-v25
configuration repair, and checkpoint/pending-encounter reload without replay
✅ Unusable hero-core rejection before import writes, serialized hero-item
compatibility, actor equipment repair, exact byte isolation, and denied storage getters
✅ Defeat penalty receipts, once-only Battle resolution, recovered save
round-trips, result-scene continuation, and random/boss parity
✅ Animation state selection, reduced-motion timing, stable actor/target mapping,
once-only completion and cleanup, and family-frame fallback resolution
✅ Semantic mappings, context priority, analog dead zones, repeats, source
switching, duplicate suppression, disconnect/blur cleanup, and control
preference migration
✅ Measured stacks/grids, safe-area clamping, long-string wrapping,
pagination/visible ranges, filtered focus restoration, scaled bounds,
hit-area alignment, and debug/test overlap detection
✅ Alignment boundaries, reputation tiers, clamping, stable-source
idempotency, quest/dialogue/event/trap/combat hooks, shop composition, Codex
milestones, schema-v12 migration, bounded history, and debug commands
✅ Original fictional devotion references, independent authority, optional
qualification, source/debug idempotency, affiliation and temple transactions,
normal status expiration and pre-Battle/post-result reload, schema-v21
migration/corruption, and native accessible profile/temple controls
✅ Achievement definition integrity, deterministic progress, hidden entries,
idempotent battle/event/social hooks, reconciliation, schema-v13 migration,
one-hit/no-defeat rules, cosmetic titles, debug exclusion, notices, and
authority isolation
✅ Gathering terrain safety, seeded tables, all three state machines,
reduced-motion equivalence, cooldowns, environmental weights, economy, guarded
Battle handoffs, recipe-input isolation, schema-v14 migration, and pending reload
✅ Crafting recipe integrity, alternative material matching, protected/equipped
items, atomic batches, repeated-input suppression, equipment-link upgrades,
ownership, discovery, acquisition tables, anti-arbitrage, achievements, debug
exclusion, authority isolation, schema-v15 migration, and corruption repair
✅ Nautical continent/zone/port/island integrity, pre-boat merchant routes,
boat acquisition/upgrades, embark/disembark safety, sea fog, capped encounters,
weather hazards, Kraken hooks, sea gathering/crafting economy, schema-v16
migration/corruption recovery, debug commands, and browser reload while sailing
✅ All three original tavern/festival activities, all 36 ordered dice outcomes
and exact optimal stopping (including doubles/floors/banking), neutral archery,
reachable regatta courses, canonical weather/boat wear, capped atomic payments,
finite claims, delayed input, rollback, abandonment, debug isolation, schema-v22
recovery, measured layout, and actual multi-input browser/Electron flows

### What NOT to Test  
❌ Phaser rendering/graphics
❌ Scene transitions
❌ User input handling
❌ Visual appearance
❌ Animation timing

These exclusions apply to Vitest. The focused `e2e/` suite owns the real-browser
campaign golden path and scene/input integration.

Animation browser coverage should assert debug-state evidence from real action
menus and combat turns for hero, companion, monster, and boss presentation;
spell/ability particles; world/follower/mount gait; boss cutscenes; fainting;
reduced-motion immediate states; and page/console cleanliness.

Battle backdrop browser coverage uses deterministic `/battleview` and
`/backdrop` controls, programmatic depth/bounds/cleanup assertions, and focused
canvas screenshots for group, boss, Kraken, mobile, weather, and high-contrast
combinations. Keep the full biome/time/weather matrix assertion-driven rather
than committing hundreds of redundant images.

Accessibility browser coverage should change settings from both title and
in-game surfaces, assert immediate canvas state, exercise core overlays at every
supported text scale, verify reload persistence, and prove `2dnd_save` is
unchanged by preference updates.

Semantic-controls browser coverage uses mobile/touch emulation and deterministic
standard-gamepad stubs. It covers onboarding and mobile text entry, movement,
overlays, prompt/source switching, Battle action/target confirmation, defeat
recovery, gamepad cursor visibility, portrait/landscape layout, and page/console
cleanliness.

Codex browser coverage follows real exploration, quest, cutscene, item, NPC, and
readable paths; verifies non-blocking feedback, reload persistence, schema-v9
migration, keyboard/touch/gamepad search and filters, 150% text, reduced motion,
and page/console cleanliness.

## Test File Organization

`armorCombat.test.ts` and `armorSave.test.ts` cover every canonical armor/type
pair, live hero/companion armor, basic and explicit physical ability sources,
magic/heal bypass, exact critical/status/HP/RNG/redaction, old canonical copies,
same-ID custom ownership and rejected-import isolation.

`physicalCombat.test.ts` and `physicalCombatSave.test.ts` own physical affinity
precedence, explicit size/anatomy, aimed accuracy/effects, selected naturals,
off-hand/ability typing, shared HP, duplicate/stale target isolation, exact RNG/
receipts, scoped observations and schema-v21/custom-item compatibility.
`e2e/physical-combat.spec.ts` owns optional aim, unchanged whole-target Confirm,
cancel/reload, boss parts, manual companions, input parity and clean
100%/125%/150% measured layouts.

`tests/prestige*.test.ts` covers all six profiles/ranks, grouped/class/stat/world
boundaries, live/stale/detached owner contexts, frozen rest credits, scoped and
legacy/deferred grants, action/equipment validation, natural/debug exclusion,
equal-total opportunity costs and schema-v19 migration/schema-v20 corruption.
`e2e/prestige.spec.ts` and the focused Electron prestige flow own real preview,
rejection, entry, battle, input/layout, import/reload and campaign behavior.

```
tests/
├── dice.test.ts      # Dice rolling utilities
├── combat.test.ts    # Combat mechanics
├── groupCombat.test.ts # Multi-monster combat rules
├── battleActions.test.ts # Pure gambit planning and validation
├── monsterGroups.test.ts # Group templates and generation
├── monsterFamilies.test.ts # Families, variants, Codex derivation, texture keys
├── codexKnowledge.test.ts # World knowledge data, triggers, queries, and hooks
├── partyCombat.test.ts # Stable actor IDs, ally scopes, AI, and result hooks
├── party.test.ts     # Recruitment, progression, transfers, rests, KO/rewards
├── companions.test.ts # Immutable companion definitions and loadouts
├── gambits.test.ts   # Ranked conditions/actions/targets and normalization
├── followers.test.ts # Pure non-blocking follower trail updates
├── player.test.ts    # Player systems
├── traps.test.ts     # Dungeon trap placement, checks, and effects
├── quests.test.ts    # Quest progression and integrity
├── skillChecks.test.ts # Exploration/dialogue checks
├── reputation.test.ts # Alignment, reputation, integrations, and migration policy
├── achievements.test.ts # Definitions, progress, hooks, titles, and migration policy
├── cutscenes.test.ts # Cutscene data, triggers, queue, and director lifecycle
├── accessibility.test.ts # Shared preference normalization, migration, and persistence
├── input.test.ts # Semantic mappings, contexts, repeats, cleanup, and suppression
├── tutorial.test.ts # Tutorial content, completion, and unlocked Tips
├── featureDiscovery.test.ts # Registry, reconciliation, filtering, debug, migration
├── gathering.test.ts # Gathering data, state machines, rewards, and save rules
├── crafting.test.ts # Recipes, transactions, discovery, economy, and save rules
├── cutsceneSceneTransition.test.ts # Generic Cutscene scene contracts
├── defeatSceneTransition.test.ts # Defeat result continuation contract
├── save.test.ts      # Persistence and migration
└── data.test.ts      # Data validation
```

Quest tests must cover duplicate matching monsters in one group victory,
durable boss reconciliation, optional-objective reward cutoffs, hard-gate
softlock safety, reward idempotency, and flat schema-v4 to nested schema-v5
migration. Map main-quest NPC objectives to live city IDs and require exact
coverage of all 12 cities with stable stage/objective identities.

Tutorial tests must keep Phaser out of pure logic. Assert stable unique IDs,
valid semantic control references, idempotent completion, safe malformed-state
normalization, and exact progression-aware tip unlock sets. The committed
Playwright flow owns automatic presentation, pointer navigation, persisted
completion, `F1`, and Esc-menu access.

## Skill Check Testing

- Pass explicit natural d20 values to `resolveSkillCheck()`; do not depend on
  randomness.
- Verify total-vs-DC behavior, including that natural 1/20 are not automatic.
- Test shop discounts for both successful and failed saved choices.
- Validate NPC identities and chest metadata against live city/map data.
- Test terrain event selection with explicit random values.
- Cover reward bounds, nonlethal damage, save round trips, missing fields, and
  malformed record repair.

## Cutscene Testing

- Validate every stable ID, trigger reference, boss mapping, and completion
  metadata without rendering Phaser.
- Compare immutable before/after snapshots and assert exact simultaneous-trigger
  priority.
- Test that queueing precedes presentation, completion/skip moves pending to
  seen, reload resumes pending, and replay leaves both collections unchanged.
- Cover malformed pending IDs, already-seen pending entries, and completed
  legacy epilogue recovery.
- Keep generic `CutsceneScene` transition payload tests separate from the
  Playwright visual/input flow.

## Companion Testing

- Use deterministic companion creation at explicit hero levels; verify
  independent inventory objects and level-tier loadouts.
- Test quest completion replay, reload, debug completion, and repeated replay
  against the same unique recruited-ID guard.
- Parameterize those paths across Guardian, Scout, and Mystic; one companion
  path is not representative coverage.
- Construct `BattleActionSource`/`PartyCombatant` adapters and verify HP/MP
  writes reach the underlying companion state.
- Test gambits as pure rank/condition/target selection. Invalid rules must not
  mutate action economy, MP, inventory, or effects.
- Cover living-vs-KO XP distribution, level-1 XP floor, party wipe recovery,
  exact defeat receipts, and party-wide inn rest.
- Keep a focused Battle transition regression that asserts fade-complete
  ordering, one-shot scene start, transient cleanup, the full Overworld payload,
  and once-only DefeatScene routing for random and boss encounters without
  rendering Phaser UI.
- Keep Phaser visuals in headless Chromium flows; pure trail positioning and UI
  mutation helpers belong in Vitest.

## Inventory Testing

- Test type/value/rarity/recent/name selectors without mutating canonical order
  or equipment links.
- Cover equipment, consumable, quest, and future crafting filters plus search.
- Normalize and persist `2dnd_inventory_prefs` separately from `2dnd_save`.
- Assert equipped, key-item, mount, and duplicate-item transfer restrictions.
- Use focused Playwright coverage for large-bag keyboard/pointer paging,
  selection stability, search, and menu access.

## Dice Testing Patterns

`dicePresentation.test.ts`, `diceManager.test.ts`, `effectRollReceipts.test.ts`, `rollReceipts.test.ts`,
and `diceRenderer.test.ts`
cover exact natural/component receipts, hidden-stat redaction, selected
advantage/disadvantage dice, critical/fumble/auto-hit, unchanged RNG/resources,
native control propagation, scene-local evidence, expiry/reset, stale-callback
rejection and cancellation. Preference v3/v4
migration/corruption belongs in `accessibility.test.ts`. Real battle,
damage/healing pools and HP caps, shared area rolls,
event/trap/gathering/flee, skip, reload, and transition controls belong in
`e2e/dice-presentation.spec.ts`; do not replace them with synthetic result hooks.
Assert numbered faces within the canvas without an external dock, unchanged
canvas geometry, three-second non-battle expiry and immediate battle-exit log/
view cleanup. Roll details belong to the existing Battle log, never a separate
visible result strip or cross-scene history. Assert pixel numerals match the
resolved faces. Assert exact RNG sequence/next roll, source-owned resources, status/element
ordering, integer faces/counts, finite fractional legacy arithmetic and distinct
resolved/applied amounts. Filter enemy arithmetic before notices/history.
`inputRuntime.test.ts` covers poststep touch pulses, successive once-only
press/keyup, held-owner survival and blur/visibility/disconnect/context/scene/
destroy cleanup without a later frame. Fishing checks the real persisted
waitTicks/bite/tension sequence; do not substitute debug resolution or retries.
`diceMotion.test.ts` owns viewport/count/trajectory/rest and no-RNG checks.
Real motion coverage samples successive transforms and exact faces, verifies
pointer transparency/cleanup and writes measured JSON to test.info().outputPath
before attaching its path. Preserve failed evidence before any recheck; don't
claim inline/lost attachments or passed thresholds are numeric FPS samples.
Optional motion-only video uses `DICE_CAPTURE_MOTION=1`; default CI video stays
off and viewport screenshots must not resize away the animation.

### Statistical Distribution Testing
```typescript
import { describe, it, expect } from "vitest";
import { rollD20, rollDice, abilityModifier } from "../src/systems/dice";

describe("rollD20 distribution", () => {
  it("returns values between 1 and 20", () => {
    const rolls = Array.from({ length: 200 }, () => rollD20());
    
    expect(Math.min(...rolls)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...rolls)).toBeLessThanOrEqual(20);
  });

  it("produces roughly uniform distribution", () => {
    const rolls = Array.from({ length: 10000 }, () => rollD20());
    const counts = rolls.reduce((acc, roll) => {
      acc[roll] = (acc[roll] || 0) + 1;
      return acc;
    }, {} as Record<number, number>);

    // Each face should appear ~500 times (10000/20)
    // Allow 20% variance (400-600)
    Object.values(counts).forEach(count => {
      expect(count).toBeGreaterThan(400);
      expect(count).toBeLessThan(600);
    });
  });
});
```

### Modifier Calculation Testing
```typescript
describe("abilityModifier", () => {
  it("calculates correct modifiers for standard scores", () => {
    expect(abilityModifier(8)).toBe(-1);
    expect(abilityModifier(10)).toBe(0);
    expect(abilityModifier(11)).toBe(0);
    expect(abilityModifier(12)).toBe(1);
    expect(abilityModifier(16)).toBe(3);
    expect(abilityModifier(20)).toBe(5);
  });

  it("handles edge cases", () => {
    expect(abilityModifier(1)).toBe(-5);
    expect(abilityModifier(3)).toBe(-4);
    expect(abilityModifier(30)).toBe(10);
  });
});
```

## Combat Testing Patterns

### Attack Roll Validation
```typescript
import { calculateAttackRoll, resolveAttack } from "../src/systems/combat";

describe("attack mechanics", () => {
  it("hits when roll meets or exceeds AC", () => {
    const attacker = createTestPlayer({ strength: 16 });  // +3 mod
    const target = createTestMonster({ ac: 13 });
    
    // Mock d20 roll of 10
    const mockRoll = 10;
    const attackBonus = abilityModifier(attacker.stats.strength);
    const total = mockRoll + attackBonus;  // 13
    
    expect(total).toBeGreaterThanOrEqual(target.ac);
  });

  it("applies critical hit on natural 20", () => {
    const attacker = createTestPlayer();
    const target = createTestMonster({ hp: 50 });
    
    const normalDamage = resolveDamage(attacker, false);
    const criticalDamage = resolveDamage(attacker, true);
    
    // Critical should deal more damage
    expect(criticalDamage).toBeGreaterThan(normalDamage);
  });
});
```

### Damage Calculation Testing
```typescript
describe("damage calculation", () => {
  it("adds ability modifier to weapon damage", () => {
    const attacker = createTestPlayer({ 
      strength: 18,  // +4 modifier
      equipment: { weapon: { damage: "1d8" } }
    });
    
    // Test multiple rolls
    const damages = Array.from({ length: 100 }, () => 
      calculateDamage(attacker)
    );
    
    // Minimum: 1 (min roll) + 4 (modifier) = 5
    // Maximum: 8 (max roll) + 4 (modifier) = 12
    expect(Math.min(...damages)).toBe(5);
    expect(Math.max(...damages)).toBe(12);
  });
});
```

## Player System Testing

### Leveling Logic

The current hero engine is `classProgression.ts`. Cover all 144 base entry
combinations, every prerequisite boundary and per-class grant level, exact
historical single-class growth, total-level ASIs/proficiency, overlapping
features, immutable prepared resources, rest-credit recovery, stale/repeated
input, and concrete battle execution. `classProgressionState.test.ts` covers
all twelve legacy classes at levels 1-20, corrupt ownership/knowledge/resources,
deferred old unlocks, equipped duplicates, KO credit clearing and reload.
`heroItemState.test.ts` and persistence regressions preserve the original
53-item custom hero fixture, serialized metadata/order, exact duplicate
equipment links and valid legacy orphan gear. Do not replace those IDs with
canonical definitions to hide data loss. Browser fixtures need a varying seeded
RNG so Phaser Text UUID textures remain unique; assert true frozen receipts.
`e2e/multiclass.spec.ts` owns natural rest choices, previews, martial/caster/
hybrid flows, interrupted queues, ASIs, mobile/gamepad, clean measured layout
and the production campaign turn-in.

```typescript
import { awardXP, createPlayer, processPendingLevelUps, xpForLevel } from "../src/systems/player";
import { commitHeroLevelUp, prepareHeroLevelUp, previewHeroLevelUp } from "../src/systems/classProgression";

describe("player leveling", () => {
  it("queues XP levels until rest and preserves cumulative XP", () => {
    const player = createTestPlayer();
    awardXP(player, xpForLevel(2));
    expect(player.level).toBe(1);
    expect(player.pendingLevelUps).toBe(1);
    processPendingLevelUps(player);
    expect(player.level).toBe(2);
    expect(player.xp).toBe(xpForLevel(2));
  });

  it("previews a frozen qualified class and commits exactly once", () => {
    const player = createPlayer("Fixture", {
      strength: 15, dexterity: 8, constitution: 13,
      intelligence: 15, wisdom: 10, charisma: 10,
    }, "knight");
    awardXP(player, xpForLevel(2));
    prepareHeroLevelUp(player, () => 0.5);
    const preview = previewHeroLevelUp(player, "wizard");
    expect(preview.ok).toBe(true);
    const selection = { trackId: "wizard", expectedTotalLevel: 1 };
    expect(commitHeroLevelUp(player, selection).ok).toBe(true);
    expect(player.classProgression.classLevels).toEqual({ knight: 1, wizard: 1 });
    expect(player.knownSpells).toContain("fireBolt");
    expect(player.knownSpells).not.toContain("fireball");
    expect(commitHeroLevelUp(player, selection).ok).toBe(false);
  });
});
```

### Inventory Management
```typescript
describe("player inventory", () => {
  it("equips weapon and updates attack damage", () => {
    const player = createTestPlayer();
    const sword = { id: "longsword", damage: "1d8", bonus: 1 };
    
    equipWeapon(player, sword);
    
    expect(player.equipment.weapon).toBe(sword);
    expect(player.attackDamage).toContain("1d8");
  });

  it("prevents purchasing when insufficient gold", () => {
    const player = createTestPlayer({ gold: 10 });
    const expensiveItem = { id: "plate", price: 1500 };
    
    const result = purchaseItem(player, expensiveItem);
    
    expect(result).toBe(false);
    expect(player.gold).toBe(10);  // Unchanged
  });
});
```

## Data Integrity Testing

### Monster Data Validation
```typescript
import { MONSTERS, ENCOUNTER_TABLES } from "../src/data/monsters";

describe("monster data integrity", () => {
  it("all monsters have required fields", () => {
    Object.values(MONSTERS).forEach(monster => {
      expect(monster.id).toBeDefined();
      expect(monster.name).toBeDefined();
      expect(monster.level).toBeGreaterThan(0);
      expect(monster.hp).toBeGreaterThan(0);
      expect(monster.ac).toBeGreaterThan(0);
      expect(monster.xp).toBeGreaterThan(0);
    });
  });

  it("all encounter tables reference valid monsters", () => {
    Object.values(ENCOUNTER_TABLES).forEach(table => {
      table.forEach(entry => {
        expect(MONSTERS[entry.monster]).toBeDefined();
      });
    });
  });

  it("monster IDs use camelCase", () => {
    Object.keys(MONSTERS).forEach(id => {
      expect(id).toMatch(/^[a-z][a-zA-Z0-9]*$/);
      expect(id).not.toContain("-");
      expect(id).not.toContain("_");
    });
  });
});
```

### Spell Data Validation
```typescript
import { SPELLS } from "../src/data/spells";

describe("spell data integrity", () => {
  it("healing spells have healing field", () => {
    Object.values(SPELLS).forEach(spell => {
      if (spell.damage) {
        expect(spell.healing).toBeUndefined();
      }
      if (spell.healing) {
        expect(spell.damage).toBeUndefined();
      }
    });
  });

  it("all spells have valid MP costs", () => {
    Object.values(SPELLS).forEach(spell => {
      expect(spell.mpCost).toBeGreaterThan(0);
      expect(spell.mpCost).toBeLessThan(50);
    });
  });

  it("spell unlock levels are reasonable", () => {
    Object.values(SPELLS).forEach(spell => {
      expect(spell.levelRequired).toBeGreaterThanOrEqual(1);
      expect(spell.levelRequired).toBeLessThanOrEqual(20);
    });
  });
});
```

## Test Utilities

### Helper Functions
```typescript
import { createPlayer, type PlayerState, type PlayerStats } from "../src/systems/player";
import { createHeroClassProgression } from "../src/systems/classProgression";
import { getPlayerClass } from "../src/systems/classes";

const defaultStats: PlayerStats = {
  strength: 10, dexterity: 10, constitution: 10,
  intelligence: 10, wisdom: 10, charisma: 10,
};

function createTestPlayer(overrides?: Partial<PlayerState>): PlayerState {
  const player = createPlayer("Test", {
    strength: 10, dexterity: 8, constitution: 12,
    intelligence: 8, wisdom: 8, charisma: 8,
  }, overrides?.appearanceId);
  // Pin stats for deterministic tests
  player.stats = {
    strength: 12, dexterity: 10, constitution: 14,
    intelligence: 10, wisdom: 10, charisma: 8,
  };
  player.maxHp = 30; player.hp = 30;
  player.maxMp = 10; player.mp = 10;
  if (overrides) Object.assign(player, overrides);
  if (!overrides?.classProgression) {
    player.classProgression = createHeroClassProgression(
      getPlayerClass(player.appearanceId).id, player.level,
    );
  }
  return player;
}
```

### Point Buy Tests
```typescript
import { calculatePointsSpent, isValidPointBuy, POINT_BUY_TOTAL } from "../src/systems/player";

// Standard array costs exactly 27
expect(calculatePointsSpent({ strength: 15, dexterity: 14, constitution: 13, intelligence: 12, wisdom: 10, charisma: 8 })).toBe(27);

// All 8s costs 0
expect(calculatePointsSpent({ strength: 8, dexterity: 8, constitution: 8, intelligence: 8, wisdom: 8, charisma: 8 })).toBe(0);

// Validates correctly
expect(isValidPointBuy({ strength: 15, dexterity: 14, constitution: 13, intelligence: 12, wisdom: 10, charisma: 8 })).toBe(true);
expect(isValidPointBuy({ strength: 16, dexterity: 8, constitution: 8, intelligence: 8, wisdom: 8, charisma: 8 })).toBe(false); // >15
```

export function createTestMonster(overrides?: Partial<MonsterInstance>): MonsterInstance {
  return {
    id: "testMonster",
    name: "Test Monster",
    level: 1,
    hp: 10,
    maxHp: 10,
    ac: 10,
    attack: 2,
    damage: "1d6",
    xp: 50,
    gold: 10,
    ...overrides,
  };
}
```

## Running Tests

Vitest uses isolated threads capped at four/available CPUs and a content-aware
filesystem transform cache. Keep mocks/globals isolated. Browser tests use one
local worker and five single-worker PR shards with full aggregate gating.
PR verification, browser shards and paired measurements run independently;
the aggregate `build` check still rejects any required failure or skip.
Use the wrapper's `--balanced-shard=N/5` in CI; native contiguous shards can
concentrate every long campaign case in one job. Preserve exact discovered and
native-selected case parity, full plan/results artifacts and slow-test reporting.
The five adjacent campaign journeys each run on a different shard.
Tagged release and main-only Steam gates use the same five balanced shards
after preliminary verification. Native packaging depends on every shard;
failures/cancellations never authorize publication or protected upload.
Shared input helpers await actual scene gates and complete pressed/released
frames, not unconditional settling sleeps or network idle. Preserve waits that
exercise real timing.

Performance receipts retain raw samples, deviations, host load, source/harness
commits and read-only 120-frame work counts. PR comparisons use identical
base/head/head/base measurement on one runner; retain every run, including slower
ones. Never hide slow-test/bundle warnings or impose noisy portable FPS gates.

### Command Line
```bash
# Run all tests once
npm test

# Install Chromium once, then run the campaign browser suite
npm run test:browser:install
npm run test:browser

# Build and run the Electron smoke suite
npm run test:desktop

# Watch mode (re-run on changes)
npm run test:watch

# Type checking
npm run typecheck

# Production bundle/startup/memory/save baseline
npm run benchmark:baseline

# Run specific test file
npx vitest run tests/dice.test.ts
```

## Browser Golden Path

`tests/cutsceneScenery.test.ts` requires explicit coverage for every stable ID,
geometry uniqueness with colors removed, structural boss aftermaths, five
layers, bounded primitives, replay determinism and no gameplay RNG.
`cutsceneBackdrop.test.ts` verifies one-buffer transport and ending-text
contrast. `e2e/cutscene-scenery.spec.ts` captures every actual setting and a
JSON catalog, checks colored background-only image samples and preserves
quest/seen/pending state through replays. Keep these assertions and budgets.

- `playwright.config.ts` starts Vite on an unused strict localhost port.
- Browser tests default to `/2dnd/`; the showcase test opens that root and
  Phaser tests open `game.html`. Set `PLAYWRIGHT_BASE_PATH=/` to reproduce the
  root-base development path.
- Cover the showcase's Play/download links, game-generated screenshots,
  responsive width, Steam banner, and page/console cleanliness.
- Pull request CI installs Chromium and runs the browser suite as a release
  gate.
- PR/desktop CI groups are scoped to `github.ref`, with
  `cancel-in-progress: false`. Preserve all gate steps, permissions, and
  triggers; independent PRs must not cancel or globally serialize one another.
- Keep trace action logs, DOM snapshots, sources, and failure screenshots, but
  disable trace screenshots and video. Phaser repaints every frame, so the
  filmstrip creates thousands of canvas captures that stall context teardown.
- Use `#debug-state`, `#debug-log`, and persisted save state as authoritative
  synchronization surfaces. Canvas text is not DOM text.
- Registered Phaser layout groups expose bounds and audit results through
  `#layout-report`, `data-layout-overlap-count`, and
  `data-layout-clipping-count`; use stable `layoutId` values instead of brittle
  coordinate-only clicks.
- The audit checks glyph/padding content in fixed surfaces, nested groups and
  explicit graphic bounds. UI boundary flows cover character creation,
  equipment, save/rename, achievements, city entry and party attributes across
  text scales and desktop/mobile sizes. Wait for the selected row in the fresh
  report before collecting page coverage; an older clean report is not proof
  that a newly selected page has rendered.
- Cover active notifications together with menus and transient scene dice, not only
  individual panels. Opening menus must remove visible notices without
  acknowledging them; queued feedback resumes once after closing. Mock removed
  timers and late fade completions in lifecycle tests, and retain real browser
  and source/packaged Electron screenshots at enlarged text.
- Hold frame-polled keys with `keyboard.down()`, wait across frames, then
  `keyboard.up()`. Keep pointer down/up separated by browser animation frames
  through the shared measured-layout or desktop helper. For terminal native Quit,
  hold the pointer until the application-close event instead of awaiting renderer
  cleanup after the page is destroyed. Do not use instantaneous presses for
  Overworld or Ending actions.
- Seed randomness before the game loads and assert both `pageerror` and
  `console.error` remain empty.
- Run `npm run benchmark:baseline` before performance-affecting work and attach
  its commit, environment, and output to the owning issue or pull request. The
  harness uses the named `2dnd:boot-textures` browser performance measure and a
  fresh current-schema save.
- Cover random and boss defeat results, exact displayed penalties, clean
  continuation, and recovered save/reload state through the production
  `/defeat` debug path.
- Debug commands may accelerate setup, but the final Elowen interaction and
  other behavior under test must still run through their production paths.
- Cover interrupted opening recovery, dungeon reveals, skipped boss
  introductions, aftermath chaining, Chronicle replay immutability, interrupted
  and legacy ending recovery, durable post-game reload, and corrupt-save
  fallback to a usable New Game path.

## Desktop Golden Path

- Build with the relative desktop Vite mode and compiled main/preload process.
- Launch with a fresh explicit test-only Electron user-data directory.
- Assert `location.origin === "app://2dnd"`, the `game.html` entry, and the
  fullscreen bridge shape.
- Create a character through production controls, then close and relaunch the
  shell, create a manual snapshot, and continue the same current-schema campaign.
- Return to title through the keyboard menu, quit through the visible title
  action, and verify lifecycle/quit logs without save-content leakage.
- Run on macOS, Windows, and Linux CI; use Xvfb only on Linux.
- Never weaken sandbox, navigation, IPC, CSP, or network policy for tests.

### Test Coverage
```bash
# Generate coverage report
npx vitest run --coverage
```

## Best Practices

1. **Test behavior, not implementation** - Focus on inputs/outputs
2. **Use descriptive test names** - "it calculates X when Y"
3. **Arrange-Act-Assert pattern** - Setup, execute, verify
4. **Avoid magic numbers** - Use named constants
5. **Test edge cases** - Zero, negative, maximum values
6. **Mock randomness when needed** - Make tests deterministic
7. **Keep tests fast** - Avoid delays, network calls
8. **One assertion per test (when possible)** - Makes failures clear
9. **Inject group RNG** - Initiative, weighted generation, and random-two
   targeting helpers accept deterministic random functions

For activity coverage, use `tests/minigame*.test.ts`, `e2e/minigames.spec.ts`, and
`electron-tests/minigames.spec.ts`. Drive actual Roll/Bank/Fire/sailing controls,
not forced success helpers. Assert exact pending/result reload and wallet
receipts, not only a completion marker. Practice and debug must not award paid
medals, currency, reputation, or titles. Meter motion must not write saves.

## Common Pitfalls

❌ Testing Phaser objects directly (use pure functions)
❌ Relying on random values without bounds checking
❌ Not testing edge cases (0, negative, null)
❌ Tests that depend on execution order
❌ Overly complex test setup
❌ Not cleaning up state between tests

## Related Files

- Test files: `tests/*.test.ts`
- Vitest config: `vitest.config.ts`
- TypeScript config: `tsconfig.json`
