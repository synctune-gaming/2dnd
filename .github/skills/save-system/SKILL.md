---
name: save-system
description: Manage 2D&D save schema v28, slots, cosmetic migration, NG+ isolation, normalization, and recovery
license: MIT
---

# Save System

See [`AGENTS.md`](../../../AGENTS.md) and
[`docs/save-system.md`](../../../docs/save-system.md) for the operational
checklist and current persistence boundaries.

Campaign normalization and autosave compatibility live in
`src/systems/save.ts`; slot metadata and operations live in
`src/systems/saveSlots.ts`; the typed atomic adapter lives in
`src/systems/saveStorage.ts`; and shared Phaser presentation lives in
`src/managers/saveSlots.ts`. Shared audio, accessibility, and inventory
presentation preferences stay separate.
`src/renderers/saveSlotPanel.ts` measures wrapped rows/actions/footers and pages
slot lists as needed. Reflow preserves selected IDs and release-based activation;
it never changes source-slot bytes, transactions or the save schema.
`src/systems/saveActor.ts` validates required hero authority, preserves usable
serialized hero items, and shares equipment repair with companion normalization.

Browser builds use their HTTP/HTTPS origin. Packaged Electron builds use the
stable secure `app://2dnd` origin and the same save implementation. The stores
remain isolated and are never copied or merged implicitly.

Steam Cloud/Auto-Cloud remains disabled. Preparation never copies or syncs
Chromium profile databases and introduces no native storage bridge. A future
Cloud adapter must export validated slot/preference documents through these
owners and explicitly handle conflicts, quota, corruption, backups, offline
replay and cross-device/account policy; see `docs/steam.md`.

The bounded `2dnd:save-slot-write` Performance measure times the actual atomic
adapter path and retains only its latest duration/outcome, never campaign
content. It is instrumentation, not persistent state or a schema change.

## Storage keys

- `2dnd_save`: dedicated autosave and legacy-compatible default slot
- `2dnd_save_slot_manual-1` through `manual-3`: manual campaigns
- per-slot `:staging`, `:backup`, and `:name`: atomic recovery and labels
- `2dnd_save_slots_migrated_v1`: verified legacy migration marker
- `2dnd_preferences`: versioned audio and accessibility preferences
- `2dnd_inventory_prefs`: inventory sort, filter, and search presentation

Legacy `2dnd_audio_prefs` and `2dnd_cutscene_accessibility` values migrate into
`2dnd_preferences`. Inventory recency derives from reverse canonical append
order. Do not add presentation fields to item ownership or increment the
campaign schema for these preferences.

## Current schema

`SAVE_VERSION` is 29.

Schema v29 adds `progression.puzzles` and `progression.coliseum`. Puzzle state is
kept only when the authored solution can reach it; cups are an unbroken prefix of
the league order, and a run survives only at the coliseum in an unlocked league.
Older saves gain empty defaults and New Game+ resets both.

Schema v28 adds optional eye/facial-hair/build/clothing/trim/accessory/headwear
overrides to `customAppearance`. Normalize unknown data through `appearance.ts`,
preserve valid legacy colors/styles and omit absent legacy overrides. New
creation owns full defaults; cosmetics never mutate class identity, stats or
equipment. Preview angle and appearance page remain runtime-only.

Building rooms reuse city chunk positions and do not change this schema.
Furnishing claims use `collectedTreasures`; only canonical `study:<id>` tokens
carry permanent manuscript spell authority across normalization and NG+.
Validate owned base ranks, keep studies out of legacy/path grants, preserve
exact equipment links and roll back failed claims. Room fog is derived.
See [`docs/graphics.md`](../../../docs/graphics.md).

Schema v27 adds nullable validated NG+ cycle metadata and the one registered
epic rank map, total cap 30 only in NG+. Keep base/prestige allocation at most
20. Missing/malformed modern cycle authority rejects a candidate; older saves
gain null without ranks or historical grants. Preserve exact resources,
frozen/rest/deferred credits, custom items and all prior domains.

`newGamePlusSlots.ts` uses strictly non-writing detached primary/staging/backup/
name inspection through the canonical decoder. Require snapshot-first manual
protection, a distinct manual destination, exact source/target revalidation and
once-only creation receipts. Autosave remains the active run; never route
campaign writes to a protected source. Retire pending activities without
refund/reroll/reward/wear restoration. See `docs/new-game-plus.md` for every
carry/reset rule.

