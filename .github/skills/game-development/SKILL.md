---
name: game-development
description: Develop 2D&D features with Phaser 4, strict TypeScript, and D&D-inspired mechanics
license: MIT
---

# 2D&D Game Development

Start with [`AGENTS.md`](../../../AGENTS.md), then use
[`docs/architecture.md`](../../../docs/architecture.md) and
[`docs/development.md`](../../../docs/development.md) for current ownership and
workflow.

Use this skill for cross-cutting game features, new content, combat behavior,
and changes spanning scenes, systems, data, renderers, or managers.

## Core rules

1. Use strict TypeScript with explicit parameter and return types.
2. Keep content data-driven in `src/data/`; keep reusable logic in
   `src/systems/`.
3. Generate reusable textures in `src/renderers/textures.ts`; scene-sized
   procedural Battle scenery belongs in `battleBackdrop.ts`. Synthesize audio
   in `src/systems/audio.ts`; keep written scores in `data/music*.ts` and
   deterministic bar/profile/party-pressure resolution in `systems/music.ts`.
   `systems/musicPlayback.ts` owns audio-clock lookahead, bounded voices and
   independent crossfades; audio variation never consumes gameplay RNG.
   Do not add external assets.
4. Preserve shared scene state across transitions.
5. Use `debugLog()` and debug-panel APIs instead of `console.log`.
6. Add deterministic Vitest coverage for game logic.

City interiors and all connected districts reveal on entry/load through
`FogOfWar.revealCity()`, without changing wilderness/dungeon fog.
Appended building rooms derive full visibility without storing redundant fog
tiles. Shared raster art and room ownership are documented in
[`docs/graphics.md`](../../../docs/graphics.md): preserve footprints, original
shop identities, atomic fixed rewards and canonical permanent study sources.
Named story NPCs share canonical `npcVisuals.ts` / `npcTextures.ts` appearance
with their city actors; bosses use monster-family textures, not generic bodies.

Menus share `systems/uiTheme.ts` typography/palette tokens. Resolve fonts in the
existing scene text factory before measuring; retain every supported text scale.
Original procedural `menuIcons.ts` symbols replace platform-dependent menu icons.
Creation cosmetics/defaults/unknown normalization live in `appearance.ts`;
schema-v28 optional overrides share the canonical hero descriptor and leases.
They never change class identity, statistics or owned equipment.

World-city cartography uses distinct `worldCityArt.ts` profiles and fog-redacted
frames shared by exploration and the atlas. Larger symbols never add entrances
or collision. Cutscene/Ending dialogue shares `cutsceneDialogue.ts`, stable
speaker actor IDs and leased live hero/canonical NPC/boss portraits.
The Battle turn chain projects initiative/surprise IDs read-only, removes
inactive actors immediately and never changes scheduling or leaks roll totals.

Shop/library/home/residential exteriors have blocked multi-tile `buildings`
footprints. Only explicit doors create connections. Cities use
separate facade/roof layers around actor depth so doorways do not hide the hero.
Independent walk-through floors remain accessible from every walkable edge.
Battle and Cutscene use
`pixelScenery.ts` with the shared `pixelArt.ts` integer scan converters and
terrain palettes, preserving depth bands, one-buffer cutscenes and RNG isolation.

## Current architecture

- City services use `systems/cityServices.ts` for true doorway identity and
  shared Night closure. Inns stay open all day; shipwright work has no bypass.
  Exterior category pictograms remain visible without proximity checks, with
  explored service descriptions on the accessible minimap. Clerks use
  canonical/deterministic NPC palettes and respawn in their room after inn rest.
  Street rugs never change collision. Optional loot/books have no plus signs,
  automatic Search/Read hints, hand cursor or minimap marker; preserve their
  guarded interactions and existing story guidance.
- Hero progression: immutable `data/classProgression.ts`, authoritative
  `systems/classProgression.ts`, focused `classProgressionState.ts` and
  `managers/heroProgression.ts`. Preserve normal cap 20, stable starting class,
  single-class companions, frozen rest-ready choices and once-only grants.
  Read [`docs/hero-progression.md`](../../../docs/hero-progression.md).
- Prestige: six immutable five-rank profiles in `data/prestige.ts`, focused
  `prestigeActions.ts`/`prestigeLore.ts`, and pure `systems/prestige.ts` details.
  Use the same live owner context, frozen/rest credits, grants and normalizer.
  Keep entry-only quest/location/social checks, fixed stats, scoped talents,
  inherited gear and unaffiliated campaign completion. See `docs/prestige.md`.
- NG+/epic: protected-manual, detached independent cycles in `newGamePlus*.ts`;
  one registered ten-rank epic profile reuses the existing engine to reach 30.
  Preserve normal base/prestige cap 20 and all frozen/rest/deferred ownership;
  runtime-bind companion policy after clone/load. Retire pending activities
  without refunds or replay; compose cycle scaling once through difficulty.
  See `docs/new-game-plus.md`.
