/** Shown on the title screen's What's New page. Replace the whole entry for each release; only the latest is kept. */
export interface PatchNotes {
  readonly version: string;
  readonly title: string;
  readonly changes: readonly { readonly heading: string; readonly items: readonly string[] }[];
}

export const PATCH_NOTES: PatchNotes = {
  version: "2.0.0",
  title: "Living Cities and the Grand Coliseum",
  changes: [
    {
      heading: "New places",
      items: [
        "Seven new cities, from sunken Thalassar to the kindly dead of Gravenrest.",
        "Maze dungeons, puzzles to solve, street markets and buildings with several floors.",
      ],
    },
    {
      heading: "New challenges",
      items: [
        "Fight for cups and prizes at the Grand Coliseum.",
        "Escaping battle uses initiative, and running away again and again gets harder.",
      ],
    },
    {
      heading: "Look and feel",
      items: [
        "Exploration and battles now happen in a lit 3D world, with pixel heroes standing in it.",
        "Heroes, townsfolk and monsters are redrawn with twice the detail.",
        "Every spell, ability and monster move has its own animation, and the strongest take over the stage.",
        "The camera moves during talks and story scenes.",
        "New orchestral music: a written theme for every region, town, dungeon and battle.",
        "Controller shortcuts, button hints and vibration.",
      ],
    },
    {
      heading: "A fuller world",
      items: [
        "Furniture, chests, wells, stalls and towns on the world map are solid 3D objects.",
        "All land you can see counts as discovered, and the camera stops before a town's gate.",
        "Shops hang carved signs in their town's style, and a town's map shows its shops and homes.",
        "Menus, dialogs and dice are drawn at your screen's full sharpness.",
      ],
    },
    {
      heading: "Updates",
      items: ["The desktop game now downloads its own patches."],
    },
  ],
};
