# Save system

[Documentation index](README.md) | [Architecture](architecture.md) |
[Testing](testing.md)

## Storage documents

| Key | Ownership |
| --- | --- |
| `2dnd_save` | Dedicated autosave campaign, schema v29; also the legacy-compatible default-slot key |
| `2dnd_save_slot_manual-1` through `manual-3` | Independent manual campaign slots |
| slot `:staging`, `:backup`, and `:name` keys | Atomic-write recovery copies and manual display names |
| `2dnd_save_slots_migrated_v1` | Verified one-time legacy autosave migration marker |
| `2dnd_preferences` | Version-4 audio, accessibility, cutscene, touch, prompt, dice, and Battle-vitals display settings |
| `2dnd_inventory_prefs` | Inventory sort, filter, and search presentation |

Legacy `2dnd_audio_prefs` and `2dnd_cutscene_accessibility` values migrate into
`2dnd_preferences`. Presentation preferences do not increment the campaign
schema.

Preference v3 adds normalized dice animation frequency/speed, defaulting missing
or corrupt v1/v2 values to All/Normal. Exact roll receipts, transient scene dice
and the current Battle log are runtime-only and clear on exit. Dice preferences never alter campaign or
slot documents or increment their schema.

Preference v4 adds `battleHud.vitals` (`expanded`/`compact`), defaulting older
v1/v2/v3 and malformed choices to expanded. It preserves all audio, dice,
accessibility and control settings. The Battle display toggle never writes a
campaign or slot, changes difficulty, or serializes a live action or log.

Browser deployments store these documents under their HTTP/HTTPS origin.
Packaged Electron builds use the stable secure `app://2dnd` origin and the same
schema and normalization code. Browser and desktop stores are intentionally
isolated and never silently merged.

Steam preparation does not change these documents or introduce native storage.
Steam Cloud/Auto-Cloud is disabled: never configure it to sync Chromium's
profile databases. Future document syncing needs a separate validated adapter
and explicit conflict/quota/corruption/offline/cross-device policy; see
[Steam preparation](steam.md).

Campaign normalization and autosave compatibility live in `src/systems/save.ts`;
manual-slot metadata and management live in `src/systems/saveSlots.ts`, the
typed atomic adapter lives in `src/systems/saveStorage.ts`, and the shared
title/Overworld interface lives in `src/managers/saveSlots.ts`. Focused
normalization remains beside its domain where appropriate, including
`questState.ts`, `gatheringState.ts`, `craftingState.ts`, and
`nauticalState.ts`.
`src/renderers/saveSlotPanel.ts` measures wrapped metadata, actions and footers
before placing rows. Larger text uses slot paging; selected slot/action IDs
survive reflow. Those presentation changes do not alter slot documents, the
schema, key-release confirmation, or overwrite/copy/import/delete ownership.
Required hero-core and inventory validation live in `saveActor.ts`, using the
shared serialized-item guard in `heroItemState.ts`. Companion loading retains
canonical inventory repair; hero progression normalization owns exact equipment
relinking and preserves well-formed serialized item ownership.

## Current schema

Building layouts do not add save fields. Rooms reuse existing city
chunk positions; their immutable metadata never enters a campaign document.
Furnishing claims use `collectedTreasures`, and canonical permanent study tokens
authorize only the declared base spells during normalization and NG+ carry.
Building fog is derived without redundant stored tiles. Claim transactions
save before feedback and roll back every affected ownership domain on failure;
see [Graphics and buildings](graphics.md).

`SAVE_VERSION` is **29**. Schema v29 adds two progression records:

- `puzzles` maps a touched puzzle ID to `{ progress, solved }`. Unknown puzzles
  and progress the authored solution cannot reach are dropped, so a damaged
  record restarts that puzzle. A solved one never pays twice.
- `coliseum` holds `wonCupIds`, `eternalTier` and the `active` run
  (`{ leagueId, round, tier }`). Cups are kept only as an unbroken prefix of the
  league order. A run needs an unlocked league and a hero standing at the
  coliseum; otherwise it ends without a prize.

Older campaigns gain empty defaults, and New Game+ resets both. See
[Puzzles and coliseum](puzzles-and-coliseum.md).

Schema v28 extends `player.customAppearance` with
optional `eyeColor`, `facialHair`, `bodyBuild`, `outfitColor`, `legColor`,
`accentColor`, `accessory` and `headwear`. `normalizeCustomAppearance()` treats
input as unknown, validates colors and enumerated choices, and removes malformed
optional overrides. Existing valid skin/hair colors and hairstyles 0-3 remain
unchanged; absent legacy overrides retain the class's original presentation.
Only new creation initializes the complete customization defaults. These fields
change neither starting class, statistics, resources nor equipment links.
Preview angle, selected appearance page, fonts and menu state are never saved.