- Secret islands: immutable nautical cycle/dock metadata, pure `islandAccess.ts`
  and shared `systems/islands.ts` own entry/exit. Starfall Atoll is NG+-only;
  normal terrain remains Water. Reuse existing interiors, inns, gathering,
  lore, fog and semantic input; no merchant/fast-travel shortcut or reward replay.
- Phaser 4 scenes: `Boot`, `Overworld`, `Battle`, `Shop`, `Codex`, `Cutscene`,
  `Ending`, and `Defeat`
- Overworld orchestration: `src/scenes/Overworld.ts`
- Battle orchestration: `src/scenes/Battle.ts`
- Core mechanics: `src/systems/`
- Canonical difficulty: `src/data/difficulty.ts`, `systems/difficulty.ts`,
  `difficultyState.ts`, and `enemyTactics.ts`; focused rules UI in
  `src/managers/difficulty.ts`
- Immutable definitions: `src/data/`
- Extracted presentation: `src/renderers/`
- Battle environment composition: `src/renderers/battleBackdrop.ts`
- Shared Battle depth contract: `src/renderers/battleDepth.ts`
- Stateful scene helpers: `src/managers/`
- Shared audio/accessibility preferences: `src/systems/accessibility.ts`
- Typed semantic actions and state: `src/systems/input.ts`
- Keyboard/pointer/gamepad/touch adapter: `src/managers/input.ts`
- Public showcase: `index.html`, `src/landing.css`, and game-generated captures
- Secure desktop main/preload boundary: `electron/`
- Production-like Electron flows: `electron-tests/`

The web build serves the showcase from `index.html` and starts Phaser from
`game.html`. Packaged desktop builds load that game entry directly from
`app://2dnd/game.html`. Electron must keep sandboxing and context isolation
enabled, deny permissions and remote renderer requests, resolve only packaged
`dist/` files, and expose only narrow typed preload APIs. Native code never
mutates game state. Desktop diagnostics use bounded rotating files under user
data; renderer error reports are length-limited. Save & Return to Title
autosaves through the Phaser scene transition, while title-screen Quit Desktop
uses validated zero-argument IPC.

The versioned `2dnd_preferences` document is separate from campaign saves and
backs both title and in-game settings. Install the scene accessibility adapter
in every scene, use its shared reduced-motion accessors, preserve
100%/125%/150% text usability, and pair important color states with a textual or
symbolic cue. Control presentation preferences cover touch visibility,
handedness, and prompt source without changing campaign saves. Stable mappings
are intentionally not remappable.

Campaign rules are independent of preferences. Standard is exact baseline;
bounded profiles and optional future scale layers compose once through
`src/systems/difficulty.ts`. Keep runtime enemy HP copies separate from the
base definitions retained for Codex. Clamp encounter rates after composition,
preserve neutral currency floors with social modifiers/minimums, and never
replay claimed outcomes when changing or loading selection metadata.
`getDifficultyTimingAdjustment()` is only an opt-in consumer suggestion.
Mid-run edits use the confirmed safe-exploration transaction with atomic
autosave/rollback; pending outcomes remain unchanged and challenge continuity
cannot be restored through equivalent Custom/preset round trips.
See [Difficulty and Custom rules](../../../docs/difficulty.md).

Per-campaign `player.battleTiming` is separate from presentation preferences.
Standard creates no timer. Timed hero/manual decisions use one bounded active
budget through menus, targeting, and bonus actions; `battleActions.ts` validates
one safe self-Defend at timeout. Pause real action/input/log-overlay/transition/
visibility/focus/controller-recovery blockers, not ordinary logs or independent
non-blocking notices. Only configuration is persisted; reload uses the existing
checkpoint or selected pending encounter and never executes a deadline.
See [Timed battle decisions](../../../docs/battle-timing.md).

Preference v3 includes dice animation frequency/speed independently of the
campaign schema. Exact d20/component/effect receipts live in `systems/rollResults.ts`, safe mapping
and scoped visual lifetime in `systems/dicePresentation.ts`, scene-owned orchestration
in `managers/dicePresentation.ts`/`battleDice.ts`, and procedural SVG rendering
in `renderers/dice.ts`. Never add RNG, mechanics callbacks, resource mutation,
hidden-stat leakage, or an input-block reason to this pipeline. Dice render over
the measured active scene, never in an external dock. Details join the existing
Battle log; battle exit clears it. Non-combat results expire after three seconds
and a short fade. Event reset, blur and handoff clear views, cues and timers;
no latest result or history is restored into another scene.
`systems/effectRolls.ts` retains the original damage/healing RNG calls, named
modifiers, recorded adjustments and actual HP delta at the existing write.
Separate rolled, resolved and applied values, preserve finite fractional legacy
item effects and shared area pools, and never infer fixed/derived component dice.
Scene-owned shield/healing writes remain capture-only adapters.
`systems/diceMotion.ts` produces only measured deterministic throw geometry:
visible travel, multi-axis tumble, bounce and settling. Procedural SVG motion
over the game is pointer-transparent, displays the exact resolved faces and
owns cleanup. Never pass actors/outcomes/RNG/completion callbacks to its geometry.
Roll displays default enabled and ordinary notices may be Off; canonical
attack crit/fumble feedback always remains visible, without overriding
Instant/reduced motion or reclassifying non-attack outcomes.
Dice use stepped pixel silhouettes and bitmap numerals. Battle retains only
its fading narrative notice and on-demand history; do not add another dice
caption strip. Result captions belong to transient non-battle views.