Starfall Atoll stores no separate access flag. Validate its NG+ cycle and
serviceable boat through existing city/nautical fields; remove ineligible
island/city/fog discovery and recover unusable interiors to Willowdale without
repairing hull condition or granting resources.

Schema v26 owns `player.difficulty`: canonical selection, bounded Custom
overrides, initial profile, lifetime change count, and at most 20 validated
causes. Normalize from unknown through `normalizeCampaignDifficulty()` before
achievement reconciliation. Campaigns through v25 without difficulty retain Standard;
valid v19 rule previews preserve owned selection/history and legacy hero resources. Repaired
modern continuity is never inferred as an unchanged high-difficulty campaign.
Persist no derived modifiers or future scale layers. Actual merchant-route
`feePaid` is a bounded transaction receipt, not a rate to recompute at reload.
See [Difficulty and Custom rules](../../../docs/difficulty.md).

`changeCampaignDifficulty()` is the confirmed safe-exploration transaction:
block pending outcomes and input handoffs, append one canonical cause, autosave
once, and restore the exact prior metadata on save failure. A no-op selection
does not write another cause or remove challenge continuity. Never replay or
rerate existing resources, checks, rewards, or recovery receipts.
Schema v24 adds optional armor-only `Item.physicalResistances` with unique known
types. Keep valid custom lists, including empty lists, and exact equipped
same-ID objects. Resolve old canonical armor at use time without rewriting
owned metadata. Invalid custom ownership rejects a candidate; malformed known
gear uses the normal item repair path. Preserve v23 observations, exact
minigames, frozen/rest credits, stats, resources and all other domains.

Schema v23 adds `CodexEntry.discoveredPhysical` with stable physical type and
optional canonical part IDs, plus optional weapon-only `physicalDamageType`.
Pre-v22 campaigns gain empty observations without fabricated history.
Schema-v22 activity campaigns missing physical observations gain empty lists;
valid v22 physical-combat previews retain their observations and typed weapons.
Normalize duplicate/unknown/neutral/impossible observations and malformed
weapon types. Preserve all earlier domains, custom metadata/order and exact
equipped object links. Legacy weapons resolve typing at use time without
mutating their serialized copies. Monster selection/limb effects remain
runtime-only. See `docs/physical-combat.md`.

Schema v22 adds exact pending tavern/festival sessions, permanent session and
settlement watermarks, finite milestone claims, paid/practice personal bests,
natural statistics, discovered venues, and bounded history through
`src/systems/minigameState.ts`. History is never a payment ledger. Replacing a
bad seed or retiring an invalid pending state cannot refund, reroll, recharge,
replay a reward, or restore boat condition.
Missing activity state in schema-v21 and older campaigns receives deterministic
empty defaults; valid schema-v19/v20/v21 feature previews preserve their exact
run IDs, challenges, paid/wear receipts, ledgers, claims, and personal records.
Original v19 activity previews without `classProgression` require legacy hero
migration so resource rolls and exceptional/deferred grants remain unchanged.

Schema v21 adds independent optional devotion. Older campaigns without that
record stay unaffiliated/zero and consume historical sources without rewards.
Validate existing schema-v19/v20 feature-preview devotion instead of resetting
its owned affiliation, source/visit ledgers or remaining blessing turns.

Schema v20 recognizes the six registered five-rank prestige profiles through
the same `player.classProgression` owner. Optional `debugTrackIds` defaults to
empty and retains only owned canonical IDs; debug paths grant no natural
prestige cosmetics. Unknown, malformed or overcap path authority rejects the
candidate for slot recovery. Schema-v19 and earlier saves gain no prestige
ranks/knowledge and preserve frozen/rest-ready/legacy/deferred resources,
stats and custom equipment. Path-only features cannot enter legacy exception
lists; never requalify earned ranks or replay bonuses on load.

Schema v19 adds `player.classProgression`: stable starting identity, base
ranks, reserved empty external ranks, rest-ready credits, one frozen resource
receipt, retained canonical legacy exceptions, and optional undelivered legacy
grants. The flat `level` mirrors total ownership.
Use `classProgressionState.ts` to normalize unknown counts, IDs, knowledge,
resources, receipts and exact equipped inventory links. Do not recheck mutable
entry requirements or reroll/reapply historical gains. Undelivered legacy
unlocks wait for the next applied level, including across intermediate saves.

`heroItemState.ts` validates serialized hero items without dropping well-formed
custom IDs, metadata or append order. Equipment matches complete serialized
content so same-ID duplicates retain exact ownership; valid legacy orphan gear
is recovered. Companion inventory restrictions remain canonical and separate.