Schema v27 adds nullable validated NG+ cycle authority
and registered epic ownership through total 30. Ordinary campaigns retain cap
20. Older campaigns gain `newGamePlus: null`, without ranks, bonuses or history.
Malformed/missing modern cycle metadata and illegal normal/epic rank aggregates
reject the candidate. Frozen/rest/deferred grants, inventory links and all
earlier domains remain unchanged. See [New Game+](new-game-plus.md) for every
carry/reset rule and strictly non-writing source inspection.

Starfall Atoll uses existing city-interior, nautical discovery, and fog fields;
it adds no second cycle/access flag. The normalizer validates its required NG+
authority and serviceable boat, removes ineligible discovery, and recovers
unusable interiors to Willowdale without a refund or repair.

Schema v26 adds canonical `player.difficulty`: selected
profile, bounded Custom overrides, initial profile, lifetime change count, and
at most 20 canonical causes. It stores no derived modifiers. Campaigns through
v25 without difficulty retain Standard; valid v19 difficulty previews preserve
their selection, history and legacy hero resources. Modern corrupt continuity cannot restore preset
challenge credit. Accessibility, input, and dice presentation remain independent.

Schema v25 adds normalized `player.battleTiming`
configuration: Standard/Timed mode, a supported 15/30/45/60/90-second duration,
and fixed validated Defend. Campaigns without timing configuration migrate to
Standard; valid schema-v19 timing previews retain their opt-in and duration.
Missing/malformed modes never opt in, unsupported durations recover
to 30 seconds, and unsupported timeout actions recover to Defend.

Only configuration is persisted. Battle reload retains existing checkpoint or
pending-encounter recovery; no deadline, partial initiative/economy, or timeout
callback is saved or executed on load. See [Timed battle decisions](battle-timing.md).
Timing configuration is editable only in Overworld Settings; Battle log
Pause/Resume cannot overwrite a checkpoint with unsaved combat resources.
Result/reward hooks run before hero/companion combat effects are cleared and
before the victory, flee, or defeat autosave.

Schema v24 adds optional armor-only
`Item.physicalResistances` with unique known physical types. Canonical older
armor copies resolve their current protection at use time without replacing
serialized metadata or equipment links. Valid custom arrays, including an
explicit empty list, preserve their authority and exact owned object. Invalid
unknown armor records reject the candidate before slot/import writes; malformed
known gear follows the existing canonical repair path.
Preserve all prior physical observations, minigame challenges/receipts,
progression/rest credits, resources and every other campaign domain.

Schema v23 adds observed whole/part physical defenses
in `CodexEntry.discoveredPhysical` and optional typed weapon metadata.
Pre-v22 saves gain empty observations without inventing history. Normalize
canonical type/part combinations, duplicates, neutral observations and invalid
weapon-only fields. Keep valid custom/legacy item content, inventory order,
exact equipment links, every other campaign domain and frozen rest receipts.
Old canonical weapons resolve their new type at use time without rewriting
serialized ownership. Part selection and monster limb effects are runtime-only.
Schema-v22 activity campaigns without physical observations gain empty lists;
valid v22 physical-combat previews retain their recorded IDs and typed weapons.
Exact v22 pending/settled minigames, challenges, resources and watermarks remain
unchanged while upgrading to v23.
See [Physical combat](physical-combat.md).

Schema v22 adds normalized deterministic
`player.progression.minigames` for optional dice, archery, and regatta sessions.
It preserves exact pending challenges/accepted inputs, compact session and
settlement watermarks, finite milestone claims, separate paid/practice bests,
natural statistics, and a 40-entry history. History never authorizes payments.
Invalid pending state retires conservatively without refunds, rerolls, payout
replay, or boat restoration. See [Tavern and festival activities](minigames.md).

Schema-v21 and older campaigns without activity state gain deterministic empty
defaults. Valid schema-v19/v20/v21 feature previews retain exact run references
(including old `sessionId` aliases), challenge components, accepted inputs,
already-applied hull wear, settlement watermarks, claims, and personal records.
None of those fields is reconstructed from the bounded history.
Original schema-v19 activity previews that predate `classProgression` use the
legacy hero migration, preserving rolled resources, exceptional known grants
and missing historical unlocks instead of applying modern repair bonuses.

Schema v21 adds independent optional fictional
`player.progression.devotion` with unaffiliated/zero legacy defaults, canonical
source/visit ledgers, debug-consumed sources, affiliation-change sequence, and a
bounded cause history. Tiers, domains and active-blessing presentation are
derived. Blessings remain ordinary `activeEffects`, validated against consumed
rites and the current affiliation; no separate duration is saved.