All release input routes through the semantic action layer. Release-driven
Phaser controls use `bindPointerRelease()` from `utils/ui.ts` unless they
already capture stable intent. A newly opened control cannot inherit a release
from its opener; modal panel interiors shield outside-dismiss backdrops.
Standard gamepads
use dead zones, digital fallback, repeat/debounce, source switching, and a
visible right-stick cursor clicked by pressing the stick. Responsive touch
controls use safe areas, pointer capture for held directions, pointer-release
pulses with a click fallback for discrete actions, and mobile text entry. Clear
held state on blur, visibility loss, disconnect, scene changes, and shutdown.
Discrete touch pulses release after Phaser poststep so frame-polled keys see
them once. Own/cancel their tokens and scene listeners on cleanup, preserve
other held sources, and prevent stale release callbacks entering new scenes.
The title menu uses `src/managers/titleMenu.ts` so direct taps and semantic
D-pad/A input share one selected action. Keep overwrite confirmation compact
and centered within the landscape viewport.

Shared controller text entry lives in `systems/textEntry.ts` (keys/edits) and
`managers/textEntry.ts` (HTML modal, live preferences, once-only commit/cancel,
focus restoration). The adapter re-exports `openMobileTextInput()`, consumes
text actions before game keys and allows its cursor to reach desktop DOM
controls. Use positional prompts rather than guessed device glyphs.
Use shared arrow/circle face-position icons instead of cardinal-word hints.
Native desktop does not create mobile touch rails or expose mobile-only
Settings rows, even with saved Touch On. Preserve WASD outside focused text,
ordinary physical typing inside it, controller text entry on gamepad, and real
canvas-touch activity controls without recreating a hidden mobile pad.

Steam tooling is separate from game authority: `steam/config.ts` and
`hacks/prepare-steam.mjs` own inspected native Linux x64, Windows x64 and macOS
universal depot previews. Shared inspection in `hacks/lib/steam-payload.mjs`
binds current versions/source notices and platform-qualified corresponding
source in format-v2 receipts. Reverify every private payload and exact VDF plus
the approved workflow commit before invoking the SDK. SDK, Steam
achievements/Cloud and native Steam Input
API remain disabled. Protected upload never sets a branch live. Read
[`docs/steam.md`](../../../docs/steam.md); equivalent tests are not Steam/Deck,
signing or store approval. Native install-lifecycle tests exercise same-version
replacement/reinstall with isolated profiles, not Steam-client or cross-version
update/rollback behavior.

Cutscene contracts live in `src/data/cutsceneTypes.ts`, focused campaign and
boss definitions live in `cutsceneCampaign.ts` and `cutsceneBosses.ts`, and
`src/data/cutscenes.ts` is the stable-ID hub. Pure trigger snapshots, priority
ordering, queue lifecycle, recovery, Chronicle selection, and summary logic live
in `src/systems/cutscenes.ts`; `src/managers/cutscene.ts` owns step progression;
scenes and renderers own input and presentation.
Every stable ID has an explicit `data/cutsceneScenery.ts` definition.
`systems/cutsceneScenery.ts` produces replay-stable, colored five-layer scenery;
`renderers/cutsceneBackdrop.ts` shares one bounded Graphics-buffer painter
between Cutscene and Ending. Keep unique landmarks/geometry, changed boss
aftermaths, sea-correct Kraken, camera overscan and readable ending copy.
Scenery never consumes gameplay RNG or changes saved story/location state.
Hero-role actors remain immutable staging cues and resolve at presentation time
from the current `PlayerState`. Build the canonical descriptor with
`src/systems/heroVisuals.ts` and acquire cleanup-safe procedural textures through
`src/renderers/heroTextures.ts`; do not duplicate class, appearance, equipment
layer, fallback, or cache-key rules in Cutscene, Overworld, Battle, or Ending.
`EndingScene` and `DefeatScene` share `src/renderers/result.ts`; defeat receives
an exact runtime-only `PartyDefeatResult`, while the recovered player state is
autosaved before presentation.

