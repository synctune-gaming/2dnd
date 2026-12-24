# Procedural graphics and building exploration

[Documentation index](README.md) | [Architecture](architecture.md) |
[Gameplay](gameplay.md)

## Art pipeline

The game uses original integer-raster pixel art, generated locally without
external images, fonts, audio assets, or gameplay network requests.
`systems/pixelArt.ts` supplies bounded raster shapes, shaded volumes and
coordinate noise. `renderers/pixelTexture.ts` uploads those pixels with nearest
scaling. Presentation never consumes gameplay RNG.

Terrain plans in `systems/terrainArt.ts` resolve neighboring edges and stable
variants. Shorelines, paths, trees, mountains and masonry use textured,
irregular silhouettes rather than colored tile boxes. Connected fountain tiles
are painted as one transparent landmark. Building exteriors have pitched tiled
roofs, shaded facades, doors and windows.

Battle and Cutscene scenery share the integer scan conversion in `pixelArt.ts`
through `renderers/pixelScenery.ts`. Curves and diagonals use two-pixel raster
steps instead of smooth vector edges. Sky bands, ground grain and scenery
reuse the world's terrain palette. Battle retains its separate depth/weather
bands; Cutscene and Ending still use one static Graphics buffer, distinct
landmarks, bounded plans, and camera overscan.

Dungeon definitions declare a presentation-only `visualTheme`: crypt, ice,
forge or grotto. The existing map, level, trap and encounter owners remain
authoritative. The painter supplies the corresponding stone, frost or warm
mineral palette; explored wall torches provide bounded static lighting.

`systems/humanoidArt.ts` shares recognizable faces, hair, hands, clothing,
equipment and poses between heroes, companions and NPCs. Hero textures retain
the existing descriptor and lease registry. Companions share that descriptor
and equipment painter. Named city and story NPCs retain their canonical
palettes. Every monster family uses `systems/monsterArt.ts`, with distinct
anatomy, shaded contours, real idle/action/faint frames and richer boss forms.
Hydras retain five separately aimable heads; the part IDs, defenses and shared
HP rules do not change.

Figures and creatures are drawn on a `SculptSurface` (`systems/sculptArt.ts`):
shapes are given in drawing units, lit as rounded forms with hue-shifted tones
and a selective outline, then stored at twice the density or more.
`createPixelTexture` takes that density so sprite sizes, hit areas and scales
stay the same, and adds a `DENSE_FRAME` in real pixels for 3D billboards.
`humanoidHead.ts` and `humanoidGear.ts` paint faces, hair, headwear and held
equipment; `monsterBodies.ts` holds one anatomy per creature family. Party
members use the `side` facing in battle so they look at their enemies.

Actor directors switch explicit frames and own movement, reactions, trails and
cleanup. Blade arcs, arrows, elemental spell travel and healing effects consume
resolved scalar outcomes only. Reduced motion removes travel and settles poses
immediately; animation never spends resources or decides an outcome.

Every battle monster stays on the ground, including winged, spectral and boss
forms. Formation rows choose contact points inside the battlefield ground
plane, not above its horizon. Per-frame visible foot anchors exclude transparent
texture padding. Idle breathing, attacks, casting, reactions and fainting keep
that anchor planted; horizontal motion carries the contact shadow with it.
Body targeting and effects use actual sprite bounds rather than assuming a
center-origin sprite.

## The 3D world behind the pixels

Exploration and battles are drawn as pixel-art figures inside a real 3D scene:
perspective camera, sunlight and lamps, haze, shadows, glow and a shallow depth
of field. Everything is still painted by the game itself; no models or images
are loaded. The code lives in `renderers/depth/`.

- `depthWorld.ts` owns one Phaser `World3D` per scene. It is rendered to an image
  behind the interface and only drawn again when something in it changed.
- `worldTiles.ts` turns the painted map tiles into ground, water, banks, walls,
  peaks, trees and houses (`house.ts`). Walls with open floor behind them are cut
  low, and a house or tree that covers the hero turns see-through.
