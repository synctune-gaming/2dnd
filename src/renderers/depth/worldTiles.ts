import * as Phaser from "phaser";
import { MAP_HEIGHT, MAP_WIDTH, Terrain, type CityBuildingData, type CityTheme } from "../../data/mapTypes";
import { isWalkable } from "../../data/map";
import { debugLog, TILE_SIZE } from "../../config";
import { artNoise, PixelSurface, shadePixelColor as shade } from "../../systems/pixelArt";
import { getPropModelKey, getTerrainModelKey } from "../../systems/propModels";
import {
  createArchwayArt, createBrickArt, createFlameArt, createRockFaceArt, createTreeArt, createTuftArt, createWaterArt,
  lightRamp, type TreeKind, type TuftKind,
} from "../../systems/standingArt";
import { getWallColor, groundFor, parseTerrainArtKey, WORLD_ART_COLORS, type TerrainArtSpec } from "../../systems/terrainArt";
import { getTorchTiles } from "../dungeonLighting";
import { getOrCreateArtTexture } from "../terrainTextures";
import type { PlaceKind } from "../../systems/worldShot";
import { addPixelTexture, getSoftTexture } from "./depthWorld";
import { addHouse, type HouseModel } from "./house";
import { SolidProp } from "./propMesh";

/** What the flat map renderer knows about the place it just drew. */
export interface PlaceSource {
  readonly kind: PlaceKind;
  readonly map: readonly (readonly Terrain[])[];
  readonly ground: Terrain;
  readonly theme?: CityTheme;
  readonly level: number;
  readonly buildings: readonly CityBuildingData[];
  readonly explored: (x: number, y: number) => boolean;
}

/** Something tall enough to hide the hero; it fades while it does. */
interface Occluder {
  readonly left: number;
  readonly right: number;
  /** Nearest edge to the lens. */
  readonly front: number;
  readonly back: number;
  readonly height: number;
  setOpacity(alpha: number): void;
}

interface TileModel {
  key: string;
  readonly parts: Array<{ destroy(): void }>;
  occluder: Occluder | null;
}

/** Ground painted past the map edge, so the lens never finds the end of the world. */
const SKIRT = { left: 7, right: 7, top: 9, bottom: 5 } as const;
const COLUMNS = MAP_WIDTH + SKIRT.left + SKIRT.right;
const ROWS = MAP_HEIGHT + SKIRT.top + SKIRT.bottom;
const WATER_LEVEL = -0.28;
const OUTER_WALL = 1.6;
const INNER_WALL = 0.95;
const LOW_WALL = 0.5;
const FADED = 0.32;
/** Outer wall lines every furnished room is built with. */
const ROOM = { left: 2, top: 2, right: 17, bottom: 13 } as const;

const isWater = (terrain: Terrain): boolean => terrain === Terrain.Water || terrain === Terrain.River || terrain === Terrain.Gondola;
const isWall = (terrain: Terrain): boolean => terrain === Terrain.DungeonWall || terrain === Terrain.CityWall || terrain === Terrain.GiantRoot;
const ARCHES = new Set<Terrain>([Terrain.CityExit, Terrain.CityGate, Terrain.DungeonExit, Terrain.ArenaGate]);
/** How far behind its front edge an archway's posts stand. */
const ARCH_DEPTH = 0.55;
/** Terrain whose painted tile already lies flat. */
const WILD = new Set<Terrain>([
  Terrain.Grass, Terrain.Sand, Terrain.Tundra, Terrain.Swamp, Terrain.Volcanic, Terrain.Canyon, Terrain.Path,
  Terrain.Forest, Terrain.DeepForest, Terrain.Mountain, Terrain.Water, Terrain.River,
]);
const FLAT = new Set<Terrain>([
  Terrain.Grass, Terrain.Sand, Terrain.Path, Terrain.DungeonFloor, Terrain.Tundra, Terrain.Swamp, Terrain.Volcanic, Terrain.Canyon,
  Terrain.CityFloor, Terrain.CityPath, Terrain.Carpet, Terrain.ShopFloor, Terrain.CropField, Terrain.IceHole, Terrain.Bridge, Terrain.Rail,
  Terrain.CityStairs, Terrain.DungeonStairs, Terrain.Boss, Terrain.DungeonBoss, Terrain.Town,
]);
const GROWTH: Partial<Record<Terrain, readonly TuftKind[]>> = {
  [Terrain.Grass]: ["grass", "flower"], [Terrain.Forest]: ["fern", "grass"], [Terrain.DeepForest]: ["fern"],
  [Terrain.Sand]: ["dry", "pebble"], [Terrain.Tundra]: ["snow", "pebble"], [Terrain.Swamp]: ["reed", "fern"],
  [Terrain.Volcanic]: ["ember", "pebble"], [Terrain.Canyon]: ["dry", "pebble"], [Terrain.CityFloor]: ["grass", "flower"],
};