The map hub is `src/data/map.ts`; terrain/types, chunks, cities, and dungeons
are split into dedicated modules. Dungeon trap definitions live in
`src/data/traps.ts`, mechanics in `src/systems/traps.ts`, and scene orchestration
in `src/managers/dungeonTraps.ts`.
Group templates live in `src/data/monsterGroups.ts`; reusable initiative,
formation, synergy, reward, and per-combatant rules live in
`src/systems/groupCombat.ts`.
That module also owns party-ready `BattleCombatantState`, stable actor IDs,
actor-ID initiative, ally/enemy targeting, monster party-target selection, and
battle resolution hooks.
`src/systems/battleActions.ts` is the Phaser-free action planner for player
input and ranked gambits: actor enumeration, target binding, validation,
immutable plans, per-actor action/bonus consumption, and one-action dispatch.
`executeValidatedBattleAction()` binds a generic `CombatActorState` to a party
combatant and reuses existing attack, spell, ability, item, defend, element,
status, MP, and inventory mechanics.
Consumables consume the acting source's inventory while applying HP/MP/cures
to a selected ally source; execution contexts must include all party action
sources. Equipment actions remain self-targeted.

`src/systems/animation.ts` is the Phaser-free presentation contract for actor
states, deterministic timing, stable-ID target mapping, once-only lifecycle,
and explicit family/frame texture metadata. `src/managers/actorAnimation.ts`
owns reusable Phaser poses and cleanup; battle/world directors consume resolved
state without changing mechanics. `src/renderers/actorTextures.ts` supports
optional family frames from #49 and a generic existing-texture fallback.
World bindings preserve renderer-owned movement coordinates and facing textures;
idle breathing uses scale, unbind removes idle tweens, and live reduced motion
settles pending presentation once. Pixel strike/spell/heal/guard impacts use
`systems/battleEffects.ts` geometry and `renderers/battleEffects.ts` ownership:
one Graphics/tween per actor, no more than eight active and no mechanics callbacks.

Battle monsters never fly or hover. `battleDepth.ts` places front/back contact
points inside the ground plane. Monster-frame metadata records the visible
foot edge, and grounded bindings keep every pose on that anchor while moving
the shadow horizontally. Use real bounds for effects and body-part cursors;
do not alter combat formation rules or grant flight from winged artwork.

The battle HUD uses `systems/battleHud.ts` for pure icon/resource/redaction
contracts and `renderers/battleHud.ts` for measured graphics/native semantics.
Keep six distinct command icons and hide their folio/hit targets during action
presentation and outside accepted controlled decisions. Keep the selected folio
visible during enemy selection, but disable its command inputs until cancel or
commit. Command-readiness waits use `data-battle-commands-enabled`, not visibility.
Small portrait icons
form the timeline; live portrait HP/MP cards can compact through preference v4.
Enemy HP appears only for an actively hovered/focused valid target when
`hpRevealed` allows it, never as permanent rows or hidden numeric nodes.
The brief action notice fades; J/Menu/north/touch LOG opens the same bounded
history, pausing a timed decision without consuming it. U/View/touch HUD toggles
vitals; never reuse H/L debug keys. Capture a target on pointer-down and confirm
its still-current request on release so touch can preview without spending.

Tutorial and Tips content lives in `src/data/tutorial.ts` as immutable steps,
semantic control actions, categories, and unlock requirements.
`src/systems/tutorial.ts` owns completion normalization and progression-aware
filtering. `src/managers/tutorial.ts` owns the Overworld overlay and renders prompts for
the active keyboard, pointer, gamepad, or touch source. New saves persist
`player.progression.tutorial.completed`; replay never resets it.

Progressive feature discovery is data-driven through
`src/data/featureDiscovery.ts` and `src/systems/featureDiscovery.ts`. Filter
menus, tabs, shortcuts, prompts, touch actions, and Codex/crafting/gathering
categories through the shared registry. Preserve always-safe Inventory, Map,
Equipment, Tips, Settings, and save/title controls, and never use discovery as
authority for gameplay state.
Keep touch availability contextual: MENU and TIPS appear only during safe
exploration. Spatial Battle and character-creation grids must follow their
visual rows and columns with all four directions, A/confirm, and B/cancel.

World Event content lives in `src/data/worldEvents.ts`, its deterministic
Phaser-free state machine in `src/systems/worldEvents.ts`, and accessible choice
presentation in `src/managers/worldEvents.ts`. Events short-circuit treasure,
exploration checks, and random encounters for their movement step, while
transitions, entrances, traps, interactions, and queued cutscenes retain
priority. Special event combats use normal Battle hooks and saves.

## Quests

- Put quest definitions, stage objectives, NPC IDs, rewards, and gated
  entrances in `src/data/quests.ts`.
- Put progression, normalization, idempotent rewards, NPC interaction
  resolution, journal entries, and entrance checks behind
  `src/systems/quests.ts`; `questState.ts` and `questDebug.ts` contain focused
  normalization and debug-only mutation helpers.
- Persist state only through `player.progression.quests`; use quest-system APIs
  instead of direct mutation.
- The shipped campaign is the seven-chapter Twelvefold Covenant across all 12
  cities and three keystones, with Ironbound Dispatch, Silk Against the Cold,
  and optional Hydra and Dragon objectives.