- `worldMirror.ts` keeps one 3D stand-in per live map sprite. The flat sprites
  remain the only game objects that managers, tweens and tests know; they are
  hidden from the main camera and copied before each frame. Set
  `depthLift` data (in pixels) on a sprite that is drawn above the ground, such
  as a rider, and `worldSprite` on a map sprite above depth 15.
- `propMesh.ts` draws solid objects. Their shapes come from
  `systems/propModels.ts` (furniture, street objects, chests, gates, puzzles,
  boats) and `systems/worldCityModels.ts` (the towns on the world map), built
  with `systems/modelBuilder.ts` as one colored mesh per object. A new object
  needs a recipe there and an entry in `getPropModelKey` or
  `getTerrainModelKey`. People, animals and monsters stay painted figures.
- `systems/worldShot.ts` holds the lens for each kind of place, how close it may
  aim to the map edge, and which tiles it shows. `FogOfWar.revealView()` marks
  those tiles as discovered, so nothing on screen is left unexplored.
- `worldView.ts` owns the camera, light, sign positions and clicks. Clicks are
  matched against the figures on screen, then sent to the flat sprite.
- `battleStage.ts` builds a set per biome, enclosed hall or city street. The
  fighters stay in screen space, so formations and hit effects do not change.
- `systems/sceneLight.ts` decides sun, shade, haze and lamps for each hour and
  weather. `systems/standingArt.ts` and `systems/houseArt.ts` paint the surfaces.

There are two quality levels. The full one adds shadows, glow, depth of field and
denser plants. Machines that render without a graphics card get the light one:
the explored world is drawn at half size, less often when drawing is slow, and the
vignette and blurred framing are left out, because every layer of pixels there
costs processor time. A battle stage is drawn once, so it stays sharp. On
a local dev server, `game.html?depth=full` or `?depth=lite` forces a level. Where
WebGL is missing the game falls back to the flat map and painted battle backdrop.
Reduced motion stops the water, the drifting light and the camera glide.

## Sharp text and menus

The game keeps its 640x528 layout, but the canvas has up to three real pixels per
layout pixel (`systems/displayDensity.ts`, `renderers/sharpDisplay.ts`), chosen
from the size shown on screen. Text and vector shapes use all of them. Draw every
box with `paintPanel` and every gauge with `paintBar` from `utils/ui.ts`; both
follow high contrast. Text with a `backgroundColor` gets a rounded plate from
`renderers/textPlates.ts`. Interface icons and portraits go through
`createSmoothTexture`, which rounds their pixel steps. The light quality level
stays at one pixel per layout pixel.

## World city cartography

Every mainland city, Tidehaven and the eligible Starfall Atoll has a distinct
procedural landmark in `data/worldCityArt.ts`. The pure painter in
`systems/worldCityArt.ts` uses three- or four-column, two- or three-row
silhouettes: willow cottages, iron ramparts, harbor sails, snow longhouses,
root platforms, canyon bridges, marsh stilts, orchards, furnaces, oasis domes,
beacons, causeways, a lighthouse and an observatory.

`renderers/worldCities.ts` shares those textures between exploration and both
atlas zoom levels. It draws only explored footprint cells after the canonical
gate is explored. Movement reveals use the same path as initial rendering.
Existing town and secret-island label IDs remain stable for discovery inspection.
These are cartographic extents, not extra entrances or building collision:
the existing gate tile, route, quest barrier, walkability and boat/dock checks
remain authoritative. Starfall keeps its ordinary Water terrain and does not
appear without validated NG+ authority, even after a debug world reveal.

The atlas uses the terrain art palette, a measured header/legend and a
Phaser 4 WebGL mask filter, with the supported geometry mask on Canvas.
Panned map content is intentionally clipped; chrome and detail labels remain
measured and auditable. Region hit areas are clipped to the map viewport, so
hidden portions cannot intercept a control. Drag and click are distinguished
on release. Preference reflow preserves zoom, pan and the selected region;
closing the atlas releases its mask, reflow subscription and owned listeners.

## Battle HUD