Campaign loads validate required core fields with `hasUsableSavePlayerCore()`
before progression repair. `normalizeSavedHeroInventory()` reuses the shared
item guard, rejects unusable unknown ownership and repairs malformed known
records. Progression normalization relinks hero equipment exactly once; do not
run the companion first-ID relinker over those links afterward.

```typescript
interface SaveData {
  version: number;
  player: PlayerState;
  defeatedBosses: string[];
  codex: CodexData;
  appearanceId: string;
  timestamp: number;
  playtimeSeconds: number;
  timeStep?: number;
  weatherState?: WeatherState;
}
```

`Set<string>` values are serialized as arrays and reconstructed by the scene
loading path.

Schema v18 normalizes malformed or missing playtime to zero. Storage metadata
does not enter the campaign payload. Autosave and manual slot IDs are stable;
manual saves are independent snapshots.

Schema v25 adds `player.battleTiming` configuration: Standard/Timed,
15/30/45/60/90-second durations, and fixed validated Defend. Campaigns without
the field start Standard; valid v19 timing previews preserve configuration and
use legacy hero migration if they predate class ownership. Malformed modes
never opt in. Normalize from `unknown`
with `normalizeBattleTimingSettings()`, default unsupported durations to 30,
and repair unsupported policies to Defend. Manual snapshots keep their own
configuration. Never serialize a countdown deadline or partial Battle economy;
loading uses existing checkpoint/pending-encounter recovery without executing
a timeout, action, or reward. See [Timed battle decisions](../../../docs/battle-timing.md).
Configuration is editable only in Overworld; Battle log Pause/Resume does not
save live combat resources. Result/reward hooks must finish before actor and
companion effects are cleared and before outgoing Battle autosave.

```typescript
interface CodexData {
  entries: Record<string, CodexEntry>;
  unlockedEntryIds: string[];
}
```

Monster entries retain defeat, AC, drop, and elemental discovery. Knowledge
IDs are normalized against `CODEX_KNOWLEDGE_ENTRIES`; completion and counts are
derived.

## Player persistence

Important composed fields:

```typescript
interface PlayerPosition {
  x: number;
  y: number;
  chunkX: number;
  chunkY: number;
  inDungeon: boolean;
  dungeonId: string;
  dungeonLevel: number;
  inCity: boolean;
  cityId: string;
  cityChunkIndex: number;
}

interface PlayerProgression {
  openedChests: string[];
  collectedTreasures: string[];
  exploredTiles: Record<string, boolean>;
  discoveredCities: string[];
  quests: QuestLogState;
  seenCutsceneIds: CutsceneId[];
  pendingCutsceneIds: CutsceneId[];
  skillChecks: Record<string, SkillCheckRecord>;
  trapSeed: number;
  trapStates: Record<string, TrapState>;
  trapGuidance: boolean;
  tutorial: TutorialProgress;
  worldEvents: WorldEventState;
  social: SocialState;
  devotion: DevotionState;
  achievements: AchievementState;
  gathering: GatheringState;
  crafting: CraftingState;
  nautical: NauticalState;
  minigames: MinigameState;
  discoveredFeatureIds: FeatureId[];
  pendingFeatureRevealIds: FeatureId[];
  debugDiscoveredFeatureIds: FeatureId[];
  debugSuppressedFeatureIds: FeatureId[];
}

interface QuestProgress {
  status: "locked" | "active" | "completed";
  stage: number;
  objectives: Record<string, number>;
  claimedRewards: string[];
}

interface QuestLogState {
  quests: Record<QuestId, QuestProgress>;
  seenWarnings: string[];
}
```