- Persist objective counters and claimed reward IDs. Batch group defeats with
  duplicate monster IDs intact so three matching combatants count as three.
- Downstream unlocks such as companions should call `isQuestCompleted()` and
  keep their own persistent state separate from quest reward bookkeeping.
- Cross-system outcomes use stable quest completion actions with
  `{ id, type, targetId }`. Replay them after load/mutations and make the
  consumer idempotent rather than adding duplicate quest state.
- Give every stage a stable camelCase `id`; downstream systems use
  `getQuestStageIndex()` or the debug-only `setQuestStageById()`, never display
  titles.
- Derive boss objectives from `defeatedBosses` so older saves can report
  already-completed objectives.
- Keep quest NPCs available at night and test every referenced NPC, boss,
  reward item, and entrance.
- Campaign completion remains derived from the main quest. Launch the epilogue
  after the final Elowen dialogue applies rewards, recover completed-but-unseen
  saves from Overworld creation, and keep replay presentation-only.
- Queue stable cutscene IDs and save before presentation. Completion or skip
  moves an ID from `pendingCutsceneIds` to `seenCutsceneIds`; reload resumes the
  first pending entry, while Chronicle replay changes neither collection.
- Detect newly satisfied cutscenes by comparing immutable before/after snapshots.
  Battle must capture its snapshot before recording the defeated boss. Sort
  simultaneous triggers by explicit numeric priority rather than discovery
  order.
- Map main-quest talk objectives through `QUEST_NPCS` and assert exact coverage
  of all 12 live city IDs; do not accept name-only references.
- Canyonwatch, Ashfall, and the Volcanic Forge are hard gates. Sandport and
  Heartlands Crypt remain open; other premature travel uses one-time soft
  danger warnings and capped encounter modifiers.

## Non-combat skill checks

Non-combat checks are split across:

- `src/data/skillChecks.ts`: NPC challenges, negotiation choices, and terrain
  event definitions
- `src/systems/skillChecks.ts`: pure d20 resolution, normalization, and helpers
- `src/managers/skillChecks.ts`: Overworld rewards, hazards, chest checks, and
  dialogue orchestration

## Adding monsters

Declare a canonical D&D `size` and optional stable `anatomy` from
`data/anatomy.ts`, plus data-owned `physicalProfile` where meaningful.
Humanoid forms and Large+ anatomical creatures use the shared HP/aiming
pipeline; oozes and incorporeal forms need no invented parts. Read
[`docs/physical-combat.md`](../../../docs/physical-combat.md).

1. Define the monster in the appropriate focused pool (`monsters.ts`,
   `nightMonsters.ts`, or `monsterVariants.ts`).
2. Use a camelCase ID and set a valid typed `family`, stats, rewards, drops,
   abilities, basic `physicalDamageType`, and `isBoss`.
3. For a palette/stat variant, set `variantOf` to a valid same-family monster,
   use a distinct color and ability set, and assign a positive
   `encounterWeight`.
4. Add an `affinity` and `elementalProfile` when the monster has a dominant
   element, resistances, weaknesses, or
   immunities.
5. Add `element` and `statusEffect` to monster abilities when applicable.
6. Ensure the definition is included in `ALL_MONSTERS`; debug spawning, Codex
   browsing, and ID lookup depend on the master list.
7. Reuse `getMonsterTextureKey()` and the family silhouette renderer rather than
   adding scene-local textures or tints.
8. Add encounter-pool, family, palette, texture-key, and data-integrity tests.

Use `getMonster(id)` for exact ID lookup and `findMonster(query)` for
case-insensitive ID/name lookup with partial matching.

## Adding monster groups

1. Add a 2-4 member template to `MONSTER_GROUP_TEMPLATES`.
2. Reference valid monster IDs and assign every member to `front` or `back`.
3. Keep `minPlayerLevel` high enough that total difficulty does not exceed
   `playerLevel * 3`.
4. Add biome/dungeon tags, encounter weight, and an optional synergy with a
   valid break threshold.
5. Add deterministic generation and data-integrity coverage.

Random groups start at level 2, cap at 50% of triggered encounters, and never
replace bosses or explicit debug monster spawns.

Codex family completion is derived from the current `CodexData.entries`; family
metadata, affinity, and sort/filter presentation are not save fields.

World knowledge definitions live in `src/data/codexKnowledge.ts`. Persist only
stable unlocked knowledge IDs in `CodexData`; derive category counts, source
hints, search results, sorting, and grouping from canonical entries. Emit
idempotent location, quest, cutscene, item, NPC, readable, or `worldEvent`
signals without letting Codex state control gameplay. `reputationMilestone`
is owned by the schema-v12 reputation system and must remain idempotent.

## World Events

- Filter immutable definitions by terrain, area, time, weather, level, quest
  state, boss state, prior outcomes, repeat limits, and cooldowns.
- Keep event chance independently capped at 8%; never feed it into or multiply
  the 15% random-encounter calculation.
