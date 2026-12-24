import * as Phaser from "phaser";
import type { Monster } from "../../data/monsters";
import { Terrain } from "../../data/mapTypes";
import { isReducedMotionEnabled } from "../../systems/accessibility";
import { getTimePeriod, TimePeriod } from "../../systems/daynight";
import { artNoise, mixPixelColors as mix, shadePixelColor as shade } from "../../systems/pixelArt";
import { getSceneLight, type SceneLight } from "../../systems/sceneLight";
import {
  createArchwayArt, createBrickArt, createBushArt, createFieldArt, createFlameArt, createFramingArt, createRidgeArt, createRockFaceArt,
  createSlabArt, createTrackArt, createTreeArt, createTuftArt, createWaterArt,
  type RidgeKind, type TreeKind, type TuftKind,
} from "../../systems/standingArt";
import type { WeatherType } from "../../systems/weather";
import { BATTLE_DEPTH, type BattleBiome } from "../battleDepth";
import { addBlurredTexture, addPixelTexture, applyLens, applySceneLight, DepthView, getSoftTexture } from "./depthWorld";
import { addHouse } from "./house";

export interface BattleStageConfig {
  readonly biome: BattleBiome;
  readonly enclosed: boolean;
  readonly timeStep: number;
  readonly weather: WeatherType;
  readonly primaryMonster: Monster;
}

interface BiomeSet {
  readonly ground: number;
  readonly accent: number;
  readonly track: number | null;
  readonly tufts: readonly TuftKind[];
  readonly trees: readonly TreeKind[];
  /** Trunks per row; zero leaves the horizon open. */
  readonly density: number;
  readonly ridge: RidgeKind;
  readonly ridgeColor: number;
  readonly hazeTint?: number;
  readonly rocks: number;
}

const SETS: Readonly<Record<BattleBiome, BiomeSet>> = {
  grass: { ground: 0x5f8a44, accent: 0x93b85a, track: 0xa58a5f, tufts: ["grass", "flower", "grass", "pebble"], trees: ["broadleaf"], density: 3, ridge: "trees", ridgeColor: 0x4c7d5c, rocks: 3 },
  forest: { ground: 0x4a7440, accent: 0x86a94e, track: 0x8b7450, tufts: ["grass", "fern", "flower", "fern"], trees: ["broadleaf", "broadleaf", "dark"], density: 7, ridge: "trees", ridgeColor: 0x3a6d55, hazeTint: 0x9fd0b8, rocks: 3 },
  deep_forest: { ground: 0x34593c, accent: 0x5f8c4c, track: 0x5e5340, tufts: ["fern", "fern", "grass"], trees: ["dark", "dark", "broadleaf"], density: 9, ridge: "trees", ridgeColor: 0x24514a, hazeTint: 0x4f9488, rocks: 4 },
  sand: { ground: 0xcfae70, accent: 0xe9d094, track: 0xb8935a, tufts: ["dry", "pebble", "bone", "dry"], trees: ["cactus", "palm"], density: 2, ridge: "dunes", ridgeColor: 0xd0a566, hazeTint: 0xf0cf98, rocks: 5 },
  tundra: { ground: 0xc3d5df, accent: 0xf4fbff, track: 0x9fb6c4, tufts: ["snow", "snow", "pebble"], trees: ["snowPine"], density: 6, ridge: "peaks", ridgeColor: 0x8fadc4, hazeTint: 0xd8ecf6, rocks: 4 },
  swamp: { ground: 0x4c5f42, accent: 0x7d8a4c, track: 0x44483a, tufts: ["reed", "reed", "fern", "bone"], trees: ["dead", "dead", "dark"], density: 6, ridge: "trees", ridgeColor: 0x3d5a4c, hazeTint: 0x93ab84, rocks: 2 },
  volcanic: { ground: 0x4a3a38, accent: 0x7a4a38, track: 0x33282a, tufts: ["ember", "pebble", "ember"], trees: ["dead"], density: 2, ridge: "spires", ridgeColor: 0x4a2a2c, hazeTint: 0xb0452c, rocks: 9 },
  canyon: { ground: 0xa4714c, accent: 0xcf9d70, track: 0xc08f62, tufts: ["dry", "pebble", "bone"], trees: ["cactus"], density: 1, ridge: "mesa", ridgeColor: 0xa9583b, hazeTint: 0xe2a77c, rocks: 9 },
  dungeon: { ground: 0x5a626b, accent: 0x6e767e, track: null, tufts: ["pebble", "pebble", "pebble", "pebble", "bone"], trees: [], density: 0, ridge: "peaks", ridgeColor: 0x1a222b, rocks: 0 },
  city: { ground: 0x9c9079, accent: 0xb7ac92, track: null, tufts: [], trees: ["broadleaf"], density: 1, ridge: "trees", ridgeColor: 0x5b7f72, rocks: 0 },
  sea: { ground: 0xc9b27c, accent: 0xe9d9a8, track: null, tufts: ["pebble", "dry"], trees: ["palm"], density: 2, ridge: "peaks", ridgeColor: 0x5b88a3, hazeTint: 0xa9d6e4, rocks: 5 },
};