function treeKind(terrain: Terrain, ground: Terrain): TreeKind {
  if (terrain === Terrain.Cactus) return "cactus";
  if (ground === Terrain.Tundra) return "snowPine";
  if (ground === Terrain.Swamp || ground === Terrain.Volcanic) return "dead";
  if (ground === Terrain.Sand) return "palm";
  return terrain === Terrain.DeepForest ? "dark" : "broadleaf";
}

/** Top, tall side and low side in one texture, so every wall of a place draws together. */
type WallStyle = "brick" | "hedge" | "root" | "plaster";

function createWallArt(kind: WallStyle, color: number): PixelSurface {
  const art = new PixelSurface(64, 128);
  const side = kind === "brick" ? createBrickArt(color) : null;
  for (let y = 0; y < 128; y++) {
    const top = y < 32;
    for (let x = 0; x < 64; x++) {
      const noise = artNoise(x, y, 1301) % 32;
      if (top) {
        const joint = kind === "brick" && (x % 32 === 0 || y % 16 === 0);
        art.pixel(x, y, shade(color, (joint ? -26 : 14) + (noise < 4 ? -10 : noise > 28 ? 12 : 0)));
      } else if (kind === "plaster") {
        const beam = y < 38 || y > 100 || x % 32 < 3;
        art.pixel(x, y, beam ? shade(0x6b4a33, y % 7 === 0 ? 14 : noise - 16) : shade(0xd9c39a, noise < 3 ? -12 : -Math.round((y - 38) / 6)));
      } else if (side) {
        const offset = ((y - 32) % 64 * 64 + x) * 4;
        const [red = 0, green = 0, blue = 0] = side.pixels.subarray(offset, offset + 3);
        art.pixel(x, y, shade(red << 16 | green << 8 | blue, y < 36 ? 24 : -Math.round((y - 32) / 7)));
      }
    }
  }
  if (kind === "hedge" || kind === "root") {
    const ramp = lightRamp(color);
    for (let index = 0; index < 420; index++) {
      const x = artNoise(index, 3, 1303) % 64;
      const y = artNoise(index, 5, 1307) % 128;
      const tone = ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(ramp.length * (0.78 - (y < 32 ? 0 : (y - 32) / 150)) - artNoise(index, 7) % 2)))]!;
      if (kind === "hedge") art.ellipse(x, y, 4, 3, tone);
      else if (index % 3 === 0) art.line(x, y, x + Math.round(Math.sin(index) * 5), Math.min(127, y + 34), tone, 4);
    }
  }
  return art;
}

/** Turns painted map tiles into ground, water, cliffs, walls, trees and houses. */
export class WorldTiles {
  private readonly ground: Phaser.Textures.CanvasTexture;
  private readonly groundKey: string;
  private readonly tiles: TileModel[] = [];
  private readonly houses: Array<{ readonly model: HouseModel; readonly occluder: Occluder }> = [];
  private readonly fixtures: Phaser.GameObjects.Mesh3D[] = [];
  private readonly lights: Phaser.GameObjects.Light3D[] = [];
  private water: Phaser.GameObjects.Mesh3D | null = null;
  private fixtureKey = "";
  private lamps = 0;
  private faded = new Set<Occluder>();