`PlayerState.activeEffects` persists normalized `ActiveStatusEffect` values.
`PlayerState.difficulty` persists canonical profile/Custom selection and
bounded continuity metadata. Derived rules, price factors, timer execution,
and future scale layers are never stored there. Slots derive difficulty labels
and current challenge eligibility; loading a snapshot never changes its source.
Codex entries persist `discoveredElements` and body-scoped `discoveredPhysical`.
`PlayerState.party` persists unique
companion states, active order, independent progression/inventories/equipment,
control modes, dialogue state, and gambits. Quest progress stores status, stage,
objective counters, claimed reward IDs, and acknowledged danger warnings.
`seenCutsceneIds` stores stable completed-or-skipped story presentation IDs.
`pendingCutsceneIds` stores queued IDs awaiting completion or skip and is saved
before presentation. Replay changes neither collection; campaign completion
remains derived from quest state.
`tutorial.completed` prevents the new-player tutorial from reopening
automatically after completion or skip. Tutorial replay does not reset it.
Fixed non-combat checks persist the
ability, natural roll, modifier, repaired total, DC, outcome, and optional
choice ID.
`worldEvents` persists a stable seed, deterministic roll/cooldown counters, one
pending choice or special battle, idempotent resolved/claimed IDs, repeat
counters, and the bounded chronological World Events record.
`social` persists bounded alignment axes, per-town/per-faction reputation
scores, stable applied source IDs, and at most 40 recent cause entries. Names,
tiers, thresholds, shop modifiers, Codex milestones, and achievement hooks are
derived.
`devotion` persists one optional fictional affiliation, a bounded independent
score, canonical source/visit ledgers, debug-consumed sources, an affiliation
sequence and bounded causes. Tiers/domains/tenets are derived; blessings remain
normal `activeEffects` with no parallel clock. Older campaigns missing devotion
remain unaffiliated/zero; existing schema-v19/v20 feature-preview records are
normalized without losing owned state. Exact historical sources are consumed
without reconstructing scores or rewards. See `docs/devotion.md`.
`achievements` persists earned records, once-only event counters/IDs, explicit
defeat-history validity, unlocked/equipped cosmetic titles, debug suppression,
and pending notice IDs. Definitions, categories, points, totals, and
reconstructable progress are derived from canonical data.
`gathering` persists a deterministic seed, stable node cooldown/depletion,
discovered node/resource IDs, once-only claimed outcomes, discipline statistics,
bounded history, and one exact pending minigame or guarded Battle outcome.
`crafting` persists known recipe IDs, stable applied discovery/transaction IDs,
natural craft and equipment-upgrade statistics, per-recipe counts, bounded
recent history, and the next sequence. Recipe definitions and values are
canonical derived data.
`nautical` persists boat ownership/condition/upgrades/cosmetics, discovered
ports/routes/islands/continents/sea tiles, bounded navigation statistics, and
recoverable pending merchant routes, hazards, and encounters. Continents, sea
zones, ports, routes, islands, boats, and encounter pools remain canonical data.
Feature discovery persists only stable revealed IDs, pending one-time feedback,
marked debug reveals, and debug-suppressed evidence. Availability is reconciled
from authoritative gameplay state and never controls that state.

`minigames` persists only exact activity authority and durable personal evidence.
The moving archery meter, input contexts, Phaser/DOM objects, and presentation
clocks are runtime-only. Accepted inputs, payments, hull wear, settlement, and
abandonment use save-before-reveal rollback across all touched consumers.

## Loading and migration

Treat parsed JSON as `unknown`. Use typed record guards and normalization
helpers; do not cast unvalidated nested values directly.
Reject unusable hero identity, level, stats, economy, resources, spell lists,
or item-ID arrays before repairing optional campaign state. Preserve well-formed
hero item records, legacy/custom IDs, metadata, and order. Repair malformed known
hero items from canonical definitions; reject unusable unknown records without
deleting ownership. Companion inventories retain canonical normalization.
Relink equipment only to owned items. Invalid primaries must fall through to
staging/backup; invalid imports must not change any slot bytes.
Use `getSaveStorage()` for campaign access: browser privacy settings can throw
on the `localStorage` getter itself. Denied storage must leave title diagnostics
and in-memory preferences usable while reporting campaign write failures.

`loadGame()` currently handles:

- Legacy `bestiary` to `codex`
- Legacy flat player position fields to `player.position`
- Legacy flat progression fields to `player.progression`
- Schema-v3 skill-check progression to default quest + skill-check state
- Flat Ashen Road/Warden's Dispatch and recruitment progress to nested
  Twelvefold Covenant state without replaying completed rewards
- Schema-v3/v4 progression to schema-v5 explicit trap state
- Missing equipment, talents, abilities, rests, bank, mount, and appearance
  fields
- Missing/invalid active status effects
- Missing/invalid party state and gambit rules
- Missing, malformed, duplicate, unknown, or already-seen cutscene queue entries
  through `normalizeSeenCutsceneIds()` and `normalizePendingCutsceneIds()`
- Completed-but-unseen legacy epilogue recovery without deriving every
  historically eligible campaign scene
- Missing/invalid Codex elemental discoveries
- Missing, malformed, unknown, or duplicate Codex knowledge IDs
- Schema-v9 monster-only Codex migration plus idempotent recovery from durable
  city, dungeon, item, quest, and cutscene evidence
