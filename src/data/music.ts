import type { MusicProfile, MusicTheme } from "./musicTypes";

/** Scores for regions, battles and story moments; towns and dungeons have their own files. */
export const BIOME_PROFILES: Readonly<Record<string, MusicProfile>> = {
  Rolling: {
    key: 74, mode: "major", meter: "4/4", bpm: 92,
    theme: "5,q. 1e 2q 3 | 5h 3 | 4q. 3e 2q 1 | 2h. 5,q | 5,q. 1e 2q 3 | 5h 1' | 6q. 5e 4q 2 | 1h. 0q",
    harmony: "1 | 3 | 4 | 5 | 1 | 6 | 2+5 | 1",
    bridge: "6h 5q 4 | 5h 3 | 4h 3q 2 | 5h. 0q", bridgeHarmony: "4 | 1 | 2 | 5",
    lead: "flute", partner: "violin", pad: "strings", figure: "harp", bass: "lowStrings",
    accompaniment: "arpeggio", bassStyle: "walk", percussion: "folk", hall: 0.3,
  },
  Woodland: {
    key: 67, mode: "major", meter: "6/8", bpm: 126,
    theme: "5,e 1 2 3q 5e | 4e 3 2 1q. | 2e 3 4 5q 3e | 2q. 5,q. | 5,e 1 2 3q 5e | 6e 5 4 3q. | 4e 3 2 2q 3e | 1h.",
    harmony: "1 | 4 | 5 | 5 | 1 | 4+1 | 2+5 | 1",
    bridge: "6e 5 6 1'q 6e | 5e 4 3 5q. | 4e 3 4 6q 4e | 2h.", bridgeHarmony: "4 | 1 | 2 | 5",
    lead: "oboe", partner: "flute", pad: "strings", figure: "lute", bass: "pizzicato",
    accompaniment: "strum", bassStyle: "walk", percussion: "folk", hall: 0.28,
  },
  Highland: {
    key: 65, mode: "major", meter: "3/4", bpm: 100,
    theme: "1q 5, 1 | 3h 2q | 1q 3 5 | 2h. | 5q 3 5 | 6h 5q | 4q 3 2 | 1h.",
    harmony: "1 | 3 | 6 | 5 | 1 | 4 | 5 | 1",
    bridge: "6h 1'q | 7h 5q | 6h 4q | 5h.", bridgeHarmony: "4 | 3 | 2 | 5",
    lead: "horn", partner: "violin", pad: "strings", figure: "harp", bass: "lowStrings",
    accompaniment: "arpeggio", bassStyle: "hold", percussion: "none", hall: 0.42,
  },
  Frozen: {
    key: 71, mode: "minor", meter: "4/4", bpm: 66,
    theme: "5h. 4q | 3h. 2q | 1h 2q 3 | 2w | 5h. 4q | 3h 6 | 5q. 4e 4q 2 | 1w",
    harmony: "1 | 6 | 4 | 5 | 1 | 6 | 3+7 | 1",
    bridge: "1'h 7 | 5h. 3q | 4h 6 | 5w", bridgeHarmony: "6 | 3 | 4 | 5",
    lead: "celesta", partner: "flute", pad: "glass", figure: "harp", bass: "lowStrings",
    accompaniment: "sparse", bassStyle: "hold", percussion: "none", hall: 0.5,
  },
  Murky: {
    key: 58, mode: "phrygian", meter: "4/4", bpm: 62,
    theme: "1q. 2e 1h | 5,h 1 | 1q. 2e 4q 3 | 2w | 1q. 2e 1h | 3q 4 5h | 4q 3 2q. 1e | 1w",
    harmony: "1 | 1 | 4 | 2 | 1 | 3 | 2 | 1",
    bridge: "6h 5q 4 | 5h. 3q | 4q 5 4 3 | 2h. 0q", bridgeHarmony: "4 | 1 | 7 | 2",
    lead: "clarinet", partner: "cello", pad: "choir", figure: "marimba", bass: "lowStrings",
    accompaniment: "sparse", bassStyle: "hold", percussion: "ritual", hall: 0.42,
  },
  Ancient: {
    key: 69, mode: "dorian", meter: "3/4", bpm: 84,
    theme: "1q 5 4 | 5h 3q | 4q 3 2 | 2h. | 1q 5 6 | 7h 5q | 6q 4 2 | 1h.",
    harmony: "1 | 3 | 7 | 5 | 1 | 3 | 4 | 1",
    bridge: "1'h 7q | 6h 5q | 4q 5 6 | 5h.", bridgeHarmony: "1 | 4 | 7 | 5",
    lead: "flute", partner: "cello", pad: "choir", figure: "harp", bass: "lowStrings",
    accompaniment: "arpeggio", bassStyle: "hold", percussion: "ritual", hall: 0.45,
  },
  Scorched: {
    key: 64, mode: "minor", meter: "4/4", bpm: 100,
    theme: "1q. 1e 3q 2 | 1h 5, | 6,q. 1e 3q 4 | 5q. 4e 2h | 1q. 1e 3q 4 | 5h 3 | 6q 5 4 2 | 1w",
    harmony: "1 | 1 | 6 | 5 | 1 | 3 | 4+7 | 1",
    bridge: "6q. 6e 5h | 4q. 4e 3h | 2q 3 4 6 | 5h. 0q", bridgeHarmony: "6+3 | 4+1 | 7 | 5M",
    lead: "horn", partner: "cello", pad: "strings", figure: "spiccato", bass: "lowStrings",
    accompaniment: "pulse", bassStyle: "walk", percussion: "ritual", hall: 0.36,
  },
  Rocky: {
    key: 67, mode: "minor", meter: "4/4", bpm: 88,
    theme: "5,q 1 2 3 | 5q. 4e 3h | 4q 3 2 1 | 2h. 0q | 5,q 1 2 3 | 5h 7 | 6q 4 2 #7, | 1w",
    harmony: "1 | 3 | 4 | 5M | 1 | 3 | 4+5M | 1",
    bridge: "1'h 7q 6 | 5h. 3q | 6h 5q 4 | 5w", bridgeHarmony: "6 | 3 | 4 | 5M",
    lead: "oboe", partner: "horn", pad: "strings", figure: "lute", bass: "lowStrings",
    accompaniment: "arpeggio", bassStyle: "walk", percussion: "folk", hall: 0.36,
  },
  Arid: {
    key: 66, mode: "hijaz", meter: "4/4", bpm: 88,
    theme: "5q. 4e 3e 4 3 2 | 1h. 0q | 1e 2 3 4 5q 3 | 4h. 0q | 6q. 5e 4e 5 4 3 | 2h 4 | 3e 4 3 2 2q 7, | 1w",
    harmony: "1 | 1 | 1 | 4 | 4 | 2 | 1+7 | 1",
    bridge: "1'q. 7e 6h | 7q. 6e 5h | 6q 5 4 3 | 2h. 0q", bridgeHarmony: "4 | 1 | 4 | 2",
    lead: "oboe", partner: "violin", pad: "strings", figure: "lute", bass: "lowStrings",
    accompaniment: "strum", bassStyle: "hold", percussion: "desert", hall: 0.26,
  },
  Sea: {
    key: 67, mode: "dorian", meter: "6/8", bpm: 122,
    theme: "1q 1e 5q 5e | 4e 3 2 1q. | 7,q 7,e 2q 3e | 1q. 5,q. | 1q 1e 5q 5e | 6q 5e 4q. | 3e 2 1 7,q 2e | 1h.",
    harmony: "1 | 4 | 7 | 1 | 1 | 4 | 1+7 | 1",
    bridge: "7q 6e 5q. | 6q 5e 4q. | 3e 4 5 7q 5e | 4q. 2q.", bridgeHarmony: "3 | 4 | 3 | 7",
    lead: "violin", partner: "reed", pad: "strings", figure: "dulcimer", bass: "lowStrings",
    accompaniment: "waltz", bassStyle: "walk", percussion: "folk", hall: 0.26,
  },
};

