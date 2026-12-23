# Puzzles and coliseum

## Puzzles

A few places hold one authored puzzle each. `data/puzzles.ts` owns the elements,
the answer, the tablet with the clue and the reward.

| Puzzle | Place | How it works |
| --- | --- | --- |
| The Three Deer | Briar Labyrinth, level 2 | Turn three statues to face the right way |
| The Buried Sundial | Sunscar Labyrinth, level 2 | Pull four levers in order |
| Three Epitaphs | Gloamveil Catacombs, level 3 | Touch the stone that answers a riddle |
| The Thunder Steps | Stormspire Tower, floor 2 | Walk over four plates in order |
| The Quay Bells | Serenara, Lagoon Market | Ring four bells in order |
| The Tide Choir | Thalassar, main square | Touch four statues in order |

Stand beside an element and press the action button. The location line names the
element, and the tablet holds the clue. A wrong step resets a sequence; repeating
a step already taken does nothing. Every puzzle pays once.

Dungeon puzzles open a seal. A closed seal blocks entry but never exit, so a
reset or damaged save cannot shut the hero inside. Stormspire's seal guards the
stairs to its last floor; the other three guard a chest.

Rules live in `systems/puzzles.ts`, interaction in `managers/puzzles.ts` and
sprites in `renderers/puzzles.ts`. Random traps never spawn on plates or seals.
To add a puzzle, add one entry to `PUZZLES`: `tests/puzzles.test.ts` checks that
it can be reached and solved, and that no tile offers two targets.

## Grand Coliseum

Colossea's arena district has a gate where the hero can enter a cup. Each cup is
nine fights against groups, then the league's champion. Winning a cup opens the
next league.

| Cup | Suggested level | Entry | First prize |
| --- | --- | --- | --- |
| Bronze | 4 | 20g | 200g, Runic Shard |
| Silver | 7 | 50g | 500g, Gladiator's Harness |
| Gold | 10 | 100g | 1000g, Moonstone Gem |
| Platinum | 13 | 200g | 2000g, Champion's Bulwark |
| Champion's | 16 | 400g | 4000g, Laurel Blade |
| Eternal | 17 and up | 500g | 3000g + 250g per tier, Runic Shard |

The Eternal Cup opens after the Champion's Cup. Each win raises its tier, which
adds enemy health, attack and armor, up to tier 99.

- Every round pays a purse. Between rounds the party recovers 25% of its HP and
  MP, and the hero chooses to fight on or withdraw.
- Withdrawing keeps the purses. Losing follows the normal defeat rules. Both end
  the run, and the entry fee is not returned.
- Nobody can flee an arena fight.
- Repeating a named cup pays a quarter of its gold and no trophy.
- The gate closes at night for new entries. A run already started can continue.
- The run is saved between rounds, and a round always has the same opponents.

Arena fights are exhibitions (`MonsterEncounter.exhibition`). They give
experience, but no codex entry, quest progress, monster drop, story scene or
boss record, so beating the arena's dragon leaves the real one alive.

`data/coliseum.ts` holds the cups, `systems/coliseum.ts` the rules, and
`managers/coliseum.ts` the menus. World Events and the coliseum share
`managers/choicePanel.ts`.
