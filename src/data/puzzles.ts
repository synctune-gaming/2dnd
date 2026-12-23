/** Environmental puzzles: authored elements, one solution, optional seals that open for good. */

export type PuzzleLocation =
  | { readonly type: "dungeon"; readonly dungeonId: string; readonly level: number }
  | { readonly type: "city"; readonly cityId: string; readonly chunkIndex: number };

export type PuzzleElementArt = "statue" | "lever" | "stone" | "plate" | "bell";

export interface PuzzleElement {
  readonly x: number;
  readonly y: number;
  readonly label: string;
}

/**
 * `sequence` elements must be used in the order of `solution`; `facing` elements are turned until each
 * points the way `solution` says (0 north, 1 east, 2 south, 3 west).
 */
export interface PuzzleDefinition {
  readonly id: string;
  readonly name: string;
  readonly location: PuzzleLocation;
  readonly kind: "sequence" | "facing";
  /** Step puzzles react to being walked on; every other element needs the action button. */
  readonly trigger: "interact" | "step";
  readonly art: PuzzleElementArt;
  readonly verb: string;
  readonly elements: readonly PuzzleElement[];
  readonly solution: readonly number[];
  readonly tablet: { readonly x: number; readonly y: number; readonly text: string };
  /** `inside` is the tile beyond the seal; the hero can always walk back out from there. */
  readonly seal?: { readonly x: number; readonly y: number; readonly inside: { readonly x: number; readonly y: number } };
  readonly solvedText: string;
  readonly resetText: string;
  readonly reward: { readonly gold: number; readonly itemId?: string };
}

export const FACING_NAMES = ["north", "east", "south", "west"] as const;

export const PUZZLES: readonly PuzzleDefinition[] = [
  {
    id: "briar_three_deer", name: "The Three Deer",
    location: { type: "dungeon", dungeonId: "briar_labyrinth", level: 1 },
    kind: "facing", trigger: "interact", art: "statue", verb: "Turn",
    elements: [
      { x: 3, y: 0, label: "Stag statue" },
      { x: 16, y: 0, label: "Hart statue" },
      { x: 4, y: 12, label: "Hind statue" },
    ],
    solution: [1, 3, 2],
    tablet: { x: 8, y: 2, text: "The stag greets the sunrise. The hart follows the sun to bed. The hind turns her back on the winter wind out of the north." },
    seal: { x: 9, y: 2, inside: { x: 9, y: 1 } },
    solvedText: "The briars unlace themselves from the alcove.",
    resetText: "The statue grinds round.",
    reward: { gold: 40 },
  },
  {
    id: "sunscar_sundial", name: "The Buried Sundial",
    location: { type: "dungeon", dungeonId: "sunscar_labyrinth", level: 1 },
    kind: "sequence", trigger: "interact", art: "lever", verb: "Pull",
    elements: [
      { x: 6, y: 0, label: "Dawn lever" },
      { x: 11, y: 0, label: "Noon lever" },
      { x: 8, y: 10, label: "Dusk lever" },
      { x: 15, y: 12, label: "Night lever" },
    ],
    solution: [2, 3, 0, 1],
    tablet: { x: 2, y: 8, text: "Our day does not begin with light. It begins when the light leaves, and it ends at its height." },
    seal: { x: 1, y: 6, inside: { x: 1, y: 5 } },
    solvedText: "Sand pours away and a stone slab sinks into the floor.",
    resetText: "The levers snap back with a dry rattle.",
    reward: { gold: 60 },
  },
  {
    id: "gloamveil_epitaphs", name: "Three Epitaphs",
    location: { type: "dungeon", dungeonId: "gloamveil_catacombs", level: 2 },
    kind: "sequence", trigger: "interact", art: "stone", verb: "Touch",
    elements: [
      { x: 7, y: 0, label: "Stone of the King" },
      { x: 10, y: 0, label: "Stone of the Candle" },
      { x: 13, y: 0, label: "Stone of the River" },
    ],
    solution: [1],
    tablet: { x: 4, y: 0, text: "I am tall when I am young and short when I am old, and a breath can end me. Lay your hand on my stone." },
    seal: { x: 2, y: 1, inside: { x: 1, y: 1 } },
    solvedText: "A wick lights itself, and the grate swings open.",
    resetText: "The stone is cold. Something behind the wall laughs politely.",
    reward: { gold: 70 },
  },
  {
    id: "stormspire_thunder_steps", name: "The Thunder Steps",
    location: { type: "dungeon", dungeonId: "stormspire_tower", level: 1 },
    kind: "sequence", trigger: "step", art: "plate", verb: "Step on",
    elements: [
      { x: 5, y: 4, label: "Cloud plate" },
      { x: 14, y: 4, label: "Flash plate" },
      { x: 5, y: 10, label: "Thunder plate" },
      { x: 14, y: 10, label: "Rain plate" },
    ],
    solution: [0, 1, 2, 3],
    tablet: { x: 9, y: 7, text: "First the cloud gathers in the north-west. Then the flash, straight across from it. Thunder answers below the cloud. The rain falls last." },
    seal: { x: 9, y: 12, inside: { x: 9, y: 13 } },
    solvedText: "The storm door unbolts. Stairs lead up.",
    resetText: "The plates hiss and rise again.",
    reward: { gold: 80 },
  },
  {
    id: "serenara_bells", name: "The Quay Bells",
    location: { type: "city", cityId: "serenara_city", chunkIndex: 1 },
    kind: "sequence", trigger: "interact", art: "bell", verb: "Ring",
    elements: [
      { x: 2, y: 14, label: "Baker's bell" },
      { x: 6, y: 14, label: "Night watch bell" },
      { x: 13, y: 14, label: "Fisher's bell" },
      { x: 17, y: 14, label: "Theatre bell" },
    ],
    solution: [2, 0, 3, 1],
    tablet: { x: 0, y: 4, text: "Serenara keeps time by its trades: the boats go out before the ovens are lit, the curtain rises once the bread is gone, and the watch walks home last of all." },
    solvedText: "Every bell on the lagoon answers. A boatman tosses you a purse for the tune.",
    resetText: "A sour note. Somebody shuts a window.",
    reward: { gold: 150, itemId: "moonstoneGem" },
  },
  {
    id: "thalassar_tide_choir", name: "The Tide Choir",
    location: { type: "city", cityId: "thalassar_city", chunkIndex: 0 },
    kind: "sequence", trigger: "interact", art: "statue", verb: "Touch",
    elements: [
      { x: 8, y: 7, label: "Statue holding a pearl" },
      { x: 11, y: 7, label: "Statue holding a net" },
      { x: 8, y: 8, label: "Statue holding a drowned crown" },
      { x: 11, y: 8, label: "Statue holding a shell" },
    ],
    solution: [2, 3, 1, 0],
    tablet: { x: 6, y: 0, text: "First our crown went under. Then we learned to hear the sea. Then we learned to eat from it. Last, we found it beautiful." },
    solvedText: "The four statues hum one long note, and the fountain gives up its offering.",
    resetText: "The hum breaks off. The statues wait.",
    reward: { gold: 180, itemId: "runicShard" },
  },
];

export function getPuzzle(id: string): PuzzleDefinition | undefined {
  return PUZZLES.find((puzzle) => puzzle.id === id);
}

export function getDungeonPuzzles(dungeonId: string, level: number): readonly PuzzleDefinition[] {
  return PUZZLES.filter(({ location }) =>
    location.type === "dungeon" && location.dungeonId === dungeonId && location.level === level);
}