/** Named legacy chunks share their surrounding region's score. */
export const BIOME_ALIASES: Readonly<Record<string, string>> = {
  Heartlands: "Rolling",
  Western: "Rolling",
  Mountain: "Highland",
  Northern: "Woodland",
  Misty: "Highland",
  Eastern: "Arid",
  Marshlands: "Murky",
  Southern: "Woodland",
  "Dragon's": "Scorched",
};

export const DEFAULT_PROFILE: MusicProfile = { ...BIOME_PROFILES.Rolling, key: 72, partner: "clarinet" };

export const TITLE_PROFILE: MusicProfile = {
  key: 62, mode: "minor", meter: "4/4", bpm: 72,
  theme: "1h 5 | 4q. 3e 2q 3 | 1h 6, | 7,h. 5,q | 1h 5 | 6q. 5e 4q 3 | 4h 2 | 1w",
  harmony: "1 | 7 | 6 | 5 | 1 | 4 | 7 | 1",
  bridge: "3'h 2'q 1' | 7h 5 | 6h 5q 4 | 5w", bridgeHarmony: "3 | 5 | 6 | 5M",
  lead: "horn", partner: "violin", pad: "strings", figure: "harp", bass: "lowStrings",
  accompaniment: "arpeggio", bassStyle: "hold", percussion: "none", hall: 0.5,
};

