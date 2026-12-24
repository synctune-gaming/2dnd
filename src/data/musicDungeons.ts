import type { MusicProfile } from "./musicTypes";

/** One composed theme for each dungeon, by canonical ID. */
export const DUNGEON_PROFILES: Readonly<Record<string, MusicProfile>> = {
  heartlands_dungeon: {
    key: 57, mode: "minor", meter: "4/4", bpm: 60,
    theme: "1h. 2q | 3h 1 | 2h. 1q | 5,w | 1h. 2q | 3h 5 | 4q 1 2 #7, | 1w",
    harmony: "1 | 6 | 7 | 5 | 1 | 3 | 4+5M | 1",
    bridge: "6h 5 | 4h 3 | 4q 1 2h | 5,w", bridgeHarmony: "4+1 | 7+6 | 4+5M | 5M",
    lead: "cello", partner: "horn", pad: "choir", figure: "piano", bass: "lowStrings",
    accompaniment: "sparse", bassStyle: "hold", percussion: "ritual", hall: 0.6,
  },
  frost_cavern: {
    key: 69, mode: "minor", meter: "3/4", bpm: 72,
    theme: "5q 0 3 | 4h. | 3q 0 2 | 1h. | 5q 0 6 | 7h. | 6q 4 2 | 3h.",
    harmony: "1 | 4 | 3 | 1 | 1 | 3 | 2 | 1",
    bridge: "1'h 7q | 5h. | 6h 5q | 4h.", bridgeHarmony: "6 | 3 | 4 | 7",
    lead: "celesta", partner: "glass", pad: "glass", figure: "harp", bass: "lowStrings",
    accompaniment: "sparse", bassStyle: "hold", percussion: "none", hall: 0.68,
  },
  volcanic_forge: {
    key: 60, mode: "phrygian", meter: "4/4", bpm: 104,
    theme: "1e 1 1 2 1q 5, | 1e 1 1 2 4q 3 | 2e 2 2 3 4q 2 | 1h. 0q | 5e 5 5 6 5q 3 | 4e 4 4 5 4q 2 | 3e 2 1 3 2q 4 | 1h. 0q",
    harmony: "1 | 1 | 2 | 1 | 3 | 2 | 1+2 | 1",
    bridge: "6h 5 | 4h 3 | 2h 4 | 5w", bridgeHarmony: "4+1 | 2+1 | 2 | 1",
    lead: "horn", partner: "brass", pad: "lowStrings", figure: "spiccato", bass: "lowStrings",
    accompaniment: "ostinato", bassStyle: "drive", percussion: "forge", hall: 0.44,
  },
  tideglass_grotto: {
    key: 67, mode: "dorian", meter: "4/4", bpm: 70,
    theme: "5q. 4e 5h | 7q. 5e 4h | 3q 4 5 3 | 2h. 0q | 1q. 2e 3h | 4q. 5e 6h | 5q 3 2 4 | 1w",
    harmony: "1 | 3+4 | 3 | 5 | 1 | 4 | 1+7 | 1",
    bridge: "1'h 7 | 6h 5 | 4q 5 6 7 | 5w", bridgeHarmony: "4+3 | 4+1 | 4 | 5",
    lead: "flute", partner: "kalimba", pad: "glass", figure: "kalimba", bass: "lowStrings",
    accompaniment: "arpeggio", bassStyle: "hold", percussion: "none", hall: 0.66,
  },
  briar_labyrinth: {
    key: 64, mode: "minor", meter: "3/4", bpm: 108,
    theme: "1q 3 2 | 4q 2 7, | 4q 6 5 | 3h 2q | 1q 3 2 | 4q 6 1' | 7q 5 2 | 1h.",
    harmony: "1 | 7 | 4 | 1 | 1 | 4 | 5 | 1",
    bridge: "5q 6 5 | 7q 6 4 | 5q 4 3 | 2h.", bridgeHarmony: "1 | 7 | 3 | 5M",
    lead: "clarinet", partner: "oboe", pad: "strings", figure: "pizzicato", bass: "pizzicato",
    accompaniment: "waltz", bassStyle: "hold", percussion: "ritual", hall: 0.4,
  },
  sunscar_labyrinth: {
    key: 62, mode: "hijaz", meter: "4/4", bpm: 74,
    theme: "1h 2q 3 | 2h 1 | 4h 5q 6 | 5h. 0q | 6q. 5e 4h | 5q. 4e 3h | 4e 3 2 1 2q 7, | 1w",
    harmony: "1 | 2+1 | 4 | 1 | 4 | 1 | 2+7 | 1",
    bridge: "7h 6q 5 | 6h 5q 4 | 5h 4q 3 | 2w", bridgeHarmony: "7 | 4 | 1 | 2",
    lead: "oboe", partner: "cello", pad: "choir", figure: "lute", bass: "lowStrings",
    accompaniment: "sparse", bassStyle: "hold", percussion: "desert", hall: 0.5,
  },
  gloamveil_catacombs: {
    key: 60, mode: "minor", meter: "4/4", bpm: 56,
    theme: "1w | 2h 1 | #7,w | 1h. 0q | 3w | 4h 3 | 2h #7, | 1w",
    harmony: "1 | 4 | 5M | 1 | 6 | 4+1 | 5M | 1",
    bridge: "6h 5 | 4h 3 | 2h 1 | #7,w", bridgeHarmony: "4+1 | 7+6 | 2+1 | 5M",
    lead: "choir", partner: "bells", pad: "strings", figure: "piano", bass: "lowStrings",
    accompaniment: "sparse", bassStyle: "hold", percussion: "ritual", hall: 0.7,
  },
  stormspire_tower: {
    key: 62, mode: "minor", meter: "4/4", bpm: 100,
    theme: "1e 2 3 4 5h | 2e 3 4 5 6h | 3e 4 5 6 7q 5 | 4h 2 | 1e 2 3 4 5h | 6e 5 6 7 1'h | 7e 6 5 4 4q 2 | 1w",
    harmony: "1 | 4 | 3 | 7 | 1 | 4 | 3+7 | 1",
    bridge: "3'h 2'q 1' | 2'h 7 | 1'h 7q 6 | 5w", bridgeHarmony: "6 | 7 | 4 | 5M",
    lead: "violin", partner: "horn", pad: "strings", figure: "spiccato", bass: "lowStrings",
    accompaniment: "ostinato", bassStyle: "walk", percussion: "ritual", hall: 0.48,
  },
};

export const DUNGEON_PROFILE: MusicProfile = { ...DUNGEON_PROFILES.heartlands_dungeon, key: 60, partner: "bells" };