Attack, Defend, Abilities, Spells, Items and Flee have separate procedural
pixel-art icons: sword, shield, fist, spellbook, potion and fleeing boot.
Selection borders and unavailable markers are separate from those icons, so
their identity never depends on selection. A quiet bottom-left command folio
appears only for an accepted hero decision. Commands and their native hit
targets disappear during action presentation, enemy/gambit turns and blocking
history views. Selecting Attack keeps the folio and selected command visible
until an enemy is confirmed. Its command hit targets and native buttons remain
disabled while choosing that target; cancelling restores the same selection.
Manual companion choices follow the same accepted-decision input gate.

Hero and companion HP/MP share live procedural portraits in a right-hand stack:
green health, blue mana, explicit values and native labeled meters. **U**, the
visible Compact/Expand control, the controller View button, or the touch HUD
control switches to a small portrait-and-gauge row. Preference v4 stores only
that display choice under `2dnd_preferences`; campaigns are untouched.
Companion scene actors and portraits reuse the same hero descriptor and leased
frames, including owned gear. Both layouts retain supported text scales,
high contrast, current resources and cleanup ownership.

There is no permanent enemy vitals dashboard. A health tooltip appears over
an actively targeted monster only while it is hovered or equivalently focused,
and only when `GroupCombatant.hpRevealed` authorizes its HP. Moving away,
cancelling targeting, action presentation and defeat remove the tooltip and
its native meter. Unknown HP has no placeholder or hidden value. Manual
companion target rows never print enemy HP directly.

The initiative timeline is a thin brass thread of small canonical actor icons,
not a text table. Its current portrait has a larger rim and an arrow; duplicate
monsters keep their letters, and hover/native labels retain full names.
Killed monsters and KO party actors disappear immediately; remaining surprise
turns use the actual ambush queue. It is a read-only projection of stable
combatant IDs, never a second initiative scheduler. It does not expose
initiative totals/modifiers, consume RNG, advance a turn or persist state.

The latest action appears briefly in a light scene-local receipt, then fades.
Reduced motion keeps it static before removal. Dice arithmetic remains in the
same bounded Battle history rather than becoming another permanent caption.
**J**, the Log control, controller Menu/north button, or touch LOG opens the
full history; arrows, wheel or triggers scroll it. Closing it restores the
decision without confirming an action. Reading history pauses a timed budget;
ordinary action notices do not. Handoff, blur and shutdown clear transient
feedback, and no history survives the battle.

## Battle staging and hit feedback

`getBattleFormation` in `renderers/battleDepth.ts` places monsters on the
ground band by their `MonsterSize` (tiny 0.85x up to gargantuan 1.8x; bosses at
least 1.6x). Rows shrink together rather than overlap, back rows sit higher with
a small perspective scale, and the stage keeps clear of the companion vitals
stack. `getBattlePartyPlacement` stands the hero and up to three companions on
the left side of the same ground band with foot-anchored origins and contact
shadows.

Melee attacks dash toward the target: `getMeleeAttackOffset` winds up, closes
the measured gap between sprite bounds, holds at contact and returns. Reactions
start at contact. `describeBattleCue` turns a resolved outcome into a pop-up
number with an optional caption (CRITICAL!, WEAK!, RESIST, IMMUNE). Cues stack
per actor, a brief white hit flash marks damage, and crits or heavy hits on the
party shake the camera. Reduced motion shows cues statically and skips flash and
shake; high contrast skips the flash.

### One animation per move

`systems/actionEffects.ts` gives every spell, class ability, monster ability,
weapon type and creature family its own recipe: how it travels, what lands (up
to two layers), palette, piece count and power. `systems/effectMotifs.ts` draws
those motifs through a small `EffectBrush`, from coordinates and time only, so
gameplay dice are never touched. `renderers/actionEffects.ts` plays a recipe on
two Graphics objects with one tween: gathering light, flight, impact. Physical
abilities set `lunge`, so the actor runs in and hits on the melee contact frame.

Power 1 and 2 are quick. Power 3 and 4 also show the move's name, slowly dim the
stage, throw pixel confetti and shake the camera; no move lasts two seconds.
Damage numbers, reactions and fainting wait for contact. High contrast draws in
white and black without dimming, and reduced motion skips effects entirely.

A new move needs a recipe: `tests/actionEffects.test.ts` fails when a move has
none, or when two moves would look the same.

## Dialogue portraits