export const ENDING_PROFILE: MusicProfile = {
  key: 65, mode: "major", meter: "4/4", bpm: 66,
  theme: "3h. 2q | 1h 5 | 6h 5q 3 | 2h. 0q | 3h. 2q | 1h 6 | 5q 4 3 2 | 1w",
  harmony: "1 | 6 | 4+1 | 5 | 1 | 4 | 1+5 | 1",
  bridge: "1'h. 7q | 6h 5 | 4h 6 | 5w", bridgeHarmony: "6 | 4+1 | 2 | 5",
  lead: "violin", partner: "horn", pad: "choir", figure: "harp", bass: "lowStrings",
  accompaniment: "arpeggio", bassStyle: "hold", percussion: "none", hall: 0.5,
};

export const DEFEAT_PROFILE: MusicProfile = {
  key: 57, mode: "minor", meter: "4/4", bpm: 54,
  theme: "5h 3 | 4h 2 | 3h 1 | 2w | 5h 6 | 5h 3 | 2h #7, | 1w",
  harmony: "1 | 7 | 6 | 5M | 1+4 | 1 | 5M | 1",
  bridge: "1h 7, | 6,w | 1h 4 | 2w", bridgeHarmony: "6 | 4 | 4 | 5M",
  lead: "cello", partner: "oboe", pad: "strings", figure: "piano", bass: "lowStrings",
  accompaniment: "sparse", bassStyle: "hold", percussion: "none", hall: 0.5,
};

export const BATTLE_PROFILE: MusicProfile = {
  key: 62, mode: "minor", meter: "4/4", bpm: 138,
  theme: "1q. 5,e 1q 2 | 3q. 2e 1h | 6,q. 1e 3q 4 | 5h 2 | 1'q. 7e 5h | 6q. 5e 3h | 4q 3 2 #7, | 1h. 0q",
  harmony: "1 | 1 | 6 | 5M | 3 | 6 | 4+5M | 1",
  bridge: "4e 4 4 5 6h | 3e 3 3 4 5h | 2e 2 2 3 4q 6 | 5h #7", bridgeHarmony: "4 | 1 | 2 | 5M",
  lead: "brass", partner: "violin", pad: "strings", figure: "spiccato", bass: "lowStrings",
  accompaniment: "ostinato", bassStyle: "drive", percussion: "battle", hall: 0.24,
};

const BOSS_SOUND = {
  lead: "brass", partner: "choir", pad: "choir", figure: "spiccato", bass: "lowStrings",
  accompaniment: "ostinato", bassStyle: "drive", percussion: "boss", hall: 0.32,
} as const satisfies Partial<MusicProfile>;

