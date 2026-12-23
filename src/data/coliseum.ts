import type { FormationPosition } from "./monsterGroups";

export const COLISEUM_CUP_IDS = ["bronze", "silver", "gold", "platinum", "champion"] as const;
export type ColiseumCupId = typeof COLISEUM_CUP_IDS[number];
/** The endless league opens after every named cup and climbs one tier per win. */
export type ColiseumLeagueId = ColiseumCupId | "eternal";

/** Nine group fights, then the champion of the league. */
export const COLISEUM_GROUP_ROUNDS = 9;
export const COLISEUM_ROUNDS = COLISEUM_GROUP_ROUNDS + 1;
export const COLISEUM_RECOVERY = 0.25;
export const COLISEUM_MAX_TIER = 99;

export interface ColiseumChampion {
  readonly monsterId: string;
  readonly name: string;
  readonly hpScale: number;
}

export interface ColiseumCup {
  readonly id: ColiseumCupId;
  readonly name: string;
  readonly recommendedLevel: number;
  readonly entryFee: number;
  /** Gold thrown into the sand after every round, kept even when withdrawing. */
  readonly purse: number;
  readonly prizeGold: number;
  readonly prizeItemId: string;
  readonly rounds: readonly (readonly string[])[];
  readonly champion: ColiseumChampion;
}

export const COLISEUM_CUPS: readonly ColiseumCup[] = [
  {
    id: "bronze", name: "Bronze Cup", recommendedLevel: 4, entryFee: 20, purse: 8, prizeGold: 200, prizeItemId: "runicShard",
    rounds: [
      ["giantRat", "giantRat"], ["slime", "slime", "toxicSlime"], ["goblin", "goblin"],
      ["skeleton", "giantRat"], ["vampireBat", "vampireBat"], ["goblin", "goblinShaman"],
      ["frostSpider", "frostSpider"], ["wolf", "wolf"], ["orc", "goblin", "goblin"],
    ],
    champion: { monsterId: "troll", name: "Grumgar the Pit Troll", hpScale: 0.9 },
  },
  {
    id: "silver", name: "Silver Cup", recommendedLevel: 7, entryFee: 50, purse: 16, prizeGold: 500, prizeItemId: "gladiatorHarness",
    rounds: [
      ["skeleton", "skeleton", "skeleton"], ["emberWolf", "emberWolf"], ["orc", "orc"],
      ["bogCreeper", "gloomSprite", "gloomSprite"], ["wolf", "wolf", "wolf"], ["frostSlime", "frostSlime", "iceElemental"],
      ["orcBerserker", "goblinShaman"], ["stoneLurker", "dustDevil"], ["wraith", "wraith"],
    ],
    champion: { monsterId: "frostGiant", name: "Hrimnir Ice-Hand", hpScale: 1 },
  },
  {
    id: "gold", name: "Gold Cup", recommendedLevel: 10, entryFee: 100, purse: 30, prizeGold: 1000, prizeItemId: "moonstoneGem",
    rounds: [
      ["orcBerserker", "orcBerserker"], ["specter", "specter", "wraith"], ["darkTreent", "gloomSprite", "gloomSprite"],
      ["coralCrab", "razorfin", "razorfin"], ["stoneGolem", "dustDevil"], ["chimaera", "chimaera"],
      ["cryptSkeleton", "cryptSkeleton", "tombWraith"], ["glacialBear", "glacialBear"], ["stormDrake", "dustDevil"],
    ],
    champion: { monsterId: "canyonDrake", name: "Skarn of the Red Sand", hpScale: 1.15 },
  },
  {
    id: "platinum", name: "Platinum Cup", recommendedLevel: 13, entryFee: 200, purse: 50, prizeGold: 2000, prizeItemId: "championsBulwark",
    rounds: [
      ["greatChimaera", "chimaera"], ["iceGolem", "iceElemental", "iceElemental"], ["drownedSailor", "drownedSailor", "moonJelly"],
      ["obsidianGolem", "cinderWraith", "cinderWraith"], ["stormDrake", "dustDevil", "dustDevil"], ["abyssalEel", "abyssalEel"],
      ["seaSerpent", "razorfin", "razorfin"], ["orcBerserker", "orcBerserker", "orcBerserker"], ["greatChimaera", "greatChimaera"],
    ],
    champion: { monsterId: "infernoForgemaster", name: "Vulkar, Hammer of the Arena", hpScale: 1.2 },
  },
  {
    id: "champion", name: "Champion's Cup", recommendedLevel: 16, entryFee: 400, purse: 80, prizeGold: 4000, prizeItemId: "laurelBlade",
    rounds: [
      ["stormDrake", "stormDrake"], ["nightSerpent", "abyssalEel"], ["iceGolem", "obsidianGolem", "stoneGolem"],
      ["greatChimaera", "greatChimaera", "chimaera"], ["drownedSailor", "drownedSailor", "drownedSailor"], ["seaSerpent", "seaSerpent"],
      ["wraith", "wraith", "wraith"], ["nightSerpent", "stormDrake"], ["stormDrake", "stormDrake", "greatChimaera"],
    ],
    champion: { monsterId: "dragon", name: "Aurelion, Crown of the Sands", hpScale: 1.3 },
  },
];

export const ETERNAL_CUP = { name: "Eternal Cup", entryFee: 500, purse: 100, prizeGold: 3000, prizeItemId: "runicShard" } as const;

export function getColiseumCup(id: ColiseumCupId): ColiseumCup {
  const cup = COLISEUM_CUPS.find((entry) => entry.id === id);
  if (!cup) throw new Error(`[coliseum] Unknown cup ${id}.`);
  return cup;
}

/** Third fighters stand back, matching ordinary group formations. */
export function getColiseumPosition(index: number): FormationPosition {
  return index < 2 ? "front" : "back";
}