  public constructor(
    private readonly scene: Phaser.Scene, private readonly world: Phaser.GameObjects.World3D,
    private readonly source: PlaceSource, private readonly rich: boolean,
  ) {
    this.groundKey = "depth_ground";
    if (scene.textures.exists(this.groundKey)) scene.textures.remove(this.groundKey);
    const ground = scene.textures.createCanvas(this.groundKey, COLUMNS * TILE_SIZE, ROWS * TILE_SIZE);
    if (!ground) throw new Error("[depth] Cannot create the ground texture.");
    this.ground = ground;
    world.addPlane((MAP_WIDTH + SKIRT.right - SKIRT.left) / 2, 0, (MAP_HEIGHT + SKIRT.bottom - SKIRT.top) / 2, COLUMNS, ROWS, this.groundKey);
    if (this.hasWater()) {
      const key = addPixelTexture(scene, "world_water", () => createWaterArt(0x2f80a4));
      this.water = world.addPlane(MAP_WIDTH / 2, WATER_LEVEL, MAP_HEIGHT / 2, 120, 120, key).setTextureRepeat(30, 30).setReflection(rich ? 0.3 : 0);
    }
    this.addSurround();
  }

  private hasWater(): boolean {
    return this.source.map.some((row) => row.some(isWater));
  }

  private terrainAt(x: number, y: number): Terrain {
    const row = this.source.map[Math.max(0, Math.min(MAP_HEIGHT - 1, y))]!;
    return row[Math.max(0, Math.min(MAP_WIDTH - 1, x))]!;
  }

  /** Height of the surface a figure stands on. */
  public surfaceAt(x: number, z: number): number {
    return isWater(this.terrainAt(Math.floor(x), Math.floor(z))) ? WATER_LEVEL : 0;
  }

  /** Redraws only tiles whose painted texture changed; returns whether anything did. */
  public sync(keys: readonly (readonly string[])[]): boolean {
    let changed = false;
    for (let row = 0; row < ROWS; row++) {
      for (let column = 0; column < COLUMNS; column++) {
        const x = column - SKIRT.left;
        const y = row - SKIRT.top;
        const key = keys[Math.max(0, Math.min(MAP_HEIGHT - 1, y))]?.[Math.max(0, Math.min(MAP_WIDTH - 1, x))] ?? "tile_fog";
        const index = row * COLUMNS + column;
        const tile = this.tiles[index] ??= { key: "", parts: [], occluder: null };
        if (tile.key === key) continue;
        for (const part of tile.parts) part.destroy();
        tile.parts.length = 0;
        if (tile.occluder) this.faded.delete(tile.occluder);
        tile.occluder = null;
        tile.key = key;
        this.buildTile(tile, x, y);
        changed = true;
      }
    }
    if (changed) {
      this.ground.refresh();
      this.syncFixtures();
    }
    return changed;
  }

  private paint(x: number, y: number, key: string | null, color = 0): void {
    const { context } = this.ground;
    const left = (x + SKIRT.left) * TILE_SIZE;
    const top = (y + SKIRT.top) * TILE_SIZE;
    context.clearRect(left, top, TILE_SIZE, TILE_SIZE);
    if (key) {
      context.drawImage(this.scene.textures.get(key).getSourceImage() as CanvasImageSource, left, top, TILE_SIZE, TILE_SIZE);
    } else {
      context.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
      context.fillRect(left, top, TILE_SIZE, TILE_SIZE);
    }
  }