- Persist the selected pending event before presenting choices or starting a
  special battle. Reload resumes the same choice or encounter.
- Apply skill outcomes through `rollSkillCheck()`, quest starts through
  `startQuestById()`, rewards through canonical item/XP helpers, and lore through
  `unlockCodexFromFutureSignal()`.
- Resolve stable outcome/reward IDs once, append at most 40 chronological
  records, and expose those records through Chronicle without revealing future
  choices.
- Alignment/reputation hooks are consumed by the centralized social mutation
  API with stable source IDs. World Event state never persists duplicate social
  scores or applied IDs.

## Alignment and reputation

- Keep canonical axes, faction IDs, reputation tiers, and thresholds in
  `src/data/reputation.ts`; reusable mechanics belong in
  `src/systems/reputation.ts`.
- New players begin exactly Chaotic Neutral (`lawChaos: -50`, `goodEvil: 0`).
- Persist only bounded scores, stable applied source IDs, and the bounded
  recent-cause history. Derive names, tiers, pricing, milestones, and ending
  variants.
- Apply social outcomes only for meaningful choices. Never reward routine
  movement, unavoidable combat, or farming.
- Return runtime-only `SocialAchievementHook` values for the achievement
  consumer; do not persist achievements inside the social system.

## Achievements

- Put immutable definitions and cosmetic titles in `src/data/achievements.ts`;
  put normalization, deterministic progress, reconciliation, stable event
  counters, debug exclusion, and title equip rules in
  `src/systems/achievements.ts`.
- Prefer reconciliation from authoritative quest, boss, Codex, exploration,
  trap, skill-check, event, social, party, and inventory state. Add persisted
  counters only for non-reconstructable event history such as battle wins,
  one-hit defeats, and explicit defeat count.
- Achievement state never controls gameplay authority. Titles are
  presentation-only and notices are queued for safe Overworld presentation.

## Fictional devotion

Optional devotion definitions live in `src/data/devotion.ts` and focused
content modules. `devotionState.ts` owns schema-v21 normalization and preserves
valid schema-v19/v20 feature-preview devotion;
`devotion.ts` owns independent bounded scores, canonical source idempotency,
affiliation and pure prerequisite queries. `devotionTemples.ts` validates live
approaches and reuses normal status/short-rest APIs; the devotion manager owns
measured pages, native accessible controls, semantic input and cleanup.
Confirmed changes reset score to 0 and remove only the temple blessing; exact
loss and permanently consumed sources must be explained before confirmation.
Legacy heroes stay unaffiliated, sources are consumed without historical point
guesses, and every choice can complete the campaign. Use original fictional
content only. See `docs/devotion.md`; do not implement prestige classes here.

## Adding spells, abilities, and equipment

- Body armor declares optional canonical `physicalResistances`; use
  `getArmorPhysicalProfile()` for old/custom/live equipped gear. Keep AC
  independent and route physical basic/ability monster damage through existing
  combat resolution and receipts. Pure elemental abilities/healing bypass it.
  Shared party wrappers resolve current armor rather than snapshots.

- Weapons declare `physicalDamageType`; resolve old/custom copies with
  `getWeaponPhysicalDamageType()` without changing their ownership metadata.
  Damaging physical abilities declare an explicit type or `"weapon"`.
  Pure elemental magic is not inferred to be weapon damage.
- Optional parts validate before rolls/resources and share existing monster HP
  and target-owned statuses. Reuse `BattleBodyTargetManager` for hero/manual
  companion presentation; whole-target/gambit defaults remain unchanged.

- Damage sources may declare an `Element` from `src/data/elements.ts`.
- Player abilities may apply `selfEffect` or `targetEffect` IDs defined by
  `src/systems/statusEffects.ts`.
- Monster abilities use `statusEffect` for effects applied to the player.
- Cure consumables declare matching cure data and must be wired through
  `useItem()` without consuming the item when no matching ailment exists.
- Ally-target consumables declare `targetType`; resolve it through
  `getItemTargetType()` so older inventory copies use canonical item metadata.
- Preserve action economy: normal actions end the player turn; bonus-action
  abilities and the first item use do not.

Combat calculation order is:

1. Roll and resolve the attack or save.
2. Apply active-status accuracy, disadvantage, AC, and damage modifiers.
3. Apply physical whole/part affinity for physical sources, then elemental
   immunity, weakness, or resistance to the modified damage. Local physical
   affinity replaces rather than stacks the whole affinity; immunity wins.
4. Apply damage and status effects.
5. Report discoveries and combat feedback.

Magic Missile remains auto-hit and does not roll disadvantage.

## Status effects

All definitions and lifecycle helpers live in
`src/systems/statusEffects.ts`. Do not duplicate status logic in data files or
scenes.

- Start of actor turn: tick damage, saving throws, and skip-turn decision.
- End of actor turn: decrement durations and expire effects.
- Apply or refresh through `applyStatusEffect()`.
- Normalize loaded effects through `normalizeActiveEffects()`.
- Clear player and monster effects when leaving Battle; durations are measured
  in combat turns, not overworld steps.