Schema-v20 and older campaigns without devotion remain unaffiliated/zero;
historical sources are consumed without awarding guessed scores or blessings.
Valid devotion records from the earlier schema-v19/v20 feature preview remain
owned state, including consumed ledgers and the exact remaining blessing turns.

Schema v20 recognizes the six canonical five-rank
prestige allocations in `player.classProgression.trackLevels` and optional
`debugTrackIds`, defaulting to no debug paths. IDs must be registered, ranks
must be positive integers within five, and total base/prestige ownership must
not exceed 20. Irreparable path ownership rejects the candidate for per-slot
staging/backup recovery rather than inventing ranks or resources.

Schema-v19 and earlier saves do not gain prestige ranks or path-only actions.
Valid base/multiclass ownership, XP, pending/rest credits, frozen receipts,
legacy/deferred grants, HP/MP and custom equipment links remain intact. Loading
does not recheck mutable joining evidence or apply delayed/historical bonuses.
Path-only features cannot be smuggled into legacy/deferred exception lists.
Only owned canonical debug IDs survive normalization; they exclude natural
prestige points/titles without changing combat or the campaign.

Schema v19 adds authoritative hero class ownership,
fixed starting identity, a rest-ready queue and one frozen level receipt.
Legacy HP/MP/stats/actions/equipment are preserved without rolling historical
growth or applying bonuses on load. Exceptional canonical legacy grants and
optional undelivered legacy unlocks are retained explicitly.

`heroItemState.ts` preserves well-formed serialized custom hero item IDs,
metadata and append order, and equipment links match the complete serialized
content. Legacy orphan gear is recovered without substituting a definition.
Do not apply companion-only canonical-item restrictions to hero saves.

The adapter exposes a bounded `2dnd:save-slot-write` Performance measure for
the actual validation/staging/backup/write path. Only the latest duration and
slot/result metadata remain in memory; no campaign contents or persisted
fields are added.

Schema v18 adds normalized non-negative
`playtimeSeconds` to each campaign document. Slot names, backup state, and
migration bookkeeping remain storage metadata rather than campaign authority.

The campaign save contains the authoritative player, location, progression,
party, quest, cutscene queue, trap, Codex, skill-check, event, social,
achievement, gathering, crafting, nautical, minigame, feature-discovery, time, weather,
boss, and playtime state needed to resume play.
Devotion remains distinct from social scores and never controls canonical
campaign access. See [Fictional devotion](devotion.md).

Important composed fields live under:

```typescript
player.position
player.progression
player.party
player.activeEffects
player.difficulty
player.battleTiming
player.classProgression
```

`defeatedBosses` is serialized as an array and restored to a `Set<string>` for
runtime scene state.

## Slot and recovery model

- `autosave`, `manual-1`, `manual-2`, and `manual-3` are the only stable slot
  IDs.
- Gameplay autosaves only to `autosave`; manual saves are independent snapshots.
- Loading a healthy manual slot makes that campaign the next autosave without
  rewriting the source manual slot. Recovery intentionally repairs a damaged
  source primary; existing load/copy/export reads are not read-only inspectors.
- The first valid legacy `2dnd_save` is staged, verified, and backed up in place
  before the migration marker is written. The original document is never
  deleted during migration.
- Writes verify a staging copy before replacing the primary. The prior valid
  primary becomes the backup, and failed writes roll back to it.
- Reads try primary, interrupted staging, then backup. Recovery affects only the
  selected slot, so one malformed campaign cannot hide valid campaigns.
- Title and Esc-menu surfaces require confirmation before overwrite or delete.
  Manual slots can be renamed or copied. Validated deterministic JSON
  import/export never uses network or cloud services.
- Esc, gamepad B, and touch Cancel first cancel the active confirmation or copy
  destination; a subsequent cancel closes the slot manager. The outer scene
  yields cancellation input while the manager is open.
- Storage, quota, verification, and import failures remain recoverable, are
  logged, and publish a visible `role="alert"` message.

`copySaveSlot(source, target, overwrite)` preserves normalized gameplay and
playtime, assigns the destination a new timestamp and a bounded `Copy of ...`
name, and requires explicit overwrite for an occupied target. It does not start
a playtime session. `loadGame()` does; `readSaveSlotData()` does not. Both read
paths may perform legacy migration or recovery, while `decodeStoredSave(raw)`
and `normalizeSaveData(value)` normalize a fresh parsed object without writing
storage.

## Authoritative versus derived data

Persist data only when it is authoritative and cannot be reconstructed safely.

Persist:

- stable IDs and explicit completion/claimed/applied transaction IDs
- selected pending outcomes that must survive reload without rerolling
- non-reconstructable counters and bounded histories
- mutable ownership, resources, equipment links, location, and progression
- irreversible discovery needed for visibility or one-time feedback

