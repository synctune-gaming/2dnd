import { MAP_HEIGHT, MAP_WIDTH, Terrain } from "./mapTypes";
import type { CityBuildingData, CityChunk, CityData, CityInteriorData, CityShopData, InteriorPropData } from "./mapTypes";
import { INTERIOR_PRIMER_ID, INTERIOR_PRIMER_TEXT, INTERIOR_STUDIES } from "./interiorBooks";

/** Stairs alternate sides so every landing is a short walk from the next flight. */
const STAIR_Y = 12;
export function getStairX(lowerFloor: number): number {
  return lowerFloor % 2 === 0 ? 5 : 14;
}

/** Counters of a shared hall, left to right; the clerk stands north and customers south. */
const HALL_COUNTERS: readonly number[] = [4, 9, 14];

function getRoomName(kind: CityInteriorData["kind"], sourceName: string | undefined): string {
  return sourceName ?? (kind === "library" ? "Library" : "Guesthouse");
}

interface RoomPlan {
  readonly interior: Omit<CityInteriorData, "bounds" | "props">;
  readonly shops: readonly CityShopData[];
  /** Building name shared by all of its storeys. */
  readonly name: string;
  /** Storeys in the whole building, so each landing knows whether stairs continue. */
  readonly floors: number;
  readonly purpose: "inn" | "library" | "home" | "trade";
}