Every dialogue step names a staged `speakerActorId`. Portraits resolve that
stable actor, not a display-name match. The speaking character and listening
hero receive separate framed busts with explicit Speaking/Listening labels.
Hero portraits use the same live descriptor as the stage, including cosmetics
and equipment; named NPCs use their canonical city palette through
`npcVisuals.ts` and the shared `npcArt.ts` painter. Boss portraits retain their
actual monster-family art.

`renderers/cutsceneDialogue.ts` owns the shared Cutscene/Ending dialogue layout,
native announcement, portrait texture leases and preference reflow. Text wraps
at its supported size, and the panel grows from measured copy and captions.
Stage actors move above that measured panel. Reset, replay, step replacement
and shutdown release the previous portraits without changing quests, rewards,
seen/pending IDs or character ownership.

Dialogue text types in through `managers/typewriterText.ts`, paced by
`systems/typewriter.ts` with short pauses after sentences, clauses and line
breaks. The first confirm press completes the line; the next advances. Reduced
motion shows the whole line at once. City NPC, quest and special-NPC lines share
one talk box in `managers/dialogue.ts` with a nameplate, the speaker's live
sprite as a portrait and a blinking advance marker. Ambient lines close after a
reading time based on word count, and walking away dismisses them.

## Buildings and rewards

Libraries, guesthouses and shops with separate rooms have blocked street
footprints and real door connections in `CityChunk.buildings`. Shops occupy
three-by-two tiles; libraries and guesthouses occupy three or four by three.
Boarded residences are scenery only: they have neither a connection nor an
invisible interaction target. Existing shop identities and street district
indexes remain stable. Old saves standing on a new facade recover to the
district spawn.
Facades sit below actors while roofs stay above them, keeping the hero visible
when standing in a doorway. Both static graphics layers are owned and released
by the map renderer.
Initial rendering and every movement reveal share `citySurface.ts` and
`getOrCreateCityTerrainTexture()`: facade footprints retain bare biome ground,
furniture retains wooden floors and wall decorations retain masonry. Movement
cannot restore the obsolete miniature house tiles behind a full-size facade.

Every explored shop, inn and library has a carved wooden sign: crossed swords, a
shield, a potion, a sack, a bed, a bank, a horseshoe, a boat or a book. It hangs
over the door, stands on a stall's awning, or has its own post where there is no
building. `systems/citySigns.ts` gives each building tradition its own board,
wood, fittings and trim, such as round shields in the arena town or snow-capped
gables in the north, and each town keeps one paint color. The pictures live in
`systems/cityEmblems.ts` as flat convex shapes, which the 3D sign, the flat map
and the town map all draw. Signs are scenery, not entrances or interaction
targets. The town map has a text description that lists services by category,
name and location.

Use the existing interact control on a building door to enter its room.
Move around counters, stock shelves, reading tables, beds and hearths. Interact
with the clerk across the counter or from beside them to trade or request an
inn rest. Primary merchants retain their canonical appearance, district clerks
have stable palettes, and resting never removes the innkeeper. Doorways and
clerks share `systems/cityServices.ts` hours: all non-inn services, including
shipwright repairs and upgrades, close during Night and reopen at Dawn. A
visitor already indoors may still leave.

Sacks, pantries and books can be searched or read without floating plus signs,
hand-cursor hints, automatic Search/Read prompts or minimap loot markers.
Existing story guidance remains; ordinary supplies and optional study are
discoveries rather than highlighted objectives. Pointer, touch and the gamepad
cursor still activate the same guarded interactions. Supplies are explicitly
offered rather than treated as theft.
Windows, framed pictures, candle stands, chairs, barrels, woven rugs and table
settings complement the shelves, beds and hearths. Decoration never adds
repeatable rewards or blocks the established counter, book or exit approaches.
Independent walk-through street floors can be entered and exited from any
walkable edge, with a woven rug in each connected area. Rugs are
presentation-only and change neither tiles nor collision.

`data/cityInteriors.ts` appends immutable rooms after the existing city
districts. It never renumbers street districts, changes an island's dock, or
adds a new persisted position field. Room doors reuse city connections and
the existing full-state Overworld restart. Furniture footprints determine both
collision and interaction distance; their scaled bounds also register with
the layout audit.