## Elements

Supported elements are Fire, Ice, Lightning, Poison, Necrotic, Radiant,
Thunder, Force, and Psychic.

- Immunity: zero damage
- Weakness: double damage
- Resistance: floor of half damage
- Neutral: unchanged

Record observed non-neutral interactions with `discoverElement()` so the Codex
can persist and display them.

## World features

- Cities may contain connected districts. Always use city chunk helpers rather
  than indexing `city.chunks` directly.
- Dungeons may contain multiple levels. Always use dungeon level and
  connection helpers.
- Dungeon trap layouts are derived from persisted `trapSeed`; never mutate
  dungeon maps or randomize layouts independently in scenes.
- Detected traps block movement until disarmed. Trap triggers must short-circuit
  the normal random-encounter check for that step.
- Physical trap damage declares its type and uses equipped armor resistance
  before the existing nonlethal cap; magic, MP, status and once-only state remain
  at the trap owner.
- Use `FogOfWar.exploredKey()` for exploration keys.
- Use `isWalkable()` and `ENCOUNTER_RATES`; do not hardcode terrain behavior.
- Nautical metadata lives in `src/data/nautical.ts`; state normalization,
  ownership, and mechanics live in the focused `nauticalState.ts`,
  `nauticalOwnership.ts`, and `nautical.ts` modules. Preserve all 90 legacy
  chunk IDs and use `s:zoneId,chunkX,chunkY,x,y` for sea fog.
- Merchant routes work before boat ownership. Free sailing requires a
  serviceable active boat, uses canonical Water eligibility, and runs hazards
  before World Events, gathering, and random sea encounters.

## Non-combat skill checks

- Checks use d20 + Dexterity, Intelligence, Wisdom, or Charisma modifier plus
  typed bonuses against a DC.
- Natural 1 and 20 are not automatic outcomes for ability checks.
- Persist fixed NPC, shop, chest, and treasure results in
  `player.progression.skillChecks`.
- Use stable NPC identities and shop type/coordinate keys rather than array
  indexes.
- Shop negotiation is one attempt per shop; successful discounts restore from
  the saved result.
- Exploration hazard damage is nonlethal and must clamp the player to at least
  1 HP.
- Test roll math, invalid inputs, stable data references, save normalization,
  reward bounds, and nonlethal damage deterministically.

## Scene changes

State-bearing transitions commonly pass:

```typescript
{
  player,
  defeatedBosses,
  codex,
  timeStep,
  weatherState,
  savedSpecialNpcs,
}
```

Battle also receives a `MonsterEncounter` and biome; Shop receives shop/city
context.
Defeat receives the full shared state plus encounter name/type and the exact
applied party defeat receipt. It must not recalculate or reapply penalties.
Future party systems pass accessor-backed `partyCombatants` plus runtime-only
`battleHooks`; do not persist those wrapper objects.
Keep target `init()` contracts and every caller synchronized.

The new-player tutorial opens only after pending opening cutscenes have drained.
`F1` and the Esc menu open the consultable Tips surface. Keep the external HTML
control rail collapsed by default and retain only contextual action prompts in
the game HUD.

Route camera fades and scene handoffs through
`src/managers/sceneTransition.ts`. Call `prepare()` when each scene creates,
wait for fade-complete events, and keep the duration-plus-grace watchdog as a
recovery path only. Restore the outgoing camera before queueing the next scene,
reject duplicate handoffs, and block state-changing Overworld input until the
queued start/restart is processed. Every Overworld restart must include a fresh
`savedSpecialNpcs` snapshot in the shared state payload.
Use the same guarded Battle exit cleanup for victory, flee, and defeat. Defeat
clears transient menus, input, effects, particles, and weather timers before
starting `DefeatScene`, which continues only to Overworld.
- Resolve an action before presenting it. Actor animation may read stable IDs,
  targets, hit/damage/healing, and outcome, but must not spend MP/items/actions,
  apply damage, report results, or control fade-complete scene handoffs.

## Companions and gambits

- Hero multiclass/prestige/epic actions share the validated planner and executor.
  Companions remain single-class and never own hero class progression or a
  serialized duplicate cycle/cap.
- Persistent party state lives at `player.party`; do not add a parallel scene
  payload or companion combat model.
- Stable companion IDs are `guardian`, `scout`, and `mystic`.
- Build runtime actors with `createPartyCombatant()` and
  `createBattleActionSource()`.
- Manual turns and ranked gambits both validate/execute through
  `battleActions.ts`; one bonus action may precede or follow one main action.
- Recruitment consumes replayable quest completion actions idempotently.
- Debug quest or companion recruitment must refresh live follower presentation
  immediately after replay.
- Active conscious companions may render as non-blocking followers, but only
  hero movement invokes trap, encounter, gate, and world-interaction logic.
