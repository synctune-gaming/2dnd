import { parseAsciiMap } from "./asciiMap";
import { Terrain, type CityConnection, type CityData } from "./mapTypes";

const LEGEND: Readonly<Record<string, Terrain>> = {
  ".": Terrain.CityFloor, "#": Terrain.CityWall, ",": Terrain.CityPath,
  X: Terrain.CityExit, G: Terrain.CityGate, "~": Terrain.River, "=": Terrain.Bridge,
  f: Terrain.Fountain, k: Terrain.Crate, b: Terrain.Barrel, s: Terrain.ShopFloor,
  t: Terrain.Temple, u: Terrain.Statue, h: Terrain.Mushroom, "|": Terrain.Fence,
  "+": Terrain.Brazier, "-": Terrain.Rail, M: Terrain.MineCart, N: Terrain.Gondola,
  r: Terrain.Gravestone, c: Terrain.Coral, l: Terrain.GasLamp, R: Terrain.GiantRoot,
  A: Terrain.ArenaGate, S: Terrain.Sand, y: Terrain.Crystal,
};

function bothWays(
  fromChunkIndex: number, fromX: number, fromY: number, toChunkIndex: number, toX: number, toY: number,
): CityConnection[] {
  return [
    { fromChunkIndex, fromX, fromY, toChunkIndex, toX, toY },
    { fromChunkIndex: toChunkIndex, fromX: toX, fromY: toY, toChunkIndex: fromChunkIndex, toX: fromX, toY: fromY },
  ];
}

/** North gate of the first district opens on the south gate of the second. */
const NORTH_SOUTH = bothWays(0, 10, 0, 1, 10, 14);

const COLOSSEA = parseAsciiMap("Colossea", [
  "##########G#########",
  "#u....+..,,..+....u#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#,,,,,,,,,,,,,,,,,,#",
  "#...+...ssss...+...#",
  "#.......ssss.......#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#,,,,,,,,,,,,,,,,,,#",
  "#....u...,,...u....#",
  "#........,,........#",
  "##########X#########",
], LEGEND);

const COLOSSEA_ARENA = parseAsciiMap("Grand Coliseum", [
  "####################",
  "#+................+#",
  "#...############...#",
  "#..##SSSSSSSSSS##..#",
  "#..#SSSSSSSSSSSS#..#",
  "#..#SSSSuSSuSSSS#..#",
  "#..#SSSSSSSSSSSS#..#",
  "#..##SSSSSSSSSS##..#",
  "#...#####AA#####...#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "##########G#########",
], LEGEND);

const SERENARA = parseAsciiMap("Serenara", [
  "####################",
  "#....~......~......#",
  "#....~......~......#",
  "#....~..tt..~......#",
  "#....=......=......#",
  "#,,,,=,,,,,,=,,,,,,#",
  "#....~..ff..~......#",
  "#~~~~~..ff..~~~~~~~#",
  "#....~......~......#",
  "#....~......~......#",
  "#,,,,=,,,,,,=,,,,,,#",
  "#....~...,,.~......#",
  "#....N...,,.~......#",
  "#....~...,,.~......#",
  "##########X#########",
], LEGEND);

const SERENARA_MARKET = parseAsciiMap("Lagoon Market", [
  "####################",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#,,,,,,,,,,,,,,,,,,#",
  "#........,,........#",
  "#~~~~~~~~==~~~~~~~~#",
  "#~~~N~~~~==~~~~~~~~#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "####################",
], LEGEND);

const FOGMERE = parseAsciiMap("Fogmere", [
  "##########G#########",
  "#l.......,,.......l#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#,,,,,,,,,,,,,,,,,,#",
  "#l.......,,.......l#",
  "#~~~~~~~~==~~~~~~~~#",
  "#~~~~~~~~==~~~~~~~~#",
  "#l.......,,.......l#",
  "#........,,........#",
  "#........,,........#",
  "#,,,,,,,,,,,,,,,,,,#",
  "#l.......,,.......l#",
  "##########X#########",
], LEGEND);