Derive:

- definitions, display names, categories, thresholds, and totals
- monster-family or Codex completion
- alignment names and reputation tiers
- recipe definitions and material meaning
- feature availability from authoritative evidence
- achievement progress that can be reconciled safely
- runtime scene adapters, hooks, and presentation state

Codex, achievements, discovery, Chronicle records, and presentation preferences
must never become authority for quests, access, rewards, combat, or endings.

## Load and recovery policy

Treat parsed JSON as `unknown`. Validate top-level and nested records with typed
guards, normalize known values, discard malformed optional records, and return
`null` when the top-level payload is unusable.
The hero must have a non-empty name, a level from 1 to 20, six positive integer
stats, non-negative integer XP/gold/resources, resources within their saved
capacity, a string spell list, and usable inventory records. Missing hero
authority is not reconstructed by inventing a new character. Well-formed hero
item records (including legacy/custom IDs) retain their metadata and order;
malformed known items may recover from canonical definitions, but an unusable
unknown item rejects the campaign rather than silently deleting ownership.
Equipment links resolve only to owned inventory objects. An unusable primary
falls through to its staging/backup candidates; unusable imports are rejected
before writing.

Required campaign-core checks precede progression repair. Within a usable core,
owned ranks repair the flat level mirror and bound pending/rest-ready/ASI fields
without rerolling or replaying grants. Field normalization cannot make an
unusable campaign import pass validation.

Access to the `localStorage` property itself may throw under browser privacy
policies. Campaign access handles this through the shared safe getter in
`save.ts`, reports writes as unavailable, and keeps title/slot diagnostics
usable. Audio/accessibility and inventory preference stores retain their
in-memory defaults and log denied reads/writes without touching campaigns.

Location recovery:

1. Make city and dungeon flags mutually exclusive.
2. Reject unknown IDs.
3. Clamp dungeon levels and city district indexes.
4. Resolve the correct map through helpers.
5. Repair invalid interior coordinates to that level/district spawn.
6. Recover unusable overworld positions to Willowdale.
7. Recover invalid sailing positions to a safe known port or Willowdale.

Replacing a malformed deterministic seed must clear state derived from that
seed, such as trap layouts or gathering nodes/pending play.

## Migration history

Current loading preserves and repairs earlier releases, including:

- flat player position/progression composition
- quest, skill-check, trap, party, and recruitment defaults/replay
- stable seen/pending cutscene queues and completed-but-unseen epilogue recovery
- Codex world-knowledge IDs and durable-evidence reconciliation
- tutorial completion defaults for established campaigns
- World Event, social, achievement, gathering, crafting, nautical, and feature
  discovery defaults and corruption repair
- schema-v17 and older playtime defaulting to zero
- campaigns through v25 without difficulty defaulting to exact Standard, bounded Custom
  repair and conservative continuity validation without replaying rewards
- valid v19 difficulty previews preserving owned selection/history and using
  legacy hero migration when no class-progression record existed
- campaigns without timing configuration defaulting to unlimited Standard;
  valid schema-v19 timing previews preserve their settings and legacy hero state
- schema-v21 and older missing minigame state gains deterministic empty defaults
  without historical payouts or medals; valid feature previews are preserved
  through ID/cap/phase/revision/challenge/receipt repair,
  paid/practice/debug isolation, and venue/boat cross-field validation
- schema-v18 and older devotion defaulting to unaffiliated/zero; exact known
  historical sources are consumed without awarding points or blessings

Migrations must not replay completed rewards, reroll pending outcomes, infer
unknown defeat history, create duplicate companions, or emit mature-save
notification storms.
Devotion normalization removes unknown IDs, deduplicates ledgers, bounds scores
and histories, validates history/source links, and repairs blessing
source/affiliation/duration cross-fields without refreshing expired effects.

## Persistence-change checklist

When a persistent shape changes:

1. Update the owning TypeScript interface.
2. Add the creation default.
3. Normalize from `unknown`.
4. Validate cross-field invariants and canonical IDs.
5. Increment `SAVE_VERSION`.
6. Preserve legacy behavior or add explicit recovery.
7. Add round-trip, missing-field, malformed-field, duplicate/unknown-ID, and
   corruption tests.
8. Test invalid locations and deterministic-seed replacement when relevant.
9. Reconcile authoritative evidence idempotently after normalization.
10. Update `README.md`, this guide, `AGENTS.md`,
    `.github/copilot-instructions.md`, and the save skill.

Run `tests/save.test.ts`, `tests/saveSlots.test.ts`,
`tests/saveStorage.test.ts`, `tests/saveValidation.test.ts`,
`tests/saveAvailability.test.ts`, and every domain-specific migration test
before the full release gate.