/** Fighters stand on z = 0; the lens sits low behind them and looks slightly down. */
const CAMERA = { y: 4.9, z: 16.2, pitch: -0.165, fov: 35 } as const;
const FIGHT_HALF_WIDTH = 8;

/** Places a seeded value in [0, 1) without touching gameplay randomness. */
function scatter(index: number, salt: number): number {
  return (artNoise(index, salt, 1511) % 4096) / 4096;
}

const MOTES = 48;

/** The lit 3D set behind a battle, with out-of-focus framing in front of the fighters. */
export class BattleStage {
  private readonly world: Phaser.GameObjects.World3D;
  private readonly framing: Phaser.GameObjects.Image[] = [];
  private readonly shafts: Array<{ readonly mesh: Phaser.GameObjects.Mesh3D; readonly alpha: number }> = [];
  private readonly motes: Phaser.GameObjects.Billboard3D[] = [];
  private water: Phaser.GameObjects.Mesh3D | null = null;
  private active: Phaser.GameObjects.Sprite | null = null;
  private time = 0;

  private constructor(private readonly scene: Phaser.Scene, private readonly view: DepthView, config: BattleStageConfig) {
    this.world = view.world;
    view.image.setName("battle-stage");
    this.build(config);
    if (isReducedMotionEnabled() || view.quality === "lite") view.setStill(true);
    else scene.events.on(Phaser.Scenes.Events.UPDATE, this.update, this);
  }

  /** Null without WebGL, where the painted backdrop is used instead. */
  public static create(scene: Phaser.Scene, config: BattleStageConfig): BattleStage | null {
    const { width, height } = scene.cameras.main;
    const view = DepthView.create(scene, width, height, BATTLE_DEPTH.farSky - 1, "still");
    return view ? new BattleStage(scene, view, config) : null;
  }

  /** A bright rim marks whose turn it is. */
  public setActive(sprite: Phaser.GameObjects.Sprite | null): void {
    if (sprite === this.active) return;
    if (this.active?.active) this.active.filters?.external.clear();
    this.active = sprite;
    if (!sprite || this.view.quality === "lite") return;
    sprite.enableFilters();
    sprite.filters?.external.addGlow(0xbff2ff, 3, 0, 1, false, 8, 8);
  }

