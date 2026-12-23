import { getTownBiome } from "../data/map";
import { Terrain, type CityData, type CityTheme } from "../data/mapTypes";

export interface CityThemeLook {
  /** Biome family the theme borrows for ground detail, decks and anything without its own art. */
  readonly ground: Terrain;
  readonly groundColor: number;
  readonly wallColor: number;
  /** Ambient light multiplied over the day/night tint. */
  readonly light: number;
  /** Rock, roots or an ocean overhead: no rain, snow or lightning reaches the street. */
  readonly sheltered: boolean;
  readonly motes: { readonly tint: number; readonly kind: "rise" | "fog" } | null;
}

export const CITY_THEME_LOOKS: Readonly<Record<CityTheme, CityThemeLook>> = {
  arena: { ground: Terrain.Sand, groundColor: 0xd9bd88, wallColor: 0xc99f6b, light: 0xfff3dc, sheltered: false, motes: null },
  lagoon: { ground: Terrain.Canyon, groundColor: 0xd8cab4, wallColor: 0xd9a98c, light: 0xfdf6ff, sheltered: false, motes: null },
  gaslight: {
    ground: Terrain.Grass, groundColor: 0x73757a, wallColor: 0x7d5548, light: 0xcfd3d8, sheltered: false,
    motes: { tint: 0xc9cdd2, kind: "fog" },
  },
  roots: {
    ground: Terrain.DeepForest, groundColor: 0x6e5c40, wallColor: 0x7a5c3e, light: 0xe6e0b8, sheltered: true,
    motes: { tint: 0xf4e58a, kind: "rise" },
  },
  mine: {
    ground: Terrain.Volcanic, groundColor: 0x645c56, wallColor: 0x5b524e, light: 0xc9bdb6, sheltered: true,
    motes: { tint: 0x9fe6ef, kind: "rise" },
  },
  necropolis: {
    ground: Terrain.Swamp, groundColor: 0x5f6d5b, wallColor: 0x767c82, light: 0xc6cfe0, sheltered: false,
    motes: { tint: 0xa8f0c0, kind: "rise" },
  },
  abyss: {
    ground: Terrain.Tundra, groundColor: 0x6fa6a2, wallColor: 0x9cc7c4, light: 0xa6d8e8, sheltered: true,
    motes: { tint: 0xd8f6ff, kind: "rise" },
  },
};

export function getCityThemeLook(theme: CityTheme | undefined): CityThemeLook | undefined {
  return theme ? CITY_THEME_LOOKS[theme] : undefined;
}

/** Biome that colours a city's streets and buildings: its theme when it has one, otherwise the land around it. */
export function getCityGround(city: Pick<CityData, "theme" | "chunkX" | "chunkY" | "tileX" | "tileY">): Terrain {
  return getCityThemeLook(city.theme)?.ground ?? getTownBiome(city.chunkX, city.chunkY, city.tileX, city.tileY);
}