- Keep party UI/followers/battle presentation in focused managers/renderers
  rather than growing the existing oversized scene/overlay files.

## Inventory presentation

- Build immutable views with `src/systems/inventory.ts`; every view entry keeps
  its original inventory index for actions and transfers.
- Never sort the owning inventory array or replace equipment object references.
- Keep sort/filter/search preferences in `2dnd_inventory_prefs`, outside the
  campaign save schema. Recent acquisition is reverse append order.
- Use semantic inventory actions for keyboard, pointer, gamepad, and touch
  controls. `T` remains mount control.
- Generate item visuals procedurally through `src/renderers/itemVisuals.ts`.

## Gathering

Gathering content lives in `src/data/gathering.ts`, deterministic node/table/
minigame logic in `src/systems/gathering.ts`, schema normalization in
`gatheringState.ts`, and accessible Phaser presentation in
`src/managers/gathering.ts`. Persist selected outcomes before play, use safe
location-derived nodes, route guarded finds through normal Battle hooks, and
keep material identity limited to stable `Item.material` recipe-input metadata.

## Tavern and festival games

Use the [minigames skill](../minigames/SKILL.md) and
[`docs/minigames.md`](../../../docs/minigames.md) for all three original
activities. Definitions and focused pure mechanics own exact seeded challenges,
fixed forecasts, capped local economy, permanent watermarks, finite claims, and
unknown recovery. The Overworld manager owns accessible controls/records,
runtime-only archery previews, semantic-context restoration, and cleanup.
Practice/debug never grant paid milestones or natural achievement credit;
history never authorizes payment and no consumer controls campaign quests.

## Crafting

Crafting recipes live in `src/data/crafting.ts`, atomic mechanics and discovery
in `src/systems/crafting.ts`, persistence normalization in `craftingState.ts`,
and accessible Overworld presentation in `src/managers/crafting.ts`. Validate
the selected actor inventory, protected/equipped restrictions, batch, gold,
station, output, and transaction ID before mutation. Equipment upgrades replace
exact equipped object links with canonical outputs. Never pull companion
materials implicitly, reroll a craft, duplicate material identity, or let
recipes/achievements control quests, Codex, access, or rewards.

## Validation

Use the Node.js version in `.nvmrc` for development/build/CI commands.
Electron's embedded Node.js remains controlled by Electron, not this tooling pin.

Production uses Phaser's supported modular no-physics entry, keeping Canvas/WebGL
and the sound API. Keep Phaser's unused sound manager disabled; `audioEngine`
owns all Web Audio contexts/cues. Keep entry-aware Rolldown chunks below the unchanged warning
limit; never preload the game graph on the showcase. Scenes inject the layout
audit into accessibility installation. Stable preferences/text/debug reports
must not rewrite DOM every frame; new/replaced/removed layout groups audit at the
next frame, preserving periodic dynamic checks and stale-callback cleanup.

```bash
npm run typecheck
npm test
npm run test:browser
npm run test:desktop
npm run build
npm run build:desktop
```

For UI changes, run the committed Playwright flow in headless Chromium. Never
launch visible native windows or control the developer's desktop; native gates
run on isolated CI/virtual displays. Keep
browser actions synchronized through debug-state transitions, and hold
frame-polled Phaser keys across frames rather than using instantaneous presses.
Build responsive UI from `src/systems/layout.ts`, register modal groups through
`createOverlayContainer()`, and assert the local `#layout-report` reports zero
unintended overlap or clipping at supported text scales.
Measure natural glyph/padding extents inside fixed text surfaces and nested
content too. Use `subscribeOverlayReflow()` for owned frame-boundary reflow,
preserve choices and scores, and prefer wrapping/paging to masking overflow.
The canvas-host ResizeObserver must read current Phaser parent bounds before FIT refresh.
Opening a menu must remove active achievement/Codex notices, not merely block
new ones. Reconcile Overworld notices after scene updates, retain unread
achievement IDs, defer Shop lore through the full return state, and reject
stale dismissal/fade callbacks. Use the shared measured notification renderer
without taking input focus or delaying mechanics.

## Common pitfalls

- Do not mutate shared monster, item, map, city, or dungeon definitions.
- Do not share HP, status, defend, discovery, or drop state between group
  combatants, including duplicate monsters.
- Do not introduce index-based turn entries or duplicate hero HP/effect state;
  use stable combatant IDs and `createHeroCombatant()`.
- Do not reimplement MP, inventory, target, formation, or action-economy checks
  in companion AI; use `validateBattleAction()`.
- Do not use stale Phaser 3 APIs or default imports; current code uses
  `import * as Phaser from "phaser"`.
- Do not create a second status or elemental calculation path.
- Do not omit unique dungeon pools or bosses from aggregate lookups.
- Do not use geometry masks for the Battle log; render the bounded visible
  message window.
- Do not add a persistent field without save normalization and tests.
- Do not reroll a failed trap detection; persist the `missed` state.