  public destroy(): void {
    this.setActive(null);
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.update, this);
    for (const image of this.framing) image.destroy();
    this.framing.length = 0;
    this.view.destroy();
  }

  private update(_time: number, delta: number): void {
    this.time += delta / 1000;
    this.world.camera.setPosition(Math.sin(this.time * 0.23) * 0.22, CAMERA.y + Math.sin(this.time * 0.31) * 0.05, CAMERA.z);
    this.shafts.forEach(({ mesh, alpha }, index) => mesh.setAlpha(alpha * (0.78 + Math.sin(this.time * 0.6 + index * 1.7) * 0.22)));
    this.driftMotes();
    this.water?.setTextureScroll(this.time * 0.012, this.time * 0.02);
    for (const [index, image] of this.framing.entries()) {
      if (image.name === "battle-framing") image.setAngle(Number(image.getData("rest")) + Math.sin(this.time * 0.8 + index * 2) * 1.1);
    }
  }

  private build(config: BattleStageConfig): void {
    const { world } = this;
    const { biome, enclosed } = config;
    const set = SETS[biome];
    const period = enclosed ? TimePeriod.Dungeon : getTimePeriod(config.timeStep);
    const light = getSceneLight(period, config.weather, set.hazeTint);
    applySceneLight(world, light, 17, enclosed ? 44 : 58);
    world.camera.setPerspective(CAMERA.fov, 1, 140).setPosition(0, CAMERA.y, CAMERA.z).setRotation(CAMERA.pitch, 0, 0);
    if (this.view.quality === "full") world.setShadows(34, 1024, 0.55).setGlow(1.5, 1.1);

    this.addGround(biome, set);
    if (enclosed) this.addHall(biome, set, light);
    else {
      this.addHorizon(set, light);
      if (biome === "city") this.addStreet(light);
    }
    this.addTrees(biome, set, enclosed);
    this.addRocks(biome, set);
    this.addTufts(set);
    if (biome === "volcanic") this.addLava();
    this.addBossSet(config.primaryMonster.id, light);
    this.addShafts(light, enclosed);
    if (!isReducedMotionEnabled()) this.addMotes(biome, light);
    if (this.view.quality === "full") this.addFraming(biome, set, enclosed, light);
    applyLens(this.view, { blur: 0.55, saturation: 0.16 });
  }

  private addGround(biome: BattleBiome, set: BiomeSet): void {
    const { world } = this;
    if (biome === "dungeon" || biome === "city") {
      const key = addPixelTexture(this.scene, `stage_slabs_${biome}`, () => createSlabArt(set.ground, biome === "city" ? 29 : 11));
      world.addPlane(0, 0, -14, 88, 64, key).setTextureRepeat(22, 16);
      return;
    }
    const field = addPixelTexture(this.scene, `stage_field_${biome}`, () => createFieldArt(set.ground, 71, set.accent));
    if (biome === "sea") {
      const water = addPixelTexture(this.scene, "stage_water", () => createWaterArt());
      this.water = world.addPlane(0, -0.35, -40, 160, 80, water).setTextureRepeat(20, 10).setReflection(0.35);
      world.addPlane(0, 0, 6, 88, 18, field).setTextureRepeat(11, 2.25);
      const shore = addPixelTexture(this.scene, "stage_shore", () => createTrackArt(0xe6f4ee, 5));
      for (let part = -2; part <= 2; part++) world.addPlane(part * 16, -0.02, -3.4, 16, 2.4, shore).setAlpha(0.9);
      return;
    }
    world.addPlane(0, 0, -14, 96, 64, field).setTextureRepeat(12, 8);
    if (set.track !== null) {
      const track = addPixelTexture(this.scene, `stage_track_${biome}`, () => createTrackArt(set.track!, 9));
      for (let part = -2; part <= 2; part++) world.addPlane(part * 16, 0.01, 0.2, 16, 4.6, track);
    }
  }

  private addHorizon(set: BiomeSet, light: SceneLight): void {
    for (const [layer, z, height, fade] of [[0, -58, 17, 0.62], [1, -44, 11, 0.36]] as const) {
      const color = mix(set.ridgeColor, light.haze, fade);
      const key = addPixelTexture(this.scene, `stage_ridge_${set.ridge}_${color.toString(16)}_${layer}`,
        () => createRidgeArt(layer === 0 && set.ridge === "trees" ? "peaks" : set.ridge, color, light.haze, layer * 31 + 7));
      for (let part = -1; part <= 1; part++) {
        // Already painted into the haze, so the far fog must not flatten it again.
        this.world.addQuad(part * 60 + layer * 14, height / 2 - 0.6, z, 60, height, key).setLighting(false).setCastShadow(false);
      }
    }
  }

  private addTrees(biome: BattleBiome, set: BiomeSet, enclosed: boolean): void {
    if (enclosed || set.trees.length === 0) return;
    // Palms keep to the beach, and street trees to the sides of the view.
    const rows = biome === "sea" ? [-1.6] : [-5.5, -9, -13.5, -19, -26];
    rows.forEach((z, row) => {
      const count = set.density + row * Math.ceil(set.density / 3);
      const reach = 11 + row * 5;
      for (let index = 0; index < count; index++) {
        const seed = row * 40 + index;
        const slot = count === 1 ? (row % 2 ? 0.86 : 0.12) : (index + 0.5) / count;
        let x = (slot * 2 - 1) * reach + (scatter(seed, 1) - 0.5) * reach / count * 1.4;
        // A clearing stays open around the fighters, so trunks never sit on a face.
        if (row === 0 && Math.abs(x) < FIGHT_HALF_WIDTH * 0.62) x = Math.sign(x || 1) * (FIGHT_HALF_WIDTH * 0.62 + scatter(seed, 2) * 4);
        const kind = set.trees[artNoise(seed, 3) % set.trees.length]!;
        const variant = artNoise(seed, 5) % 3;
        if (biome === "sea" || biome === "city") x = Math.sign(x || 1) * (10 + scatter(seed, 2) * 3);
        const small = kind === "cactus" ? 0.42 : kind === "dead" ? 0.8 : 1;
        const height = (8.5 + scatter(seed, 4) * 3.5) * small;
        this.addStanding(`stage_tree_${kind}_${variant}`, () => createTreeArt(kind, variant, 136, 184), x, z + scatter(seed, 6) * 1.6, height, 136 / 184, seed % 2 === 0);
      }
    });
    if (biome === "forest" || biome === "deep_forest") {
      for (let index = 0; index < 14; index++) {
        this.addStanding(`stage_bush_${biome}_${index % 3}`, () => createBushArt(set.trees[0]!, index % 3),
          (index / 13 * 2 - 1) * 15, -5 - scatter(index, 9) * 7, 1.5 + scatter(index, 8), 1.6, index % 2 === 0);
      }
    }
  }

  private addStanding(key: string, create: Parameters<typeof addPixelTexture>[2], x: number, z: number, height: number, ratio: number, flip: boolean): void {
    addPixelTexture(this.scene, key, create);
    this.world.addBillboard(x, -0.05, z, key).setSize(height * ratio, height).setFlip(flip, false).setCastShadow(true);
    this.world.addPlane(x, 0.02, z + 0.1, height * ratio * 0.62, height * 0.18, getSoftTexture(this.scene, "blob")).setTransparent(true).setLighting(false);
  }

  private addRocks(biome: BattleBiome, set: BiomeSet): void {
    if (set.rocks === 0) return;
    const key = addPixelTexture(this.scene, `stage_rock_${biome}`, () => createRockFaceArt(biome === "tundra" ? 0x9db8c8 : mix(set.ridgeColor, 0x8a8478, 0.45), 17));
    for (let index = 0; index < set.rocks; index++) {
      const side = index % 2 ? 1 : -1;
      const x = side * (8.5 + scatter(index, 21) * 9);
      const z = -3 - scatter(index, 22) * 17;
      const size = 0.7 + scatter(index, 23) * 1.7;
      const tall = biome === "volcanic" || biome === "canyon" ? 1.5 + scatter(index, 24) * 2.6 : 0.8;
      this.world.addMesh(x, size * tall * 0.32, z, tall > 1.4 ? "cone6flat" : "sphere7flat", key)
        .setSize(size * 1.7, size * tall * 1.5, size * 1.4).setRotation(0, scatter(index, 25) * 6, (scatter(index, 26) - 0.5) * 0.3);
    }
  }

  private addTufts(set: BiomeSet): void {
    if (set.tufts.length === 0) return;
    for (let index = 0; index < (set.track === null ? 34 : 74); index++) {
      const kind = set.tufts[artNoise(index, 31) % set.tufts.length]!;
      const variant = artNoise(index, 33) % 3;
      const x = (scatter(index, 34) * 2 - 1) * 13;
      const z = 6.5 - scatter(index, 35) ** 1.3 * 17;
      // Growth keeps off the beaten track.
      if (set.track !== null && Math.abs(z - 0.2) < 1.7 && kind !== "pebble") continue;
      const key = addPixelTexture(this.scene, `stage_tuft_${kind}_${variant}`, () => createTuftArt(kind, variant));
      const size = 0.5 + scatter(index, 36) * 0.42;
      this.world.addBillboard(x, -0.03, z, key).setSize(size * 1.2, size).setFlip(index % 2 === 0, false);
    }
  }

  private addLava(): void {
    const key = addPixelTexture(this.scene, "stage_lava", () => createTrackArt(0xff7a24, 23));
    for (const [x, z, width, depth, turn] of [[-8.6, -3.2, 9, 1, 0.5], [7.8, -4.6, 11, 1.2, -0.36], [0.5, -8.5, 13, 1.4, 0.12], [9, 4.4, 6, 0.7, 0.8]] as const) {
      this.world.addPlane(x, 0.02, z, width, depth, key).setRotation(0, turn, 0).setLighting(false).setGlow(1);
    }
    this.world.addLight(-7, 1, -3, 9, 0xff6a2a, 1.5);
    this.world.addLight(8, 1, -4, 9, 0xff7a30, 1.5);
  }

  private addHall(biome: BattleBiome, set: BiomeSet, light: SceneLight): void {
    const { world } = this;
    const tone = biome === "tundra" ? 0x86a9bc : biome === "volcanic" ? 0x6d4a40 : 0x59636c;
    const brick = addPixelTexture(this.scene, `stage_brick_${biome}`, () => createBrickArt(tone));
    world.addQuad(0, 6, -15, 52, 12, brick).setTextureRepeat(13, 3);
    for (const side of [-1, 1]) {
      world.addWall(side * 15, side > 0 ? -15 : 10, side * 15, side > 0 ? 10 : -15, 12, 0, brick).setTextureRepeat(6, 3).setDoubleSided(true);
    }
    for (const [index, [x, z]] of ([[-11, -11], [-4, -11.5], [4, -11.5], [11, -11], [-11.8, -4], [11.8, -4]] as const).entries()) {
      world.addBox(x, 5.5, z, 1.5, 11, 1.5, brick).setTextureRepeat(1, 7);
      world.addBox(x, 0.35, z, 2, 0.7, 2, brick);
      if (index < 4 || index % 2 === 0) this.addTorch(x + (x < 0 ? 0.9 : -0.9), 3.1, z + 0.95, index < 5);
    }
    // An archway of distant light gives the eye somewhere to go.
    const arch = addPixelTexture(this.scene, `stage_archway_${biome}`, () => createArchwayArt(tone, mix(light.sun, set.accent, 0.3)));
    world.addQuad(0, 3.5, -14.9, 5.6, 7, arch).setLighting(false).setGlow(0.35);
    world.addLight(0, 3, -11, 14, light.sun, 1.3);
  }

  private addTorch(x: number, y: number, z: number, lit: boolean): void {
    const flame = addPixelTexture(this.scene, "stage_flame", createFlameArt);
    this.world.addBox(x, y - 0.45, z, 0.16, 0.8, 0.16).setTint(0x4a3526);
    this.world.addBillboard(x, y - 0.1, z, flame).setSize(0.5, 0.8).setLighting(false).setGlow(1);
    this.world.addBillboard(x, y - 1.6, z + 0.1, getSoftTexture(this.scene, "glow")).setSize(3.8, 3.8)
      .setTint(0xff9a48).setAlpha(0.42).setLighting(false).setTransparent(true).setBlendMode(Phaser.BlendModes.ADD);
    if (lit) this.world.addLight(x, y, z + 0.6, 13, 0xffa050, 2.2);
  }

  private addStreet(light: SceneLight): void {
    for (let index = 0; index < 7; index++) {
      const near = index % 2 === 0;
      addHouse(this.world, {
        id: `stage-${index}`, x: (index - 3) * 6.4, z: near ? -11 : -15, width: 5.2, depth: 4.4,
        floors: 1 + artNoise(index, 77) % 3, biome: Terrain.Grass, scale: 1.55, lamps: light.lamps, door: true,
      });
    }
    for (const side of [-1, 1]) {
      for (const z of [-4.4, 3.2]) {
        this.world.addBox(side * 9.6, 1.7, z, 0.14, 3.4, 0.14).setTint(0x30353d);
        this.world.addBox(side * 9.6, 3.55, z, 0.42, 0.5, 0.42).setTint(light.lamps > 0.3 ? 0xffe2a0 : 0xc9c4a4).setLighting(false).setGlow(light.lamps);
      }
      if (light.lamps > 0.3) this.world.addLight(side * 9, 3.4, -3.6, 11, 0xffc070, light.lamps * 1.5);
    }
  }

  private addBossSet(bossId: string, light: SceneLight): void {
    const { world } = this;
    if (bossId === "cryptLich") {
      world.addLight(4, 2, -4, 12, 0xa35cff, 1.8);
      world.addLight(-5, 3, -7, 9, 0x5a7dff, 1.1);
    } else if (bossId === "frostWarden" || bossId === "troll") {
      const ice = bossId === "frostWarden";
      const rock = addPixelTexture(this.scene, `stage_spike_${bossId}`, () => createRockFaceArt(ice ? 0x9fd6ec : 0x59606a, 41));
      for (let index = 0; index < 12; index++) {
        const length = 2.4 + scatter(index, 51) * 3;
        world.addMesh((index / 11 * 2 - 1) * 13, 9.4 - length / 2, -7 - scatter(index, 52) * 6, "cone6flat", rock)
          .setSize(1.1, length, 1.1).setRotation(Math.PI, 0, 0);
      }
      if (ice) world.addLight(3, 3, -3, 12, 0x8fdcff, 1.3);
    } else if (bossId === "infernoForgemaster" || bossId === "volcanicWyrm") {
      world.addLight(2, 4, -7, 16, 0xff5a20, 2);
    } else if (bossId === "kraken") {
      const skin = addPixelTexture(this.scene, "stage_tentacle", () => createRockFaceArt(0x6a4a94, 61));
      for (const [x, z, height, lean] of [[-10, -6, 6, 0.3], [10.5, -7, 7.5, -0.34], [6, -13, 6, 0.2], [-5, -14, 5, -0.2]] as const) {
        world.addMesh(x, height / 2 - 0.5, z, "cone8", skin).setSize(1.5, height, 1.5).setRotation(0, 0, lean);
      }
    } else if (bossId === "canyonDrake") {
      const stone = addPixelTexture(this.scene, "stage_arch", () => createRockFaceArt(0xb06a45, 67));
      for (const side of [-1, 1]) world.addBox(side * 9, 4, -9, 3.4, 8, 3, stone).setTextureRepeat(1, 2);
      world.addBox(0, 8.4, -9, 22, 2.2, 3, stone).setTextureRepeat(6, 1);
    }
    if (light.lamps > 0.9) world.addLight(-6, 5, 5, 15, light.sun, 0.7);
  }

  private addShafts(light: SceneLight, enclosed: boolean): void {
    if (light.shaftAlpha <= 0.02) return;
    const key = getSoftTexture(this.scene, "shaft");
    const spots = enclosed ? [[-4, -6, 3], [5, -8, 3.4]] as const : [[-7.5, -7, 4.6], [-2, -11, 5.4], [4.5, -6.5, 3.8], [9.5, -12, 5]] as const;
    for (const [index, [x, z, width]] of spots.entries()) {
      const alpha = light.shaftAlpha * 1.7 * (0.75 + scatter(index, 61) * 0.5);
      this.shafts.push({ alpha, mesh: this.world.addQuad(x, 6.2, z, width, 17, key).setRotation(0, 0, -0.42).setTint(light.shaft)
        .setLighting(false).setTransparent(true).setBlendMode(Phaser.BlendModes.ADD).setAlpha(alpha) });
    }
  }

  private addMotes(biome: BattleBiome, light: SceneLight): void {
    const ember = biome === "volcanic";
    // Phaser's emitter draws from the shared random stream that decides battles, so these drift on their own.
    const glow = getSoftTexture(this.scene, "glow");
    const tint = ember ? 0xff8a3c : biome === "tundra" ? 0xffffff : light.shaft;
    for (let index = 0; index < MOTES; index++) {
      const size = 0.06 + scatter(index, 41) * 0.1;
      this.motes.push(this.world.addBillboard(0, 0, 0, glow).setSize(size, size).setTint(tint)
        .setLighting(false).setTransparent(true).setBlendMode(Phaser.BlendModes.ADD));
    }
    this.driftMotes();
  }

  private driftMotes(): void {
    for (const [index, mote] of this.motes.entries()) {
      const life = (this.time * (0.1 + scatter(index, 43) * 0.08) + scatter(index, 47)) % 1;
      mote.setPosition((scatter(index, 53) - 0.5) * 24 + Math.sin(life * 6 + index) * 0.5, 0.2 + scatter(index, 59) * 4 + life * 1.2,
        (scatter(index, 61) - 0.5) * 12 - 2).setAlpha(Math.sin(life * Math.PI) * 0.9);
    }
  }

  /** Large dark shapes hugging the corners, magnified smoothly so they read as out of focus. */
  private addFraming(biome: BattleBiome, set: BiomeSet, enclosed: boolean, light: SceneLight): void {
    const { width, height } = this.scene.cameras.main;
    const leafy = !enclosed && set.density >= 3;
    const shadow = mix(leafy ? 0x1d4a30 : enclosed ? 0x0a0e13 : shade(set.ground, -90), light.haze, 0.12);
    const kind = leafy ? "leaves" : "rock";
    const key = `stage_framing_${kind}_${shadow.toString(16)}`;
    addBlurredTexture(this.scene, key, () => createFramingArt(kind, shadow));
    const corners = leafy
      ? [[-26, height + 34, 1.3, 14, false], [width + 30, height + 40, 1.4, -12, true], [-34, 34, 1.1, 128, false], [width + 30, 20, 1.2, -130, true]] as const
      : [[-34, height + 38, 1.1, 8, false], [width + 40, height + 46, 1.2, -8, true]] as const;
    for (const [x, y, scale, angle, flip] of corners) {
      this.framing.push(this.scene.add.image(x, y, key).setOrigin(0.5, 0.72).setScale(scale).setAngle(angle).setFlipX(flip)
        .setAlpha(0.94).setDepth(BATTLE_DEPTH.actionParticles - 5).setScrollFactor(0).setData("rest", angle).setName(leafy ? "battle-framing" : "battle-framing-still"));
    }
    this.framing.push(this.scene.add.image(0, 0, getSoftTexture(this.scene, "vignette")).setOrigin(0, 0).setDisplaySize(width, height)
      .setDepth(BATTLE_DEPTH.actionParticles - 4).setScrollFactor(0).setName("battle-vignette"));
  }
}