Offered coins and canonical herbs have fixed, small, once-per-campaign rewards.
The existing `collectedTreasures` ledger stores stable furnishing IDs.
`claimCityInteriorProp()` checks the live room, adjacency, pending activities
and canonical reward before mutation. It saves before feedback, and restores
gold, inventory, knowledge and the exact affected arrays if persistence fails.
Existing equipment links are not replaced.

Library journals unlock Codex history. Three manuscripts can teach modest
extra base spells to explicitly listed caster classes at owned rank four
with the declared permanent casting score of at least 13. These are study
sources, not legacy exceptions or prestige grants. The normalizer recognizes
only canonical study tokens and qualifying owned base ranks; path-only spells
are never granted. NG+ carries the permanent `study:<id>` tokens and learned
knowledge while resetting ordinary room supplies with the world.

Street districts retain the legacy fog keys. Building rooms are fully visible
from their immutable layout and do not add hundreds of redundant saved fog
entries. Wilderness and dungeon exploration remain incremental. Corrupt
out-of-range city indexes recover to the last street district, not an
arbitrary appended room.

Indoor shops retain their original street identity for negotiations and recipe
discovery. Inns, banks, stables, opening hours and Tidehaven shipwright services
continue through their original owners. The city map lists street districts
and the current building, without adding shortcuts into unvisited rooms.

## City streets and ambience

`systems/cityArt.ts` turns each city's biome into repeated building rules.
Temperate towns use cobbles, timber-framed plaster and brick courtyards; woodland
towns use mossy flagstones and log walls; desert towns use sandstone, adobe and
terracotta; frost towns use frosted flagstones, stone walls and snow-capped
slate; marsh and ash towns use dark boardwalks and basalt. Streets get a raised
curb only where they meet open ground. Walk-through yards around buildings draw
as courtyards or porches (`context: "street"` in the terrain art key), while
room floors keep their wooden planks. Roofs, doors and window flowers vary by
the building's stable ID, so a district never repeats one house. Enterable
buildings show a door lantern; chimneys smoke.

Market blocks, shrines and windmills render as one landmark sprite above bare
ground (`renderCityLandmarks`), never as miniature world-map houses. Their
blocked tiles are unchanged. City wall tiles facing the street show battlements.
Building facades and roofs are baked into tinted sprites, so they darken with the
day/night tint; lit windows and lanterns sit on an untinted layer and glow at
Dusk and Night.

Seven cities add a theme on top of their biome (`CityData.theme`). `systems/cityThemes.ts`
sets the ground, wall color, light and airborne motes, and `cityArt.ts` adds the
paving and architecture, including domes, turf mounds and flat parapets. Themed
canals get stone quays. Gondolas, mine carts, gravestones, coral, gas lamps and
braziers are ordinary terrains. Frost cities keep fire braziers and fishing
holes in the ice where other cities have wells.

Depth comes from four rules. Buildings show one row of windows per floor and
throw a shadow to the side. Tall street props are drawn above their tile and
sorted against the hero by row. Buildings of several floors split into a base
and an upper part (`renderers/cityDepth.ts`); the upper part turns translucent
when the hero walks behind it. Roofs shift by up to three pixels as the hero
moves, except under reduced motion.

`renderers/ambience.ts` owns every ambient object and tween: chimney smoke,
windmill sails, footstep puffs (dust, snow or water by terrain) and biome life
planned by `systems/ambientLife.ts`. Life is deterministic per location, period
and weather, capped at 14 objects, placed only on explored tiles and never
blocks, saves or consumes gameplay RNG: butterflies, leaves, dust and water
glints by day, fireflies at dusk and night, snow motes and embers in their
biomes, and an occasional bird shadow. Rain or storms clear the sky. Reduced
motion removes animated life immediately and nothing respawns until it is off.

## Exploration HUD and trade menus

The exploration HUD includes a square, north-up local minimap that fills its
frame. It follows the hero, stops at the edge of the map, moves away from the
upper-right corner when needed, and marks known doors, stairs and landmarks, not
ordinary loot or optional books. Fogged terrain
and markers are absent from its output. Its accessible description exposes the same known information
without announcing every movement step. Menus and dialogue hide the minimap.

