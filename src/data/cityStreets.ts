import { Terrain, type CityData, type CityShopData } from "./mapTypes";

interface CityStreetDetail {
  /** Swap a prop everywhere it stands, for climates where the usual one makes no sense. */
  readonly replace?: Partial<Record<Terrain, Terrain>>;
  /** Waterways, drawn west to east along one row with bridges wherever people cross. */
  readonly canals?: readonly {
    readonly chunkIndex: number; readonly y: number;
    readonly spans: readonly (readonly [from: number, to: number])[];
    readonly bridges: readonly number[];
  }[];
  readonly tiles?: readonly (readonly [chunkIndex: number, x: number, y: number, terrain: Terrain])[];
  /** Market stalls are appended, so existing shop indexes keep their meaning. */
  readonly stalls?: readonly (readonly [chunkIndex: number, shop: Omit<CityShopData, "venue">])[];
  readonly shopFloors?: Readonly<Record<string, number>>;
  readonly floors?: CityData["floors"];
}

const CITY_STREET_DETAILS: Readonly<Record<string, CityStreetDetail>> = {
  willowdale_city: {
    shopFloors: { "Willow Inn": 2 },
    stalls: [[1, { type: "general", name: "Harvest Stall", x: 12, y: 9, shopItems: ["wildHerbs", "potion"] }]],
  },
  ironhold_city: { shopFloors: { "Anvil Rest": 2, "Master Forge": 2 }, floors: { library: 2, residence: 2 } },
  sandport_city: {
    shopFloors: { "Merchant's Bank": 2, "Desert Rose Inn": 2 }, floors: { library: 2 },
    canals: [{ chunkIndex: 1, y: 1, spans: [[1, 6], [13, 18]], bridges: [] }],
    stalls: [
      [0, { type: "general", name: "Spice Awning", x: 6, y: 13, shopItems: ["sunleaf", "antidote"] }],
      [0, { type: "magic", name: "Lamp & Smoke", x: 13, y: 13, shopItems: ["ether", "smellingSalts"] }],
    ],
  },
  frostheim_city: {
    replace: { [Terrain.Well]: Terrain.IceHole, [Terrain.Fountain]: Terrain.Brazier },
    tiles: [[1, 4, 7, Terrain.IceHole], [1, 15, 7, Terrain.IceHole], [0, 5, 13, Terrain.Brazier], [0, 14, 13, Terrain.Brazier]],
    shopFloors: { "Hearthstone Inn": 2 },
    stalls: [[1, { type: "general", name: "Ice Fisher's Sled", x: 8, y: 3, shopItems: ["silverfin", "thawingTonic"] }]],
  },
  deeproot_city: {
    canals: [{ chunkIndex: 0, y: 13, spans: [[1, 18]], bridges: [9, 10, 11] }],
  },
  canyonwatch_city: { shopFloors: { "Watchtower Arms": 4 } },
  bogtown_city: {
    canals: [{ chunkIndex: 0, y: 7, spans: [[1, 18]], bridges: [3, 8, 9, 10, 11, 12, 16] }],
  },
  thornvale_city: {
    canals: [{ chunkIndex: 0, y: 13, spans: [[1, 18]], bridges: [9, 10, 11] }],
    shopFloors: { "Vine & Rest": 2 },
  },
  dunerest_city: {
    stalls: [
      [0, { type: "general", name: "Date & Fig Tent", x: 6, y: 13, shopItems: ["trailRations", "potion"] }],
      [0, { type: "magic", name: "Stargazer's Tent", x: 13, y: 13, shopItems: ["aetherTea", "burnSalve"] }],
    ],
  },
  ridgewatch_city: { shopFloors: { "Eagle's Perch Inn": 3 }, floors: { library: 2, residence: 2 } },
};

/** Layer climate, water and market detail over a town before its buildings are raised. */
export function applyCityStreetDetails(city: CityData): CityData {
  const detail = CITY_STREET_DETAILS[city.id];
  if (!detail) return city;
  const districts = [city, ...(city.chunks ?? [])].map((district, chunkIndex) => {
    const map = district.mapData.map((row) => row.map((terrain) => detail.replace?.[terrain] ?? terrain));
    for (const canal of detail.canals ?? []) {
      if (canal.chunkIndex !== chunkIndex) continue;
      for (const [from, to] of canal.spans) for (let x = from; x <= to; x++) map[canal.y]![x] = Terrain.River;
      for (const x of canal.bridges) map[canal.y]![x] = Terrain.Bridge;
    }
    for (const [index, x, y, terrain] of detail.tiles ?? []) if (index === chunkIndex) map[y]![x] = terrain;
    const shops: CityShopData[] = district.shops.map((shop) => {
      const floors = detail.shopFloors?.[shop.name];
      return floors ? { ...shop, floors } : shop;
    });
    for (const [index, shop] of detail.stalls ?? []) if (index === chunkIndex) shops.push({ ...shop, venue: "stall" });
    return { mapData: map, shops };
  });
  return {
    ...city, ...districts[0]!, floors: detail.floors ?? city.floors,
    chunks: city.chunks?.map((chunk, index) => ({ ...chunk, ...districts[index + 1]! })),
  };
}