- Missing, malformed, or unknown quest entries through `normalizeQuestLog()`
- Missing/invalid non-combat skill-check records
- Missing/invalid trap seed, state, and guidance fields
- Missing/invalid tutorial completion state through
  `normalizeTutorialProgress()`
- Missing/invalid World Event state through `normalizeWorldEventState()`;
  malformed seeds clear pending encounters, unknown events/choices are removed,
  and records are bounded
- Missing/invalid social state through `normalizeSocialState()`; unknown town
  and faction IDs are removed, scores are clamped, applied IDs are deduplicated,
  and history is validated against those IDs
- Missing/invalid achievement state through `normalizeAchievementState()`;
  unknown/duplicate IDs are removed, counters/order are repaired, title
  cross-fields are validated, and schema-v12 or older saves reconcile durable
  milestones silently while retaining unknown defeat history
- Missing/invalid gathering state through `normalizeGatheringState()`; schema-v13
  saves gain defaults, malformed seeds clear generated node/pending state, and
  pending outcome/resource/pattern/location cross-fields are validated
- Missing/invalid crafting state through `normalizeCraftingState()`; schema-v14
  saves gain defaults, unknown/duplicate IDs are removed, statistics are clamped,
  history is bounded/resequenced, and durable discovery is reconciled
- Missing/invalid nautical state through `normalizeNauticalState()`; schema-v15
  and older saves gain defaults, unknown IDs and malformed pending records are
  removed, condition/statistics are clamped, and invalid sea positions recover
  to a safe port without losing other progression
- Missing, malformed, duplicate, or unknown feature IDs through
  `normalizeFeatureDiscoveryProgress()`; schema-v16 and older saves discard
  pending/debug metadata and silently reconcile mature authoritative evidence
- Schema-v21 and older missing minigame state gets deterministic empty defaults;
  valid feature previews preserve exact authority; current unknown
  normalization validates venue/ruleset/difficulty IDs, fixed challenge
  components, score/payout caps, revisions/phases, permanent watermarks, finite
  claims, debug/practice isolation, and recovered location/boat state
- Missing time and weather data
- Missing/legacy/corrupt devotion through `normalizeDevotionState()`; validate
  canonical IDs, duplicate/source/history cross-fields and temple blessing
  source/affiliation/turns without refreshing or reconstructing an effect
- Invalid string arrays and explored-tile records

## Location recovery

After migration, normalize location state:

1. Dungeon and city flags are mutually exclusive.
2. Unknown dungeon/city IDs are cleared.
3. Dungeon levels and city district indexes are clamped.
4. Coordinates must be in bounds and walkable on the resolved level/chunk.
5. Invalid interior coordinates move to that level/district spawn.
6. Invalid overworld chunks/tiles fall back to the Willowdale start at chunk
   `(4, 2)`, tile `(3, 3)`.

Always resolve maps through `getDungeonLevelMap()` and `getCityChunk()` during
validation.

## Adding or changing persistent data

1. Update the TypeScript interface.
2. Set the creation default.
3. Normalize the loaded value from `unknown`.
4. Validate cross-field invariants.
5. Increment `SAVE_VERSION` for a schema change.
6. Add tests for valid persistence, missing values, malformed values, and
   corrupt-location recovery.
7. Update README, `AGENTS.md`, `docs/save-system.md`, repository instructions,
   and this skill when the stored shape changes.

For party data, normalize after quests, skill checks, and trap fields. Then
replay completed `recruitCompanion` quest actions so v5 saves and debug-completed
quests converge idempotently.

Normalize seen and pending cutscene IDs on every load against `CUTSCENE_IDS`.
Unknown IDs are discarded, IDs remain stable after release, and pending IDs
already present in the seen list are removed. Missing lists default to empty;
legacy recovery may queue only the completed-but-unseen epilogue.

Pre-v9 saves did not have tutorial state and normalize to `completed: true` so
existing campaigns are not interrupted. New v9 players start false; malformed
v9 values also normalize safely to false.

Do not silently retain malformed data. Use a safe default or reject the save
when the top-level payload is unusable.

## Status and element rules

- Normalize status IDs, integer durations, and sources with
  `normalizeActiveEffects()`.
- Filter Codex element values with `isElement()`.
- Unknown values are discarded rather than asserted into the target type.

## Skill-check rules