function createRoom(city: CityData, plan: RoomPlan): CityChunk {
  const { interior, shops } = plan;
  const shop = shops[0];
  const upper = interior.kind === "upper";
  const hall = shops.length > 1;
  const map = Array.from({ length: MAP_HEIGHT }, () => Array<Terrain>(MAP_WIDTH).fill(Terrain.DungeonWall));
  for (let y = 2; y <= 13; y++) {
    for (let x = 2; x <= 17; x++) {
      map[y]![x] = x === 2 || x === 17 || y === 2 || y === 13 ? Terrain.CityWall : Terrain.ShopFloor;
    }
  }
  if (!upper) map[13]![10] = Terrain.CityGate;
  const props: InteriorPropData[] = [];
  const prop = (kind: InteriorPropData["kind"], label: string, x: number, y: number,
    reward?: InteriorPropData["reward"], text?: readonly string[]): void => {
    const width = kind === "rug" ? 3 : ["sack", "plant", "window", "candle", "chair", "barrel"].includes(kind) ? 1 : 2;
    const height = ["bookshelf", "rack", "pantry", "bed", "hearth", "rug", "window"].includes(kind) ? 2 : 1;
    props.push({ id: `interior:${city.id}:${interior.id}:${kind}:${x},${y}`, kind, label, x, y, width, height, reward, text });
    if (kind !== "rug") {
      for (let row = y; row < y + height; row++) for (let column = x; column < x + width; column++) {
        map[row]![column] = Terrain.CityWall;
      }
    }
  };
  const library = plan.purpose === "library";
  if (upper) {
    const topFloor = interior.floor === plan.floors - 1;
    if (plan.purpose === "inn") {
      for (const x of [4, 8, 14]) prop("bed", "Guest bed", x, 4);
      prop("barrel", "Washbasin", 6, 4);
      prop("bookshelf", "Guests' shelf", 10, 3);
      prop("table", "Landing table", 5, 8);
    } else if (library) {
      for (const x of [4, 6, 9, 13, 15]) prop("bookshelf", "Gallery shelves", x, 4);
      prop("table", "Map table", 5, 8);
    } else if (plan.purpose === "home") {
      prop("bed", "Family bed", 4, 4);
      prop("bed", "Child's bed", 14, 4);
      prop("bookshelf", "Keepsake shelf", 8, 3);
      prop("table", "Sewing table", 5, 8);
      prop("barrel", "Linen basket", 10, 4);
    } else {
      prop("rack", "Reserve stock", 4, 4);
      prop("rack", "Reserve stock", 7, 4);
      prop("rack", "Reserve stock", 14, 4);
      prop("table", "Accounts table", 5, 8);
      prop("barrel", "Packed barrel", 10, 4);
      prop("barrel", "Packed barrel", 16, 8);
    }
    prop("chair", "Landing chair", 14, 7);
    prop("plant", "Window plant", 3, 6);
    if (topFloor) prop("sack", "Forgotten purse", 16, 10, { gold: 5 });
  } else if (library) {
    for (const x of [4, 6, 8, 13, 15]) prop("bookshelf", "Library shelves", x, 4);
    prop("book", `${city.name} travel journal`, 6, 7, { knowledgeId: INTERIOR_PRIMER_ID }, INTERIOR_PRIMER_TEXT);
    prop("table", "Reading table", 10, 8);
    prop("plant", "Potted fern", 15, 11);
    prop("chair", "Reading chair", 8, 9);
    prop("chair", "Reading chair", 13, 9);
    prop("barrel", "Scroll case", 3, 10);
    const study = INTERIOR_STUDIES.find((entry) => entry.cityId === city.id);
    if (study) prop("book", study.label, 14, 7, { studyId: study.id }, [
      `A carefully annotated manuscript explains ${study.label.toLowerCase()}.`,
      `Its exercises require ${study.classIds.join(" / ")} rank ${study.minimumRank} and ${study.stat.toUpperCase()} 13.`,
    ]);
  } else if (interior.kind === "home") {
    prop("hearth", "Warm hearth", 4, 4);
    prop("bed", "Guest bed", 14, 4);
    prop("table", "Kitchen table", 10, 8);
    prop("pantry", "Offered pantry supplies", 4, 9, { itemId: "wildHerbs" });
    prop("sack", "Traveler's purse", 15, 10, { gold: 4 });
    prop("bookshelf", "Household journal", 4, 6);
    prop("chair", "Kitchen chair", 9, 8);
    prop("chair", "Kitchen chair", 13, 8);
    prop("plant", "Kitchen herbs", 8, 4);
    prop("barrel", "Water barrel", 16, 8);
  } else if (hall) {
    shops.forEach((entry, index) => {
      const x = HALL_COUNTERS[index]!;
      prop("counter", entry.name, x, 5);
      prop("plant", "Counter flowers", x + 2, 5);
      map[6]![x] = Terrain.Carpet;
    });
    prop("table", "Shared sorting table", 4, 9);
    prop("barrel", "Shared stock", 15, 9);
    prop("barrel", "Shared stock", 16, 9);
    prop("sack", "Offered travel coins", 16, 10, { gold: 3 });
  } else {
    prop("counter", shop?.name ?? "Shop counter", 10, 5);
    prop("rack", shop?.type === "weapon" ? "Weapon rack" : shop?.type === "armor" ? "Armor display" : "Stock shelves", 4, 4);
    prop("rack", "Stock shelves", 6, 4);
    prop("hearth", "Hearth", 15, 4);
    prop("table", "Workshop table", 14, 8);
    prop("sack", "Offered travel coins", 4, 10, { gold: 3 });
    if (shop?.type === "inn" || shop?.type === "general") {
      prop("pantry", "Offered pantry supplies", 15, 10, { itemId: "wildHerbs" });
      prop("bed", "Resting alcove", 5, 7);
    } else prop("plant", "Potted fern", 4, 7);
    prop("bookshelf", "Shopkeeper's journal", 8, 3);
    prop("chair", "Workshop stool", 14, 9);
    prop("plant", "Counter flowers", 8, 6);
    map[6]![10] = Terrain.Carpet;
  }
  if (!hall) for (let y = 3; y < 10; y++) if (y !== 7 && y !== 8) map[y]![12] = Terrain.CityWall;
  prop("rug", library ? "Reading-room rug" : "Woven rug", 9, 10);
  prop("window", "Leadlight window", 2, 4);
  prop("window", "Leadlight window", 17, 4);
  prop("painting", library ? "Map of the Twelve Cities" : "Framed landscape", 6, 2);
  prop("painting", "Woven wall hanging", 13, 2);
  prop("candle", "Brass candle stand", 3, 12);
  prop("candle", "Brass candle stand", 16, 12);
  if (interior.floor > 0) map[STAIR_Y]![getStairX(interior.floor - 1)] = Terrain.CityStairs;
  if (interior.floor < plan.floors - 1) map[STAIR_Y]![getStairX(interior.floor)] = Terrain.CityStairs;
  return {
    name: upper ? `${plan.name}: Floor ${interior.floor + 1}` : plan.name,
    mapData: map, spawnX: 10, spawnY: 12,
    shops: upper ? [] : shops.map((entry, index) => ({ ...entry, x: hall ? HALL_COUNTERS[index]! : 10, y: 6,
      source: { chunkIndex: interior.sourceChunkIndex, x: entry.x, y: entry.y } })),
    interior: { ...interior, bounds: { x: 2, y: 2, width: 16, height: 12 }, props },
  };
}