Towns have no minimap. The map screen there (`renderers/townMap.ts`, planned by
`systems/townMap.ts`) draws the whole street with its roofs, pins, exits, a key
and buttons for the other districts. In a room it shows the street outside, with
the hero at that building's door.

A party card takes the top corner the minimap leaves free. It lists the hero and
active companions with level, HP (green, amber when wounded, red when critical)
and MP bars, plus gold and the time of day. It fades when the hero walks under
it, follows the same visibility rule as the minimap, and exposes a matching
accessible summary. Several feature unlocks at once collapse into one short
"New features" list.

Trade menus measure their title, balance, controls, equipment summary and
feedback. Item lists render only whole visible rows without geometry masks.
Arrow keys and the mouse wheel page the list; Enter activates the selected
available row, and Info or `I` opens a paged description. Equipment details page
with their visible control or Tab. Escape closes item details or confirmations
before leaving the shop. These views preserve inventory indexes and the
existing buy/sell, price, protection and action owners.
Negotiate, sale confirmations and item details stay open after their opening
click or tap. Blank panel space does not dismiss a confirmation. Release-based
controls require a matching press on that same live control, so opening,
closing or replacing a menu cannot trigger a control beneath it. Blur and
visibility loss cancel a held choice without spending the negotiation attempt.
Shop keyboard confirms also require a fresh accepted press; holding Enter
through a dialog cancellation cannot buy an item underneath it.

Dice keep the exact resolved receipt hidden while tumbling. Numbers, selected
die markers, detailed roll feedback, announcements and outcome cues reveal
after the throw stops or is skipped. Instant and reduced motion reveal
immediately. Mechanics do not wait for the presentation; see
[Dice presentation](dice-presentation.md).

## Menus and character customization

Menus use a shared dark blue-green folio palette, translucent panels, restrained
warm borders and visible selection ribbons. `systems/uiTheme.ts` resolves serif
Palatino/Georgia headings and Trebuchet/Lucida body text before measurement;
tabular scores use the system monospace stack. Fonts are local system fallbacks,
not downloaded assets. Native name/search/slot dialogs use the matching CSS
tokens in `game.html`. Their 20/16/13-pixel heading/input/hint hierarchy is
separate from the deliberately compact debug and application-header utility text.
`menuIcons.ts` generates original two-tone symbols rather than platform emoji.
The Adventure menu follows its actual two-column grid with all four directions,
including the last partial row; hidden features create no empty action or icon.

Appearance has four categories: **Hair & skin**, **Features**, **Clothing** and
**Details**. Tab or the visible category controls switch pages; up/down chooses
a row and left/right cycles its named choices. Pointer/touch and the gamepad
cursor use the same arrows. The live portrait can turn front, side or back.
Nine hairstyles, nine skin tones, twelve hair colors, eye color, facial hair,
body build, outfit/trouser/trim colors, accessories and optional class headwear
are cosmetic only. Equipment remains visibly layered over clothing.

`systems/appearance.ts` owns choices, creation defaults and unknown
normalization; `heroVisuals.ts` includes every visible override in the shared
descriptor/cache key. Creation leases the same textures as gameplay scenes and
releases them after destroying its sprites. Reflow never randomizes or resets
choices. Schema v28 carries the added optional overrides without changing
legacy appearance, class ranks, stats, equipment or campaign ownership.

## Camera

`systems/cameraShots.ts` plans every camera move as pure data. Cutscenes travel
in on their first shot, lean toward whoever is speaking, and drift slowly while a
line is read; an authored `camera` cue always wins and holds still once it
arrives. `renderers/cutscene.ts` moves
a rig around the stage, so shakes and camera moves do not fight.

While exploring, the 3D camera follows the hero and stops short of the map edge.

`managers/dialogueCamera.ts` frames exploration dialogue. In the 3D world it
moves the lens itself. On the flat map it zooms the main
camera toward the hero and the nearest character, and swaps the lean on each
page. A second camera draws everything at depth 18 and above at normal size, and
exists only while the map is away from its resting frame. Reduced motion skips
both kinds of movement.