/** Relentless, chromatic: the general mark of a boss. */
const DOOM_THEME: MusicTheme = {
  mode: "phrygian", meter: "4/4",
  theme: "1h. 2q | 1h 5, | 1q 2 4 3 | 2w | 5h. 6q | 5h 4q 3 | 4q 3 2 2 | 1w",
  harmony: "1 | 1 | 4 | 2 | 1 | 3 | 2 | 1",
  bridge: "6e 5 6 5 4h | 5e 4 5 4 3h | 4e 3 4 3 2h | 5h 4q 2", bridgeHarmony: "4 | 3 | 2 | 7",
};

/** Galloping flight, for everything with wings. */
const DRAGON_THEME: MusicTheme = {
  mode: "minor", meter: "6/8",
  theme: "1e 5 5 5q. | 6e 5 4 5q. | 4e 3 2 3 2 1 | 2q. 5,q. | 1e 5 5 5q. | 1'e 7 6 5q. | 4e 3 2 2 1 #7, | 1h.",
  harmony: "1 | 4+1 | 7+1 | 5M | 1 | 6+3 | 4+5M | 1",
  bridge: "3'e 2' 1' 7q. | 1'e 7 6 5q. | 6e 5 4 3q. | 2q. #7q.", bridgeHarmony: "6+3 | 4+1 | 4+1 | 5M",
};

/** Slow footfalls, for giants and brutes. */
const GIANT_THEME: MusicTheme = {
  mode: "minor", meter: "4/4",
  theme: "1h 1q. 1e | 3h 2 | 1h 6, | 5,w | 1h 1q. 3e | 5h 4 | 3q 2 1 7, | 1w",
  harmony: "1 | 1+5 | 6 | 5 | 1 | 3+4 | 6+7 | 1",
  bridge: "6,q 1 3h | 7,q 2 4h | 1q 3 5h | 5h #7,", bridgeHarmony: "6 | 7 | 1 | 5M",
};

/** Whispers and bells, for spirits, sphinxes and things from the deep. */
const SPIRIT_THEME: MusicTheme = {
  mode: "phrygian", meter: "4/4",
  theme: "1q 2 1 5, | 1q 2 4 3 | 2q 3 2 7, | 1h. 0q | 5q 6 5 1 | 5q 4 3 1 | 2q 4 3 2 | 1w",
  harmony: "1 | 4 | 7 | 1 | 1 | 1 | 2 | 1",
  bridge: "6h 5 | 4h 3 | 2h 4 | 5w", bridgeHarmony: "4+1 | 2+1 | 2 | 1",
};

export const BOSS_PROFILE: MusicProfile = { ...BOSS_SOUND, ...DOOM_THEME, key: 62, bpm: 140 };

export const BOSS_OVERRIDES: Readonly<Record<string, Partial<MusicProfile>>> = {
  troll: { ...GIANT_THEME, key: 60, bpm: 118, lead: "horn", partner: "brass", figure: "marimba" },
  frostGiant: { ...GIANT_THEME, key: 64, bpm: 108, lead: "horn", partner: "bells", pad: "glass", hall: 0.45 },
  thornMinotaur: { ...GIANT_THEME, key: 62, bpm: 132, partner: "oboe" },
  dragon: { ...DRAGON_THEME, key: 62, bpm: 196 },
  volcanicWyrm: { ...DRAGON_THEME, key: 60, bpm: 206, lead: "horn", partner: "brass", figure: "piano" },
  canyonDrake: { ...DRAGON_THEME, key: 64, bpm: 186, lead: "violin", partner: "brass", pad: "strings" },
  stormspireDrake: { ...DRAGON_THEME, key: 65, bpm: 204, partner: "violin" },
  swampHydra: { ...DOOM_THEME, key: 59, bpm: 134, lead: "horn", partner: "clarinet", figure: "marimba" },
  sunscarSphinx: { ...SPIRIT_THEME, mode: "phrygian", key: 64, bpm: 124, lead: "oboe", partner: "violin", figure: "lute" },
  gloamveilRevenant: { ...SPIRIT_THEME, key: 62, bpm: 116, lead: "choir", partner: "bells", figure: "piano", hall: 0.5 },
  kraken: { ...SPIRIT_THEME, key: 57, bpm: 146, partner: "horn", pad: "strings", hall: 0.42 },
};