/** Append rooms without renumbering any existing street, district, shop or fog identity. */
export function addCityInteriors(source: CityData): CityData {
  const primary: CityChunk = {
    name: source.name, mapData: source.mapData.map((row) => [...row]),
    spawnX: source.spawnX, spawnY: source.spawnY, shops: source.shops, buildings: source.buildings,
  };
  const streets = [primary, ...(source.chunks ?? []).map((chunk) => ({
    ...chunk, mapData: chunk.mapData.map((row) => [...row]),
  }))];
  const rooms: CityChunk[] = [];
  const connections = [...source.connections];
  const storeys: Array<{ readonly plan: RoomPlan; readonly groundIndex: number }> = [];
  const appendRoom = (
    sourceChunkIndex: number, x: number, y: number, kind: "shop" | "library" | "home", floors: number,
    shops: readonly CityShopData[] = [],
  ): void => {
    const street = streets[sourceChunkIndex]!;
    const shop = shops[0];
    const id = shop ? `shop:${sourceChunkIndex}:${shop.type}:${shop.x},${shop.y}` : kind;
    const destination = streets.length + rooms.length;
    const plan: RoomPlan = {
      interior: {
        id, kind, floor: 0, sourceChunkIndex, sourceX: x, sourceY: y,
        sourceShopIndex: shop ? street.shops.indexOf(shop) : undefined,
      },
      shops, floors,
      name: shops.length > 1 ? "Guildhall Arcade" : getRoomName(kind, shop?.name),
      purpose: kind !== "shop" ? kind : shop?.type === "inn" ? "inn" : "trade",
    };
    street.mapData[y]![x] = Terrain.CityGate;
    rooms.push(createRoom(source, plan));
    connections.push(
      { fromChunkIndex: sourceChunkIndex, fromX: x, fromY: y, toChunkIndex: destination, toX: 10, toY: 12 },
      { fromChunkIndex: destination, fromX: 10, fromY: 13, toChunkIndex: sourceChunkIndex, toX: x, toY: y },
    );
    if (floors > 1) storeys.push({ plan, groundIndex: destination });
  };
  /** Upper floors come after every ground room, so adding storeys never renumbers a saved position. */
  const appendUpperFloors = (): void => {
    for (const { plan, groundIndex } of storeys) {
      let below = groundIndex;
      for (let floor = 1; floor < plan.floors; floor++) {
        const index = streets.length + rooms.length;
        const x = getStairX(floor - 1);
        rooms.push(createRoom(source, {
          ...plan, shops: [],
          interior: { ...plan.interior, id: `${plan.interior.id}:floor${floor}`, kind: "upper", floor },
        }));
        connections.push(
          { fromChunkIndex: below, fromX: x, fromY: STAIR_Y, toChunkIndex: index, toX: x, toY: STAIR_Y },
          { fromChunkIndex: index, fromX: x, fromY: STAIR_Y, toChunkIndex: below, toX: x, toY: STAIR_Y },
        );
        below = index;
      }
    }
  };
  streets.forEach((street, chunkIndex) => {
    street.shops.forEach((shop) => {
      if (shop.type === "stable") return;
      if (shop.venue === "stall") {
        const ground = street.mapData[shop.y - 1]?.[shop.x];
        if (ground !== Terrain.CityFloor && ground !== Terrain.ShopFloor) {
          throw new Error(`[interiors] ${source.id} stall ${shop.name} needs open ground behind its counter.`);
        }
        street.mapData[shop.y - 1]![shop.x] = Terrain.MarketStall;
        return;
      }
      const tenants = shop.venue === "hall"
        ? street.shops.filter((other) => other.venue === "hall" && other.x === shop.x && other.y === shop.y) : [shop];
      if (tenants[0] !== shop) return;
      if (tenants.length > HALL_COUNTERS.length) {
        throw new Error(`[interiors] ${source.id} hall at ${shop.x},${shop.y} has more tenants than counters.`);
      }
      const floors = shop.floors ?? 1;
      const reach = tenants.length > 1 ? 2 : 1;
      appendRoom(chunkIndex, shop.x, shop.y, "shop", floors, tenants);
      const building: CityBuildingData = {
        id: `${source.id}:shop:${chunkIndex}:${shop.x},${shop.y}`, kind: "shop",
        x: shop.x - reach, y: shop.y - 1, width: reach * 2 + 1, height: 2, door: { x: shop.x, y: shop.y },
        ...(floors > 1 ? { floors } : {}),
      };
      for (let y = building.y; y < building.y + building.height; y++) {
        for (let x = building.x; x < building.x + building.width; x++) {
          if (x === shop.x && y === shop.y) continue;
          const terrain = street.mapData[y]?.[x];
          const buildingGround = terrain === Terrain.CityFloor || terrain === Terrain.Grass
            || terrain === Terrain.CityPath || terrain === Terrain.CityWall || terrain === Terrain.ShopFloor;
          if (!buildingGround
            || (x === street.spawnX && y === street.spawnY)
            || street.shops.some((other) => other.venue !== "stall" && other.x === x && other.y === y)
            || connections.some((connection) => connection.toChunkIndex === chunkIndex
              && connection.toX === x && connection.toY === y)) {
            throw new Error(`[interiors] ${building.id} conflicts with a protected tile at ${x},${y}.`);
          }
          street.mapData[y]![x] = Terrain.House;
        }
      }
      street.buildings = [...(street.buildings ?? []), building];
    });
  });
  const districtIndex = streets.length > 1 ? 1 : 0;
  const district = streets[districtIndex]!;
  const candidates: Array<{ x: number; y: number }> = [];
  const isBuildingGround = (terrain: Terrain | undefined): boolean => terrain === Terrain.CityFloor || terrain === Terrain.Grass;
  for (let y = 12; y >= 5; y--) {
    for (const x of [4, 15, 6, 13, 8, 11, 7, 12, 3, 16, 5, 14, 9, 17]) {
      const terrain = district.mapData[y]?.[x];
      if ((isBuildingGround(terrain) || terrain === Terrain.CityPath)
        && !district.shops.some((shop) => Math.abs(shop.x - x) + Math.abs(shop.y - y) < 3)
        && !connections.some((entry) => entry.fromChunkIndex === districtIndex
          && entry.fromX === x && entry.fromY === y)) candidates.push({ x, y });
    }
  }
  const placeBuilding = (kind: "library" | "home" | "residence"): void => {
    const width = kind === "library" ? 4 : 3;
    const site = candidates.find(({ x, y }) => {
      if (!isBuildingGround(district.mapData[y + 1]?.[x])) return false;
      for (let row = y - 2; row <= y; row++) {
        for (let column = x - 1; column < x - 1 + width; column++) {
          if (!isBuildingGround(district.mapData[row]?.[column])) return false;
          if (column === district.spawnX && row === district.spawnY) return false;
          if (district.buildings?.some((building) => building.door?.x === column && building.door.y + 1 === row)) return false;
          if (connections.some((connection) => connection.toChunkIndex === districtIndex
            && connection.toX === column && connection.toY === row)) return false;
        }
      }
      return true;
    });
    if (!site) throw new Error(`[interiors] ${source.id} needs a safe ${width}x3 ${kind} footprint.`);
    const { x, y } = site;
    for (let row = y - 2; row <= y; row++) {
      for (let column = x - 1; column < x - 1 + width; column++) district.mapData[row]![column] = Terrain.House;
    }
    const floors = source.floors?.[kind] ?? 1;
    district.buildings = [...(district.buildings ?? []), {
      id: `${source.id}:${kind}`, kind, x: x - 1, y: y - 2, width, height: 3,
      ...(floors > 1 ? { floors } : {}),
      ...(kind === "residence" ? {} : { door: { x, y } }),
    }];
    if (kind !== "residence") appendRoom(districtIndex, x, y, kind, floors);
  };
  placeBuilding("library");
  placeBuilding("home");
  placeBuilding("residence");
  appendUpperFloors();
  return { ...source, mapData: primary.mapData, buildings: primary.buildings,
    chunks: [...streets.slice(1), ...rooms], connections };
}

export function getInteriorForShop(city: CityData, chunkIndex: number, shop: CityShopData): CityChunk | undefined {
  return city.chunks?.find((chunk) => chunk.interior?.kind === "shop"
    && chunk.interior.sourceChunkIndex === chunkIndex && chunk.interior.sourceX === shop.x
    && chunk.interior.sourceY === shop.y);
}