- Normalize with `normalizeSkillCheckRecords()`.
- Accept only Dexterity, Intelligence, Wisdom, or Charisma records with integer
  d20 rolls, modifiers, and positive DCs.
- Recompute `total` and `success` from the saved natural roll, modifier, and DC.
- Trim optional choice IDs and discard malformed records.
- Shop, NPC, chest, and treasure IDs must remain stable across content changes.

## API

```typescript
saveGame(player, defeatedBosses, codex, appearanceId, timeStep, weatherState);
saveGameToSlot("manual-1", player, defeatedBosses, codex, appearanceId);
const save = loadGame("manual-1");
listSaveSlots();
renameSaveSlot("manual-1", "Before Frostheim");
copySaveSlot("manual-1", "manual-2");
exportSaveSlot("manual-1");
importSaveSlot("manual-2", json);
deleteSave("manual-1");
```

Writes verify staging before replacing primary, retain the prior valid primary
as backup, and roll back failures. Reads recover primary, interrupted staging,
or backup in that order. Save failures use `debugLog()` and a visible
screen-reader alert. Loading returns `null` only when the selected slot has no
recoverable valid campaign.
Healthy manual reads/copies preserve source bytes, but recovery reads may repair
the source primary and legacy migration may write bookkeeping. They are not
read-only inspection APIs. Copy preserves gameplay/playtime, updates only the
destination timestamp/name, and does not start a playtime session.
The slot manager owns nested Esc/B/touch Cancel behavior. Scene-level Escape
listeners must yield while it is open so cancellation returns from confirmation
to browsing before closing the manager.

## Tests

`tests/save.test.ts`, `tests/saveSlots.test.ts`, and
`tests/saveStorage.test.ts`, `tests/saveValidation.test.ts`, and
`tests/saveAvailability.test.ts` cover:

- Save/load round trips
- Seen/pending cutscene round trips, malformed queue repair, and legacy epilogue
  recovery
- Legacy flat-state migration
- Current schema-v28 cosmetics, NG+/epic, difficulty, battle timing, armor metadata, physical discovery, minigame authority, devotion,
  hero/base/prestige progression, playtime,
  position, objective/reward/warning quest state,
  skill checks,
  traps, party state, pending cutscene queue, tutorial completion, and World
  Event recovery, plus alignment/reputation round trips and corruption repair
- Flat schema-v4 quest migration and completed-reward preservation
- Schema-v3 skill-check saves gaining default normalized quest state
- Schema-v4 quest saves gaining default trap state
- Schema-v5 party defaults plus all-three completed recruitment replay after
  malformed duplicate/unknown party entries are normalized
- Quest reward and skill-check record normalization
- Trap seed/state/guidance normalization and seed-state cross-field repair
- Dungeon-level and city-district clamping
- Invalid IDs and coordinates
- Conflicting location flags
- Status-effect persistence and normalization
- Codex elemental-discovery and knowledge-ID normalization
- Legacy monster-only Codex preservation and deterministic knowledge recovery
- Missing and malformed skill-check normalization
- one-time schema-v17 autosave migration, atomic writes, quota failures,
  corruption isolation, backup/staging recovery, metadata, independent slots,
  overwrite, rename, copy, delete, and validated deterministic import/export
- unusable required hero cores, canonical item/equipment repair, exact-byte
  preservation on rejected imports and healthy copy/load/autosave paths, and
  denied storage-property access without breaking title/preferences

`e2e/save-slots.spec.ts` covers keyboard and touch slot management at 150% text;
semantic-control coverage includes gamepad save creation.
`electron-tests/desktop.spec.ts` creates a real current-schema campaign and manual
snapshot, relaunches with the same Electron user-data directory, and continues
it from `app://2dnd`.

`tests/minigameSave.test.ts` covers exact pending/result round trips, conservative
corrupt repair, legacy defaults, and manual-source isolation.
`electron-tests/minigames.spec.ts` covers actual multi-input activity recovery
and once-only settlement on the secure packaged origin.

## Common pitfalls

- Parsing directly into `SaveData` without runtime validation
- Forgetting the level or district when validating coordinates
- Reusing city/dungeon fog keys across interiors
- Keeping unknown status or element strings
- Resetting valid quest progress while filling missing quest defaults
- Retaining trap states after replacing a malformed trap seed
- Storing Phaser objects or other non-serializable state
- Mutating shared game-data definitions while repairing a save
- Rewriting one manual slot while autosaving or loading another
- Deleting the legacy autosave before its staged/default-slot copy is verified