  /** Different grounds meet in a ragged line instead of along the grid. */
  private blendEdges(x: number, y: number, terrain: Terrain): void {
    const { context } = this.ground;
    const left = (x + SKIRT.left) * TILE_SIZE;
    const top = (y + SKIRT.top) * TILE_SIZE;
    for (const [side, [dx, dy]] of ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).entries()) {
      const neighbour = this.terrainAt(x + dx, y + dy);
      if (neighbour === terrain || !WILD.has(neighbour) || isWater(neighbour) || neighbour === Terrain.Path) continue;
      const ground = groundFor(neighbour);
      const image = this.scene.textures.get(`tile_${ground}`).getSourceImage() as CanvasImageSource;
      for (let step = 0; step < TILE_SIZE; step += 2) {
        const reach = 2 + artNoise(x * TILE_SIZE + step >> 2, y * 4 + side, 1459) % 7 + artNoise(x + step, y + side, 1471) % 3;
        const [px, py, width, height] = side === 0 ? [step, 0, 2, reach] : side === 2 ? [step, TILE_SIZE - reach, 2, reach]
          : side === 1 ? [TILE_SIZE - reach, step, reach, 2] : [0, step, reach, 2];
        context.drawImage(image, px, py, width, height, left + px, top + py, width, height);
      }
    }
  }

  /** Floor under art that has none of its own, borrowed from the neighbouring ground. */
  private floorSpec(spec: TerrainArtSpec | null): TerrainArtSpec {
    const { ground, theme, kind } = this.source;
    if (kind === "dungeon") return { terrain: Terrain.DungeonFloor, ground, variant: 0, edges: 0 };
    if (kind === "room") return { terrain: Terrain.ShopFloor, ground, variant: 0, edges: 0 };
    return { terrain: Terrain.CityFloor, ground: spec?.ground ?? ground, variant: spec?.variant ?? 0, edges: 0, ...(theme ? { theme } : {}) };
  }

  private buildTile(tile: TileModel, x: number, y: number): void {
    const { kind } = this.source;
    const inside = x >= 0 && y >= 0 && x < MAP_WIDTH && y < MAP_HEIGHT;
    const { key } = tile;
    if (key === "tile_fog" || (!inside && (kind === "dungeon" || kind === "room"))) {
      if (kind === "room" && inside) {
        this.addCap(x, x + 1, y, y + 1, y >= ROOM.bottom ? LOW_WALL : OUTER_WALL, tile);
        return;
      }
      const dark = kind === "dungeon" || kind === "room";
      this.paint(x, y, null, dark ? 0x05070a : 0x33464c);
      if (!dark) this.addMist(tile, x, y);
      return;
    }
    const spec = parseTerrainArtKey(key);
    if (!inside && (kind === "city" || !spec || !WILD.has(spec.terrain))) {
      this.addOutskirts(tile, x, y, spec);
      return;
    }
    if (!spec) {
      if (key === "tile_chest_open" || key === "tile_quest_barrier" || key === `tile_${Terrain.MinorTreasure}`) {
        this.paint(x, y, getOrCreateArtTexture(this.scene, this.floorSpec(null)));
        this.addProp(tile, getPropModelKey(key, 1, 1), x, y);
      } else this.paint(x, y, key);
      return;
    }
    const { terrain } = spec;
    if (isWater(terrain)) {
      this.ground.context.clearRect((x + SKIRT.left) * TILE_SIZE, (y + SKIRT.top) * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      this.addBank(tile, x, y, spec);
      if (terrain === Terrain.Gondola) this.addProp(tile, getTerrainModelKey(spec), x, y, WATER_LEVEL);
      return;
    }
    if (isWall(terrain)) {
      this.paint(x, y, getOrCreateArtTexture(this.scene, this.floorSpec(spec)));
      this.addWall(tile, x, y, spec);
      return;
    }
    const layered = groundFor(terrain) !== terrain;
    if (terrain === Terrain.Forest || terrain === Terrain.DeepForest || terrain === Terrain.Cactus) {
      this.paint(x, y, getOrCreateArtTexture(this.scene, { ...spec, layer: "ground" }));
      this.addTrees(tile, x, y, treeKind(terrain, spec.ground));
      return;
    }
    if (terrain === Terrain.Mountain || terrain === Terrain.Dungeon) {
      this.paint(x, y, getOrCreateArtTexture(this.scene, { ...this.floorSpec(spec), theme: undefined }));
      this.addPeak(tile, x, y, spec);
      return;
    }
    if (FLAT.has(terrain)) {
      this.paint(x, y, key);
      if (kind === "world" && inside) this.blendEdges(x, y, terrain);
      this.addGrowth(tile, x, y, terrain === Terrain.CityFloor || terrain === Terrain.Town ? spec.ground : terrain);
      return;
    }
    if (terrain === Terrain.Flower) {
      this.paint(x, y, getOrCreateArtTexture(this.scene, { ...spec, layer: "ground" }));
      for (let index = 0; index < 3; index++) this.addTuft(tile, x, y, "flower", index);
      return;
    }
    this.paint(x, y, getOrCreateArtTexture(this.scene, layered ? { ...spec, layer: "ground" } : this.floorSpec(spec)));
    this.addProp(tile, getTerrainModelKey(spec), x, y);
  }

  /** Country beyond the city wall, and plain ground where the map edge has something built on it. */
  private addOutskirts(tile: TileModel, x: number, y: number, spec: TerrainArtSpec | null): void {
    const { kind, ground, theme } = this.source;
    this.paint(x, y, getOrCreateArtTexture(this.scene, { terrain: Terrain.CityFloor, ground: spec?.ground ?? ground, variant: artNoise(x, y, 7) % 3, edges: 0, ...(theme ? { theme } : {}) }));
    // Nothing tall stands between the lens and the south wall.
    if (kind !== "city" || y >= MAP_HEIGHT) return;
    const seed = artNoise(x, y, 1451);
    if (theme === "mine" || theme === "abyss") {
      this.addPeak(tile, x, y, { terrain: Terrain.Mountain, ground, variant: 0, edges: 0 });
    } else if (seed % 5 < 2) this.addTrees(tile, x, y, treeKind(Terrain.Forest, ground));
  }

  /** Unexplored land lies under low cloud. */
  private addMist(tile: TileModel, x: number, y: number): void {
    if ((x + y) % 2 !== 0 && !this.rich) return;
    const seed = artNoise(x, y, 1409);
    tile.parts.push(this.world.addBillboard(x + 0.5 + (seed % 7 - 3) / 12, -0.25, y + 0.8, getSoftTexture(this.scene, "puff"))
      .setSize(2.5, 1.7 + seed % 5 * 0.12).setTint(0xa9bcc4).setAlpha(0.82).setLighting(false).setTransparent(true));
  }

  private addProp(tile: TileModel, key: string | null, x: number, y: number, base = 0): void {
    if (!key) {
      debugLog("[depth] no model for tile", { key: tile.key, x, y });
      return;
    }
    const prop = new SolidProp(this.world, key);
    // An archway in a side wall faces along the wall's opening.
    const sideways = ARCHES.has(parseTerrainArtKey(tile.key)?.terrain ?? Terrain.Grass) && isWall(this.terrainAt(x, y - 1)) && isWall(this.terrainAt(x, y + 1));
    tile.parts.push(sideways ? prop.place(x + 0.5 + ARCH_DEPTH, base, y + 0.5, Math.PI / 2) : prop.place(x + 0.5, base, y + 1));
  }

  private addBank(tile: TileModel, x: number, y: number, spec: TerrainArtSpec): void {
    const north = this.terrainAt(x, y - 1);
    if (isWater(north) || north === Terrain.Bridge) return;
    const stone = spec.context === "street";
    const color = stone ? 0x8f8674 : shade(WORLD_ART_COLORS[spec.ground] ?? 0x7d6a4a, -34);
    const key = addPixelTexture(this.scene, `world_bank_${color.toString(16)}`, () => createRockFaceArt(color, 5));
    tile.parts.push(this.world.addQuad(x + 0.5, WATER_LEVEL, y + 0.001, 1, 0.56, key));
  }

  private getWallStyle(spec: TerrainArtSpec): { readonly style: WallStyle; readonly color: number } {
    const { kind, ground } = this.source;
    const style = kind === "room" ? "plaster" : spec.terrain === Terrain.GiantRoot ? "root"
      : spec.terrain === Terrain.DungeonWall && ground === Terrain.DeepForest ? "hedge" : "brick";
    const color = style === "root" ? 0x80603e : style === "hedge" ? 0x3f6e3c : style === "plaster" ? 0x7a5a40 : getWallColor(spec);
    return { style, color };
  }

  /** Solid wall as far as the lens reaches, where there would only be darkness. */
  /** The flat top of a wall, for the solid rock or masonry around a place. */
  private addCap(left: number, right: number, back: number, front: number, height: number, tile?: TileModel): void {
    const { style, color } = this.getWallStyle({ terrain: Terrain.DungeonWall, ground: this.source.ground, variant: 0, edges: 0 });
    const key = addPixelTexture(this.scene, `world_cap_${style}_${color.toString(16)}`, () => {
      const wall = createWallArt(style, color);
      const cap = new PixelSurface(64, 32);
      cap.pixels.set(wall.pixels.subarray(0, cap.pixels.length));
      return cap;
    });
    const cap = this.world.addPlane((left + right) / 2, height, (back + front) / 2, right - left, front - back, key)
      .setTextureRepeat(right - left, front - back).setTint(0x8c8c94);
    tile?.parts.push(cap);
  }

  private addSurround(): void {
    if (this.source.kind !== "dungeon" && this.source.kind !== "room") return;
    const reach = 24;
    this.addCap(-reach, MAP_WIDTH + reach, -reach, 0, OUTER_WALL);
    this.addCap(-reach, 0, 0, MAP_HEIGHT, OUTER_WALL);
    this.addCap(MAP_WIDTH, MAP_WIDTH + reach, 0, MAP_HEIGHT, OUTER_WALL);
    this.addCap(-reach, MAP_WIDTH + reach, MAP_HEIGHT, MAP_HEIGHT + SKIRT.bottom, LOW_WALL);
  }

  private addWall(tile: TileModel, x: number, y: number, spec: TerrainArtSpec): void {
    const { style, color } = this.getWallStyle(spec);
    const key = addPixelTexture(this.scene, `world_wall_${style}_${color.toString(16)}`, () => createWallArt(style, color));
    const texture = this.scene.textures.get(key);
    if (!texture.has("top")) {
      texture.add("top", 0, 0, 0, 64, 32);
      texture.add("side", 0, 0, 32, 64, 96);
      texture.add("low", 0, 0, 32, 64, 28);
    }
    // A wall in front of open floor is cut low, like a stage set, so it never hides whoever stands behind it.
    const north = this.terrainAt(x, y - 1);
    const open = y > 0 && !isWall(north);
    const room = this.source.kind === "room";
    const outer = room ? y <= ROOM.top || x <= ROOM.left || x >= ROOM.right : y === 0 || x === 0 || x === MAP_WIDTH - 1;
    const height = open || (room && y >= ROOM.bottom) ? LOW_WALL : outer ? OUTER_WALL : INNER_WALL;
    tile.parts.push(this.world.addBox(x + 0.5, height / 2, y + 0.5, 1, height, 1, key, ["top", "top", open ? "low" : "side"]));
  }

  private addTrees(tile: TileModel, x: number, y: number, kind: TreeKind): void {
    const seed = artNoise(x, y, 1423);
    const count = kind === "cactus" ? 1 : this.rich ? 2 : 1;
    const parts: Phaser.GameObjects.Billboard3D[] = [];
    let tallest = 0;
    for (let index = 0; index < count; index++) {
      const variant = (seed >>> index * 3) % 3;
      const key = `world_tree_${kind}_${variant}`;
      addPixelTexture(this.scene, key, () => createTreeArt(kind, variant, 68, 92));
      const height = (kind === "cactus" ? 1.25 : 2.15) + (seed >>> 5 + index) % 5 * 0.12;
      const side = count === 1 ? 0 : index ? 0.3 : -0.27;
      const tree = this.world.addBillboard(x + 0.5 + side + (seed % 5 - 2) * 0.03, -0.05, y + 0.28 + index * 0.2, key)
        .setSize(height * 68 / 92, height).setFlip((seed >>> index & 1) === 1, false).setCastShadow(true);
      parts.push(tree);
      tile.parts.push(this.world.addPlane(x + 0.5 + side, 0.015, y + 0.34 + index * 0.2, 1, 0.44, getSoftTexture(this.scene, "blob")).setTransparent(true).setLighting(false));
      tallest = Math.max(tallest, height);
    }
    tile.parts.push(...parts);
    tile.occluder = {
      left: x - 0.35, right: x + 1.35, front: y + 0.5, back: y + 0.28, height: tallest,
      setOpacity: (alpha) => { for (const tree of parts) tree.setAlpha(alpha); },
    };
  }

  private addPeak(tile: TileModel, x: number, y: number, spec: TerrainArtSpec): void {
    const seed = artNoise(x, y, 1427);
    const { theme } = this.source;
    const snowy = spec.ground === Terrain.Tundra && !theme;
    const color = theme === "abyss" ? 0x3f7f8a : spec.ground === Terrain.Sand || spec.ground === Terrain.Canyon ? 0xa9805a : spec.ground === Terrain.Volcanic ? 0x5d4a48 : 0x837f78;
    const snowLine = snowy ? 0.55 : spec.terrain === Terrain.Mountain && !theme && seed % 3 === 0 ? 0.28 : 0;
    const key = addPixelTexture(this.scene, `world_rock_${color.toString(16)}_${snowLine}`, () => createRockFaceArt(color, 13, 64, snowLine));
    const entrance = spec.terrain === Terrain.Dungeon;
    const open = isWalkable(this.terrainAt(x, y - 1)) && y > 0;
    const height = entrance ? 1.7 : open ? 1.05 : 1.75 + seed % 6 * 0.17;
    const add = (dx: number, dz: number, width: number, tall: number, turn: number): void => {
      tile.parts.push(this.world.addMesh(x + 0.5 + dx, tall / 2 - 0.08, y + 0.5 + dz, "cone6flat", key).setSize(width, tall, width).setRotation(0, turn, 0));
    };
    add(0, -0.05, 1.75, height, seed % 7);
    add(-0.36, 0.14, 0.95, height * 0.55, seed % 5);
    add(0.38, 0.1, 1, height * 0.64, seed % 3);
    if (!entrance) return;
    const arch = addPixelTexture(this.scene, "world_cave", () => createArchwayArt(0x8d8574, 0x1c2a3c));
    tile.parts.push(this.world.addQuad(x + 0.5, 0.62, y + 0.99, 1.04, 1.3, arch).setLighting(false));
  }

  private addGrowth(tile: TileModel, x: number, y: number, ground: Terrain): void {
    const kinds = GROWTH[ground];
    if (!kinds || this.source.kind === "room") return;
    const seed = artNoise(x, y, 1433);
    const count = seed % 5 < 2 ? 0 : this.rich ? 1 + seed % 3 : 1;
    for (let index = 0; index < count; index++) this.addTuft(tile, x, y, kinds[(seed >>> index * 2) % kinds.length]!, index);
  }

  private addTuft(tile: TileModel, x: number, y: number, kind: TuftKind, index: number): void {
    const seed = artNoise(x * 7 + index, y, 1439);
    const variant = seed % 3;
    const key = addPixelTexture(this.scene, `stage_tuft_${kind}_${variant}`, () => createTuftArt(kind, variant));
    const size = 0.36 + seed % 5 * 0.035;
    tile.parts.push(this.world.addBillboard(x + 0.12 + (seed >>> 4) % 77 / 100, -0.02, y + 0.12 + (seed >>> 9) % 60 / 100, key)
      .setSize(size * 1.2, size).setFlip((seed & 1) === 1, false));
  }

  /** Houses, torches and lamps follow what is explored rather than one painted tile. */
  private syncFixtures(): void {
    const { source } = this;
    const buildings = source.buildings.filter((building) => source.explored(building.x, building.y));
    const torches = source.kind === "dungeon" ? getTorchTiles(source.map, source.level, source.explored) : [];
    const lamps: Array<{ readonly x: number; readonly y: number; readonly terrain: Terrain }> = [];
    if (source.kind === "city") {
      source.map.forEach((row, y) => row.forEach((terrain, x) => {
        if ((terrain === Terrain.GasLamp || terrain === Terrain.Brazier || terrain === Terrain.Crystal) && source.explored(x, y)) lamps.push({ x, y, terrain });
      }));
    }
    const key = [...buildings.map(({ id }) => id), ...torches.map(({ x, y }) => `${x}:${y}`), ...lamps.map(({ x, y }) => `${x}.${y}`)].join();
    if (key === this.fixtureKey) return;
    this.fixtureKey = key;
    this.clearFixtures();
    for (const building of buildings) {
      const model = addHouse(this.world, {
        id: building.id, kind: building.kind, x: building.x + building.width / 2, z: building.y + building.height - 0.06,
        width: building.width - 0.16, depth: building.height - 0.3, floors: building.floors ?? 1, biome: source.ground, theme: source.theme,
        scale: 1, lamps: this.lamps, door: !!building.door, ...(building.door ? { doorOffset: building.door.x + 0.5 - building.x - 0.08 } : {}),
      });
      this.houses.push({ model, occluder: {
        left: building.x - 0.2, right: building.x + building.width + 0.2, front: building.y + building.height, back: building.y,
        height: model.height, setOpacity: (alpha) => model.setOpacity(alpha),
      } });
    }
    const flame = addPixelTexture(this.scene, "stage_flame", createFlameArt);
    const glow = getSoftTexture(this.scene, "glow");
    for (const { x, y } of torches) {
      this.fixtures.push(
        this.world.addBox(x + 0.5, 0.78, y + 1.06, 0.07, 0.3, 0.07).setTint(0x4a3526),
        this.world.addBillboard(x + 0.5, 0.9, y + 1.08, flame).setSize(0.25, 0.4).setLighting(false).setGlow(1),
        this.world.addBillboard(x + 0.5, 0.15, y + 1.12, glow).setSize(1.8, 1.8).setTint(0xff9a48).setAlpha(0.4)
          .setLighting(false).setTransparent(true).setBlendMode(Phaser.BlendModes.ADD),
      );
      this.lights.push(this.world.addLight(x + 0.5, 1.1, y + 1.5, 4.6, 0xffa254, 1.7));
    }
    for (const { x, y, terrain } of lamps) {
      const color = terrain === Terrain.Crystal ? 0x9fe6ef : terrain === Terrain.Brazier ? 0xff9a4a : 0xffd98a;
      this.lights.push(this.world.addLight(x + 0.5, 1.5, y + 1, 4.4, color, this.lamps * 1.5));
    }
    this.setLamps(this.lamps);
  }

  public setLamps(lamps: number): void {
    this.lamps = lamps;
    for (const { model } of this.houses) model.setLamps(lamps);
    if (this.source.kind === "city") for (const light of this.lights) light.intensity = lamps * 1.5;
  }

  /** Whatever stands between the lens and the hero turns to glass until the hero steps out. */
  public reveal(x: number, z: number, slope: number): boolean {
    const next = new Set<Occluder>();
    const check = (occluder: Occluder): void => {
      // Roofs reach this far up the screen, so that is how much ground behind them is hidden.
      const shade3d = occluder.height / slope;
      if (x > occluder.left && x < occluder.right && z < occluder.front - 0.05 && z > occluder.back - shade3d) next.add(occluder);
    };
    for (const { occluder } of this.houses) check(occluder);
    for (const { occluder } of this.tiles) if (occluder) check(occluder);
    let changed = false;
    for (const occluder of this.faded) if (!next.has(occluder)) { occluder.setOpacity(1); changed = true; }
    for (const occluder of next) if (!this.faded.has(occluder)) { occluder.setOpacity(FADED); changed = true; }
    this.faded = next;
    return changed;
  }

  public animate(seconds: number): void {
    this.water?.setTextureScroll(seconds * 0.02, seconds * 0.035);
  }

  public get hasMotion(): boolean {
    return this.water !== null;
  }

  private clearFixtures(): void {
    for (const { model, occluder } of this.houses) {
      this.faded.delete(occluder);
      model.destroy();
    }
    this.houses.length = 0;
    for (const fixture of this.fixtures) fixture.destroy();
    this.fixtures.length = 0;
    for (const light of this.lights) this.world.removeLight(light);
    this.lights.length = 0;
  }

  /** The world owns and destroys its meshes; only the painted ground outlives it. */
  public destroy(): void {
    this.faded.clear();
    this.tiles.length = 0;
    this.scene.textures.remove(this.groundKey);
  }
}