const FOGMERE_MARKET = parseAsciiMap("Gaslight Market", [
  "####################",
  "#l..l..l....l..l..l#",
  "#..................#",
  "#..................#",
  "#..................#",
  "#,,,,,,,,,,,,,,,,,,#",
  "#...l....,,....l...#",
  "#........,,........#",
  "#........,,........#",
  "#l.......,,.......l#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "##########G#########",
], LEGEND);

const ELDERHOLLOW = parseAsciiMap("Elderhollow", [
  "RRRRRRRRRRGRRRRRRRRR",
  "RR...R...,,...R...RR",
  "R........,,........R",
  "R........,,........R",
  "R........,,........R",
  "R,,,,,,,,,,,,,,,,,,R",
  "RR..R....,,....R..RR",
  "R...h...RRRR...h...R",
  "RR......RRRR......RR",
  "R........,,........R",
  "R........,,........R",
  "R........,,........R",
  "R,,,,,,,,,,,,,,,,,,R",
  "RR...h...,,...h...RR",
  "RRRRRRRRRRXRRRRRRRRR",
], LEGEND);

const ELDERHOLLOW_HEART = parseAsciiMap("Heartroot Hollow", [
  "RRRRRRRRRRRRRRRRRRRR",
  "RR.h....~~~~....h.RR",
  "R......~~~~~~......R",
  "R.......~~~~.......R",
  "R..................R",
  "R,,,,,,,,,,,,,,,,,,R",
  "R........,,........R",
  "R........,,........R",
  "RR.......,,.......RR",
  "R........,,........R",
  "R........,,........R",
  "R........,,........R",
  "R........,,........R",
  "R........,,........R",
  "RRRRRRRRRRGRRRRRRRRR",
], LEGEND);

const DEEPVEIN = parseAsciiMap("Deepvein", [
  "####################",
  "#y..#........#...y.#",
  "#...#........#.....#",
  "#..................#",
  "#..................#",
  "#------------------#",
  "#...k........b.....#",
  "#.##............##.#",
  "#.##....ssss....##.#",
  "#.......ssss.......#",
  "#..................#",
  "#..................#",
  "#M----------------M#",
  "#........,,........#",
  "##########X#########",
], LEGEND);

const DEEPVEIN_CRYSTAL = parseAsciiMap("Crystal Deep", [
  "####################",
  "#y.y.....yy.....y.y#",
  "#..................#",
  "#..................#",
  "#..................#",
  "#M----------------M#",
  "#.##...........##..#",
  "#..................#",
  "#..................#",
  "#..................#",
  "#..................#",
  "#..................#",
  "#..................#",
  "#..................#",
  "####################",
], LEGEND);

const DEEPVEIN_WORKS = parseAsciiMap("Lower Works", [
  "####################",
  "#k.k....y..y....b.b#",
  "#..................#",
  "#..##..........##..#",
  "#..##..........##..#",
  "#M----------------M#",
  "#..................#",
  "#...~~~~....~~~~...#",
  "#...~~~~....~~~~...#",
  "#..................#",
  "#..................#",
  "#.kk............bb.#",
  "#..................#",
  "#y................y#",
  "####################",
], LEGEND);

const GRAVENREST = parseAsciiMap("Gravenrest", [
  "||||||||||G|||||||||",
  "|r.r.r.r.,,.r.r.r.r|",
  "|........,,........|",
  "|........,,........|",
  "|........,,........|",
  "|,,,,,,,,,,,,,,,,,,|",
  "|.r.r.r..,,..r.r.r.|",
  "|l.......tt.......l|",
  "|.r.r.r..,,..r.r.r.|",
  "|........,,........|",
  "|........,,........|",
  "|........,,........|",
  "|,,,,,,,,,,,,,,,,,,|",
  "|r.r.r..u,,u..r.r.r|",
  "||||||||||X|||||||||",
], LEGEND);

const GRAVENREST_ROW = parseAsciiMap("Mausoleum Row", [
  "||||||||||||||||||||",
  "|r.r.r.r.uu.r.r.r.r|",
  "|..................|",
  "|r.r.r.r.,,.r.r.r.r|",
  "|........,,........|",
  "|,,,,,,,,,,,,,,,,,,|",
  "|........,,........|",
  "|...r....,,....r...|",
  "|........,,........|",
  "|........,,........|",
  "|........,,........|",
  "|........,,........|",
  "|........,,........|",
  "|........,,........|",
  "||||||||||G|||||||||",
], LEGEND);

const THALASSAR = parseAsciiMap("Thalassar", [
  "##########G#########",
  "#c..c....,,....c..c#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#,,,,,,,,,,,,,,,,,,#",
  "#..c.....,,.....c..#",
  "#.......uffu.......#",
  "#.......uffu.......#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#,,,,,,,,,,,,,,,,,,#",
  "#c...c...,,...c...c#",
  "##########X#########",
], LEGEND);

const THALASSAR_PEARL = parseAsciiMap("Pearl Deeps", [
  "####################",
  "#c.cc....yy....cc.c#",
  "#..................#",
  "#..................#",
  "#..................#",
  "#,,,,,,,,,,,,,,,,,,#",
  "#........,,........#",
  "#.c......,,......c.#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "#........,,........#",
  "##########G#########",
], LEGEND);

export const COLISEUM_CITY_ID = "colossea_city";
export const COLISEUM_CHUNK_INDEX = 1;

export const THEMED_CITIES: readonly CityData[] = [
  {
    id: COLISEUM_CITY_ID, name: "Colossea", theme: "arena",
    chunkX: 6, chunkY: 6, tileX: 10, tileY: 7,
    mapData: COLOSSEA, spawnX: 10, spawnY: 13, connections: NORTH_SOUTH,
    shops: [
      { type: "weapon", name: "Gladius & Net", x: 3, y: 4, shopItems: ["longSword", "greatSword", "warhammer"] },
      { type: "armor", name: "Champion's Harness", x: 16, y: 4, shopItems: ["chainMail", "plateArmor", "towerShield"] },
      { type: "bank", name: "The Wager House", x: 3, y: 10, shopItems: [], floors: 2 },
      { type: "inn", name: "The Laurel Rest", x: 16, y: 10, shopItems: [], floors: 3 },
      { type: "general", name: "Arena Provisions", x: 6, y: 8, shopItems: ["potion", "greaterPotion", "trailRations"], venue: "stall" },
      { type: "magic", name: "The Sand Oracle", x: 13, y: 8, shopItems: ["ether", "aetherTea", "smellingSalts"], venue: "stall" },
    ],
    chunks: [{
      name: "Grand Coliseum", mapData: COLOSSEA_ARENA, spawnX: 10, spawnY: 13,
      shops: [
        { type: "general", name: "Ringside Flasks", x: 2, y: 9, shopItems: ["potion", "ether", "antidote"], venue: "stall" },
        { type: "armor", name: "Trophy Curios", x: 17, y: 9, shopItems: ["ironShield", "leatherArmor"], venue: "stall" },
      ],
    }],
  },
  {
    id: "serenara_city", name: "Serenara", theme: "lagoon",
    floors: { library: 2, home: 2, residence: 3 },
    chunkX: 5, chunkY: 0, tileX: 10, tileY: 7,
    mapData: SERENARA, spawnX: 10, spawnY: 13, connections: bothWays(0, 5, 12, 1, 4, 8),
    shops: [
      { type: "magic", name: "Murano Vials", x: 2, y: 3, shopItems: ["potion", "ether", "greaterPotion"] },
      { type: "bank", name: "Doge's Exchange", x: 15, y: 3, shopItems: [], floors: 3 },
      { type: "weapon", name: "The Bravo's Rapier", x: 2, y: 9, shopItems: ["shortSword", "longSword"] },
      { type: "inn", name: "Palazzo Serena", x: 15, y: 9, shopItems: [], floors: 3 },
    ],
    chunks: [{
      name: "Lagoon Market", mapData: SERENARA_MARKET, spawnX: 10, spawnY: 6,
      shops: [
        { type: "weapon", name: "Guild of Cutlers", x: 4, y: 4, shopItems: ["shortSword", "longSword"], venue: "hall" },
        { type: "armor", name: "Guild of Tailors", x: 4, y: 4, shopItems: ["leatherArmor", "chainMail"], venue: "hall" },
        { type: "magic", name: "Guild of Glass", x: 4, y: 4, shopItems: ["ether", "aetherTea"], venue: "hall" },
        { type: "general", name: "Quayside Catch", x: 13, y: 4, shopItems: ["brookTrout", "silverfin", "saltfin"], venue: "stall" },
        { type: "general", name: "Lantern & Mask", x: 16, y: 4, shopItems: ["potion", "chimaeraWing"], venue: "stall" },
      ],
    }],
  },
  {
    id: "fogmere_city", name: "Fogmere", theme: "gaslight",
    floors: { library: 3, home: 2, residence: 3 },
    chunkX: 5, chunkY: 1, tileX: 13, tileY: 7,
    mapData: FOGMERE, spawnX: 10, spawnY: 13, connections: NORTH_SOUTH,
    shops: [
      { type: "weapon", name: "Harrow Cutlery", x: 3, y: 4, shopItems: ["shortSword", "longSword"], floors: 2 },
      { type: "magic", name: "Tincture & Tonic", x: 7, y: 4, shopItems: ["potion", "ether", "greaterPotion", "smellingSalts"], floors: 2 },
      { type: "general", name: "Pennywhistle Sundries", x: 13, y: 4, shopItems: ["potion", "trapKit", "aetherTea"], floors: 2 },
      { type: "bank", name: "Clocktower Bank", x: 16, y: 4, shopItems: [], floors: 4 },
      { type: "inn", name: "The Lamplighter", x: 4, y: 11, shopItems: [], floors: 3 },
      { type: "armor", name: "Bramwell Outfitters", x: 15, y: 11, shopItems: ["leatherArmor", "chainMail", "ironShield"], floors: 2 },
    ],
    chunks: [{
      name: "Gaslight Market", mapData: FOGMERE_MARKET, spawnX: 10, spawnY: 13,
      shops: [
        { type: "general", name: "Arcade Notions", x: 4, y: 4, shopItems: ["potion", "ether"], venue: "hall", floors: 2 },
        { type: "weapon", name: "Arcade Gunsmith & Bows", x: 4, y: 4, shopItems: ["huntingBow", "shortSword"], venue: "hall", floors: 2 },
        { type: "general", name: "Hot Eel Barrow", x: 9, y: 4, shopItems: ["stormEel", "trailRations"], venue: "stall" },
        { type: "magic", name: "Patent Remedies", x: 12, y: 4, shopItems: ["burnSalve", "thawingTonic", "paralysisRemedy"], venue: "stall" },
        { type: "general", name: "Rag & Bone", x: 15, y: 4, shopItems: ["trapKit", "copperOre"], venue: "stall" },
      ],
    }],
  },
  {
    id: "elderhollow_city", name: "Elderhollow", theme: "roots",
    floors: { library: 2, residence: 2 },
    chunkX: 4, chunkY: 4, tileX: 10, tileY: 7,
    mapData: ELDERHOLLOW, spawnX: 10, spawnY: 13, connections: NORTH_SOUTH,
    shops: [
      { type: "general", name: "Rootcellar Goods", x: 3, y: 4, shopItems: ["potion", "ether", "wildHerbs"] },
      { type: "magic", name: "Sapwright's Still", x: 16, y: 4, shopItems: ["potion", "greaterPotion", "wildHerbs"] },
      { type: "inn", name: "The Burrow", x: 4, y: 11, shopItems: [], floors: 2 },
      { type: "weapon", name: "Knot & Bow", x: 15, y: 11, shopItems: ["huntingBow", "shortSword"] },
    ],
    chunks: [{
      name: "Heartroot Hollow", mapData: ELDERHOLLOW_HEART, spawnX: 10, spawnY: 13,
      shops: [
        { type: "general", name: "Mushroom Ring", x: 3, y: 4, shopItems: ["redcapMushroom", "wildHerbs"], venue: "stall" },
        { type: "armor", name: "Barkweave", x: 16, y: 4, shopItems: ["leatherArmor", "woodenShield"], venue: "stall" },
      ],
    }],
  },
  {
    id: "deepvein_city", name: "Deepvein", theme: "mine",
    chunkX: 7, chunkY: 1, tileX: 10, tileY: 7,
    mapData: DEEPVEIN, spawnX: 10, spawnY: 13,
    connections: [
      ...bothWays(0, 1, 12, 1, 18, 5), ...bothWays(1, 1, 5, 2, 18, 5), ...bothWays(2, 1, 5, 0, 18, 12),
    ],
    shops: [
      { type: "weapon", name: "Pick & Maul", x: 7, y: 4, shopItems: ["warhammer", "greatSword"] },
      { type: "armor", name: "Shorecap Armory", x: 11, y: 4, shopItems: ["chainMail", "plateArmor", "ironShield"] },
      { type: "general", name: "Company Store", x: 16, y: 4, shopItems: ["potion", "trapKit", "trailRations"] },
      { type: "inn", name: "The Canary", x: 6, y: 11, shopItems: [], floors: 2 },
      { type: "bank", name: "Assay Office", x: 13, y: 11, shopItems: [] },
    ],
    chunks: [{
      name: "Crystal Deep", mapData: DEEPVEIN_CRYSTAL, spawnX: 10, spawnY: 8,
      shops: [
        { type: "magic", name: "Geode Cart", x: 5, y: 4, shopItems: ["moonstoneGem", "ether"], venue: "stall" },
        { type: "general", name: "Lampwick Cart", x: 14, y: 4, shopItems: ["potion", "smellingSalts"], venue: "stall" },
      ],
    }, {
      name: "Lower Works", mapData: DEEPVEIN_WORKS, spawnX: 10, spawnY: 9,
      shops: [
        { type: "general", name: "Ore Exchange", x: 9, y: 4, shopItems: ["ironOre", "copperOre"], venue: "stall" },
      ],
    }],
  },
  {
    id: "gravenrest_city", name: "Gravenrest", theme: "necropolis",
    floors: { library: 2 },
    chunkX: 4, chunkY: 7, tileX: 10, tileY: 7,
    mapData: GRAVENREST, spawnX: 10, spawnY: 13, connections: NORTH_SOUTH,
    shops: [
      { type: "magic", name: "The Kind Embalmer", x: 3, y: 4, shopItems: ["potion", "greaterPotion", "antidote"] },
      { type: "armor", name: "Shroud & Mail", x: 16, y: 4, shopItems: ["chainMail", "plateArmor"] },
      { type: "inn", name: "The Penultimate Rest", x: 4, y: 11, shopItems: [], floors: 2 },
      { type: "general", name: "Grave Goods", x: 15, y: 11, shopItems: ["potion", "ether", "trailRations"] },
    ],
    chunks: [{
      name: "Mausoleum Row", mapData: GRAVENREST_ROW, spawnX: 10, spawnY: 13,
      shops: [
        { type: "general", name: "Wreaths by Wilhelmina", x: 4, y: 4, shopItems: ["wildHerbs", "frostbloom"], venue: "stall" },
        { type: "weapon", name: "Secondhand Swords", x: 15, y: 4, shopItems: ["shortSword", "longSword"], venue: "stall" },
      ],
    }],
  },
  {
    id: "thalassar_city", name: "Thalassar", theme: "abyss",
    floors: { library: 2, residence: 2 },
    chunkX: 2, chunkY: 8, tileX: 10, tileY: 7,
    mapData: THALASSAR, spawnX: 10, spawnY: 13, connections: NORTH_SOUTH,
    shops: [
      { type: "weapon", name: "Trident Hall", x: 3, y: 4, shopItems: ["longSword", "greatSword"] },
      { type: "magic", name: "The Pearl Diviner", x: 16, y: 4, shopItems: ["ether", "greaterPotion", "oceanPearl"] },
      { type: "general", name: "Current & Kelp", x: 4, y: 11, shopItems: ["potion", "saltfin", "krakenInk"] },
      { type: "inn", name: "The Slack Tide", x: 15, y: 11, shopItems: [], floors: 2 },
    ],
    chunks: [{
      name: "Pearl Deeps", mapData: THALASSAR_PEARL, spawnX: 10, spawnY: 13,
      shops: [
        { type: "armor", name: "Shellback Stall", x: 5, y: 4, shopItems: ["ironShield", "chainMail"], venue: "stall" },
        { type: "general", name: "Driftline Finds", x: 14, y: 4, shopItems: ["potion", "oceanPearl"], venue: "stall" },
      ],
    }],
  },
];
