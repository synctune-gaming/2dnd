/**
 * MapRenderer — renders the tile map, weather particles, biome decorations,
 * and day/night tinting for overworld, dungeon, and city views.
 */

import * as Phaser from "phaser";
import {
  MAP_WIDTH,
  MAP_HEIGHT,
  getChunk,
  getDungeon,
  getDungeonConnectionAt,
  getDungeonLevelMap,
  getCity,
  getCityChunk,
  getChestAt,
  getTownBiome,
  hasSparkleAt,
  getCityConnectionAt,
  isCityPassage,
  Terrain,
  type CityChunk,
  type WorldChunk,
} from "../data/map";
import { getTimePeriod, TimePeriod, PERIOD_TINT } from "../systems/daynight";
import { getBlockedQuestEntranceAt } from "../systems/quests";
import { getSecretIslands } from "../systems/islandAccess";
import { WeatherType, WEATHER_TINT, type WeatherState } from "../systems/weather";
import { getAccessibilityPreferences, isReducedMotionEnabled } from "../systems/accessibility";
import { getCityServiceId, getCityShopSignLabel } from "../systems/cityServices";
import { createCityServiceSignArt } from "../systems/cityServiceIcons";
import { getWalkthroughRugTiles } from "../systems/citySurface";
import { getMinimapBounds } from "../systems/minimap";
import type { PlayerState } from "../systems/player";
import type { CityRenderer } from "./city";
import { TILE_SIZE } from "../config";
import { layoutAnchoredLabels } from "../systems/layout";
import type { LayoutRect } from "../systems/layout";
import { getScaledBounds, subscribeOverlayReflow } from "../managers/layout";
import { createOverlayContainer } from "../utils/ui";
import { getOrCreateCityTerrainTexture, getOrCreateTerrainTexture, getDungeonArtGround } from "./terrainTextures";
import { InteriorRenderer } from "./interior";
import { getInteriorPropTexture } from "./interiorTextures";
import { DungeonLightingRenderer } from "./dungeonLighting";
import { renderCityLandmarks } from "./cityLandmarks";
import { renderCityBuildings } from "./buildings";
import { AmbienceRenderer } from "./ambience";
import { CityDepthRenderer } from "./cityDepth";
import { getCityGround, getCityThemeLook } from "../systems/cityThemes";
import { planAmbientLife } from "../systems/ambientLife";
import { createSignpostArt } from "../systems/cityArt";
import { getSignpostTiles } from "../systems/regions";
import { getWorldCityArtProfile } from "../systems/worldCityArt";
import { WorldCityRenderer, getWorldCityGroundTexture } from "./worldCities";
import { createPixelTexture } from "./pixelTexture";
import { WorldView, type MapPoint } from "./depth/worldView";
import type { PlaceSource } from "./depth/worldTiles";

const STREET_LIGHTS: ReadonlyMap<Terrain, number> = new Map([
  [Terrain.GasLamp, 0xffe39a], [Terrain.Brazier, 0xff9a4a], [Terrain.Crystal, 0x9fe6ef],
]);

/** Shop-type → carpet texture key. */
const SHOP_CARPET_TEX: Record<string, string> = {
  weapon: "tile_carpet_weapon",
  armor: "tile_carpet_armor",
  general: "tile_carpet_general",
  magic: "tile_carpet_magic",
  bank: "tile_carpet_bank",
  inn: "tile_carpet_inn",
  stable: "tile_carpet_general",
};

/**
 * Blend two 0xRRGGBB tint values, weighting the first (day/night) at 75%
 * and the second (weather) at 25%.
 */
function blendTints(a: number, b: number): number {
  const rA = (a >> 16) & 0xff, gA = (a >> 8) & 0xff, bA = a & 0xff;
  const rB = (b >> 16) & 0xff, gB = (b >> 8) & 0xff, bB = b & 0xff;
  const r = Math.round(rA * 0.75 + rB * 0.25);
  const g = Math.round(gA * 0.75 + gB * 0.25);
  const bl = Math.round(bA * 0.75 + bB * 0.25);
  return (r << 16) | (g << 8) | bl;
}

function multiplyTints(a: number, b: number): number {
  const channel = (shift: number): number => Math.round((((a >> shift) & 0xff) * ((b >> shift) & 0xff)) / 0xff) << shift;
  return channel(16) | channel(8) | channel(0);
}

/** Short direction shown beside a passage when the hero is near it. */
function getPassageLabel(terrain: Terrain, chunk: CityChunk, destination: CityChunk | undefined): string {
  if (terrain === Terrain.CityStairs) return (destination?.interior?.floor ?? 0) > (chunk.interior?.floor ?? 0) ? "UP" : "DOWN";
  return terrain === Terrain.CityGate ? "ENTER" : "RIDE";
}

/** Biome decoration particle configs keyed by terrain. */
const DECO_CREATURES: Record<number, { texture: string; config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig }> = {
  [Terrain.Flower]: {
    texture: "particle_butterfly",
    config: {
      lifespan: 3000,
      speed: { min: 8, max: 20 },
      angle: { min: 200, max: 340 },
      scale: { start: 0.9, end: 0.4 },
      alpha: { start: 0.9, end: 0.2 },
      quantity: 1,
      frequency: 1200,
      gravityY: -5,
    },
  },
  [Terrain.Cactus]: {
    texture: "particle_snake",
    config: {
      lifespan: 4000,
      speedX: { min: -8, max: 8 },
      speedY: { min: -2, max: 2 },
      scale: { start: 0.8, end: 0.8 },
      alpha: { start: 0.85, end: 0.0 },
      quantity: 1,
      frequency: 3000,
      gravityY: 0,
    },
  },
  [Terrain.Geyser]: {
    texture: "particle_smoke",
    config: {
      lifespan: 2000,
      speedY: { min: -30, max: -60 },
      speedX: { min: -6, max: 6 },
      scale: { start: 0.5, end: 1.8 },
      alpha: { start: 0.7, end: 0.0 },
      quantity: 1,
      frequency: 400,
      gravityY: -8,
    },
  },
  [Terrain.Mushroom]: {
    texture: "particle_mosquito",
    config: {
      lifespan: 2500,
      speed: { min: 10, max: 25 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.7, end: 0.3 },
      alpha: { start: 0.9, end: 0.15 },
      quantity: 1,
      frequency: 900,
      gravityY: 0,
    },
  },
};

export class MapRenderer {
  private scene: Phaser.Scene;
  tileSprites: Phaser.GameObjects.Sprite[][] = [];
  private weatherParticles: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private stormLightningTimer: Phaser.Time.TimerEvent | null = null;
  private labelLayer: Phaser.GameObjects.Container | null = null;
  private labelRows: Array<{
    object: Phaser.GameObjects.Text | Phaser.GameObjects.Image; id: string; x: number; y: number; maxWidth: number;
    banner: Phaser.GameObjects.Graphics | null;
  }> = [];
  private labelObstructions: readonly LayoutRect[] = [];
  private readonly interiors: InteriorRenderer;
  private readonly dungeonLighting: DungeonLightingRenderer;
  private readonly worldCities: WorldCityRenderer;
  private insideRoom = false;
  /** Roots, rock or sea overhead keep the weather out of a street. */
  private sheltered = false;
  private themeLight = 0xffffff;
  private readonly cityDepth: CityDepthRenderer;
  biomeDecoEmitters: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private surfaceSprites: Phaser.GameObjects.Sprite[] = [];
  private buildingGraphics: Phaser.GameObjects.Graphics[] = [];
  private bakedTextureKeys: string[] = [];
  private bakeSequence = 0;
  private readonly ambience: AmbienceRenderer;
  /** Location/period/weather the ambient life was planned for; null forces a re-plan. */
  private lifeKey: string | null = null;
  private lifeMap: readonly (readonly Terrain[])[] | null = null;
  private lifeSeed = 0;
  private lifeExplored: (x: number, y: number) => boolean = () => false;
  private lifecycleBound = false;
  private placedSignposts = new Set<string>();
  private lastTint = 0xffffff;

  /** The lit 3D view of this map, or null where only the flat one can be drawn. */
  world: WorldView | null = null;

  constructor(
    scene: Phaser.Scene, private readonly interactInterior: (id: string) => void,
    private readonly getHero: () => MapPoint | null = () => null,
  ) {
    this.scene = scene;
    this.interiors = new InteriorRenderer(scene);
    this.dungeonLighting = new DungeonLightingRenderer(scene);
    this.worldCities = new WorldCityRenderer(scene);
    this.ambience = new AmbienceRenderer(scene);
    this.cityDepth = new CityDepthRenderer(scene);
  }

  // ── Public API ──────────────────────────────────────────────────────────

  /**
   * Render the tile map for the current location (overworld chunk, dungeon, or city).
   * Clears all previous tile sprites before drawing.
   */
  renderMap(
    player: PlayerState,
    defeatedBosses: Set<string>,
    isExplored: (x: number, y: number) => boolean,
    cityRenderer: CityRenderer,
    timeStep: number = 0,
  ): void {
    if (!this.lifecycleBound) {
      this.lifecycleBound = true;
      this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        this.clearSurfaces();
        this.ambience.destroy();
        this.closeWorld();
      });
    }
    this.closeWorld();
    this.clearSurfaces();
    this.placedSignposts.clear();
    this.lifeMap = null;
    this.interiors.clear();
    this.dungeonLighting.clear();
    this.worldCities.clear();
    this.insideRoom = false;
    this.sheltered = false;
    this.themeLight = 0xffffff;
    this.labelLayer?.destroy(true);
    this.labelLayer = null;
    this.labelRows = [];
    this.labelObstructions = player.position.inCity ? [this.getMinimapBounds(player)] : [];
    // Clear old tile sprites
    for (const row of this.tileSprites) {
      for (const sprite of row) sprite.destroy();
    }
    this.tileSprites = [];

    for (const emitter of this.biomeDecoEmitters) emitter.destroy();
    this.biomeDecoEmitters = [];
    this.ambience.clear();
    this.lifeKey = null;

    // ── Dungeon interior ──
    if (player.position.inDungeon) {
      this.renderDungeon(player, isExplored);
      return;
    }

    // ── City interior ──
    if (player.position.inCity) {
      this.renderCity(player, isExplored, cityRenderer, timeStep);
      return;
    }

    // ── Overworld ──
    this.renderOverworld(player, defeatedBosses, isExplored);
  }

  private openWorld(source: PlaceSource): void {
    this.world = WorldView.create(this.scene, source, () => this.tileSprites, this.getHero, () => this.reflowMapLabels());
  }

  private closeWorld(): void {
    this.world?.destroy();
    this.world = null;
  }

  private clearSurfaces(): void {
    this.cityDepth.clear();
    for (const sprite of this.surfaceSprites) sprite.destroy();
    this.surfaceSprites = [];
    for (const graphics of this.buildingGraphics) graphics.destroy();
    this.buildingGraphics = [];
    for (const key of this.bakedTextureKeys) {
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    }
    this.bakedTextureKeys = [];
  }

  private claimBakedTexture(name: string): string {
    const key = `city-buildings-${name}-${++this.bakeSequence}`;
    this.bakedTextureKeys.push(key);
    return key;
  }

  /** Bake vector building layers into sprites so the shared day/night tint reaches them. */
  private bakeBuildingLayers(layers: readonly Phaser.GameObjects.Graphics[]): void {
    for (const layer of layers) {
      const key = this.claimBakedTexture(layer.name);
      layer.generateTexture(key, MAP_WIDTH * TILE_SIZE, MAP_HEIGHT * TILE_SIZE);
      this.surfaceSprites.push(this.scene.add.sprite(0, 0, key).setOrigin(0, 0)
        .setDepth(layer.depth).setName(layer.name));
      layer.destroy();
    }
  }

  private addMapLabel(
    object: Phaser.GameObjects.Text | Phaser.GameObjects.Image, id: string, maxWidth = 160, serviceBanner = false,
  ): void {
    if (!this.labelLayer) {
      this.labelLayer = createOverlayContainer(this.scene, "map-labels", 15, {
        x: 0, y: 0, width: MAP_WIDTH * TILE_SIZE, height: MAP_HEIGHT * TILE_SIZE,
      });
      const unsubscribe = subscribeOverlayReflow(this.scene, () => this.reflowMapLabels());
      this.labelLayer.once(Phaser.GameObjects.Events.DESTROY, unsubscribe);
    }
    object.setData("layoutId", id);
    const banner = serviceBanner ? this.scene.add.graphics()
      .setData("layoutId", `${id}-banner`).setData("layoutAllowOverlapWith", [id]) : null;
    if (banner) {
      object.setData("layoutAllowOverlapWith", [`${id}-banner`]);
      this.labelLayer.add(banner);
    }
    this.labelRows.push({ object, id, x: object.x, y: object.y, maxWidth, banner });
    this.labelLayer.add(object);
    this.reflowMapLabels();
  }

  private reflowMapLabels(): void {
    const viewport = { x: 0, y: 0, width: MAP_WIDTH * TILE_SIZE, height: MAP_HEIGHT * TILE_SIZE };
    const rows = this.labelRows.map((row) => {
      if (!this.world || row.id.endsWith("-location-name")) return { ...row, shown: true };
      // Signs hang above the tile they were painted over.
      const { x, y } = this.world.toScreen({ x: row.x, y: row.y + TILE_SIZE }, 1.35);
      return { ...row, x, y, shown: x > 0 && x < viewport.width && y > 0 && y < viewport.height };
    });
    rows.forEach(({ object, x, y, maxWidth, shown, banner }) => {
      object.setVisible(shown);
      banner?.setVisible(shown);
      object.setPosition(x, y);
      if (object instanceof Phaser.GameObjects.Text) {
        object.setWordWrapWidth(
          maxWidth - (object.padding.left ?? 0) - (object.padding.right ?? 0) - object.style.strokeThickness, true,
        );
      }
    });
    const visible = rows.filter(({ shown }) => shown);
    const layout = layoutAnchoredLabels(visible.map(({ object, id }) => ({
      id, bounds: getScaledBounds(object),
    })), viewport, 4, this.labelObstructions);
    layout.forEach((item, index) => {
      const { object, banner } = visible[index]!;
      const bounds = getScaledBounds(object);
      object.setPosition(object.x + item.bounds.x - bounds.x, object.y + item.bounds.y - bounds.y);
      if (object instanceof Phaser.GameObjects.Image) object.setData("layoutBounds", getScaledBounds(object));
      if (banner) {
        const placed = getScaledBounds(object);
        const contrast = getAccessibilityPreferences().highContrast;
        banner.setData("layoutBounds", placed).clear()
          .fillStyle(contrast ? 0x000000 : 0x253d3b).fillRect(placed.x, placed.y, placed.width, placed.height)
          .lineStyle(1, contrast ? 0xffffff : 0xd1b780)
          .strokeRect(placed.x + 1, placed.y + 1, placed.width - 2, placed.height - 2)
          .fillStyle(0xd1b780).fillRect(placed.x + 4, placed.y + 2, 2, 2)
          .fillRect(placed.x + placed.width - 6, placed.y + 2, 2, 2);
      }
    });
  }

  private getMinimapBounds(player: PlayerState): LayoutRect {
    return getMinimapBounds({
      x: 0, y: 0, width: this.scene.cameras.main.width, height: this.scene.cameras.main.height,
    }, player.position.x, player.position.y);
  }

  /**
   * Update tile sprites for newly revealed tiles without full re-render.
   */
  revealTileSprites(
    player: PlayerState,
    isExplored: (x: number, y: number) => boolean,
  ): void {
    if (player.position.inDungeon) {
      this.revealDungeonTiles(player, isExplored);
    } else if (player.position.inCity) {
      const bounds = this.getMinimapBounds(player);
      if (bounds.x !== this.labelObstructions[0]?.x) {
        this.labelObstructions = [bounds];
        this.reflowMapLabels();
      }
      this.revealCityTiles(player, isExplored);
      this.cityDepth.update(player.position.x, player.position.y);
    } else {
      this.revealOverworldTiles(player, isExplored);
    }
  }

  /** Apply a color tint to all map tiles based on time period + weather. */
  applyDayNightTint(player: PlayerState, timeStep: number, weatherState: WeatherState): void {
    const period = player.position.inDungeon ? TimePeriod.Dungeon : getTimePeriod(timeStep);
    const dayTint = PERIOD_TINT[period];
    const weatherTint = WEATHER_TINT[weatherState.current];
    const tint = this.insideRoom ? 0xffefd2
      : multiplyTints(blendTints(dayTint, this.sheltered ? 0xffffff : weatherTint), this.themeLight);
    for (const row of this.tileSprites) {
      for (const sprite of row) {
        sprite.setTint(tint);
      }
    }
    for (const sprite of this.surfaceSprites) sprite.setTint(tint);
    this.lastTint = tint;
    this.world?.setLight(period, weatherState.current, this.sheltered, this.themeLight === 0xffffff ? undefined : this.themeLight);
    this.ambience.applyPeriod(this.insideRoom ? TimePeriod.Day : period);
    const key = `${this.lifeSeed}|${period}|${weatherState.current}`;
    if (this.lifeMap && key !== this.lifeKey) {
      this.lifeKey = key;
      this.ambience.clearLife();
      this.ambience.addLife(planAmbientLife({
        map: this.lifeMap, explored: this.lifeExplored, period, weather: weatherState.current,
        seed: this.lifeSeed, reducedMotion: isReducedMotionEnabled(),
      }));
    }
  }

  /** Create or update weather particle effects based on current weather. */
  updateWeatherParticles(weatherState: WeatherState): void {
    // Destroy existing emitter
    if (this.weatherParticles) {
      this.weatherParticles.destroy();
      this.weatherParticles = null;
    }
    // Stop lightning timer
    if (this.stormLightningTimer) {
      this.stormLightningTimer.destroy();
      this.stormLightningTimer = null;
    }

    const w = MAP_WIDTH * TILE_SIZE;
    const h = MAP_HEIGHT * TILE_SIZE;
    const weather = this.insideRoom || this.sheltered ? WeatherType.Clear : weatherState.current;

    if (weather === WeatherType.Clear) return;

    const configs: Record<string, () => Phaser.GameObjects.Particles.ParticleEmitter> = {
      [WeatherType.Rain]: () =>
        this.scene.add.particles(0, -20, "particle_rain", {
          x: { min: 0, max: w },
          quantity: 4,
          lifespan: 2200,
          speedY: { min: 220, max: 360 },
          speedX: { min: -20, max: -40 },
          scale: { start: 1, end: 0.5 },
          alpha: { start: 0.9, end: 0.25 },
          frequency: 16,
        }),
      [WeatherType.Snow]: () =>
        this.scene.add.particles(0, -20, "particle_snow", {
          x: { min: 0, max: w },
          quantity: 2,
          lifespan: 8000,
          speedY: { min: 40, max: 80 },
          speedX: { min: -25, max: 25 },
          scale: { start: 1, end: 0.3 },
          alpha: { start: 0.95, end: 0.1 },
          frequency: 50,
        }),
      [WeatherType.Sandstorm]: () =>
        this.scene.add.particles(w + 10, 0, "particle_sand", {
          y: { min: 0, max: h },
          quantity: 6,
          lifespan: 2400,
          speedX: { min: -450, max: -280 },
          speedY: { min: -30, max: 50 },
          scale: { start: 1.3, end: 0.5 },
          alpha: { start: 0.95, end: 0.2 },
          frequency: 10,
        }),
      [WeatherType.Storm]: () =>
        this.scene.add.particles(0, -20, "particle_storm", {
          x: { min: 0, max: w },
          quantity: 6,
          lifespan: 1600,
          speedY: { min: 350, max: 550 },
          speedX: { min: -60, max: -100 },
          scale: { start: 1, end: 0.5 },
          alpha: { start: 0.9, end: 0.2 },
          frequency: 12,
        }),
      [WeatherType.Fog]: () =>
        this.scene.add.particles(0, 0, "particle_fog", {
          x: { min: 0, max: w },
          y: { min: 0, max: h },
          quantity: 2,
          lifespan: 6000,
          speedX: { min: 8, max: 25 },
          speedY: { min: -5, max: 5 },
          scale: { start: 2.5, end: 6 },
          alpha: { start: 0.4, end: 0.05 },
          frequency: 100,
        }),
    };

    const factory = configs[weather];
    if (factory) {
      this.weatherParticles = factory();
      this.weatherParticles.setDepth(15);
    }

    // Sporadic lightning flashes during storms
    if (weather === WeatherType.Storm && !isReducedMotionEnabled()) {
      const scheduleFlash = (): void => {
        this.stormLightningTimer = this.scene.time.delayedCall(
          2000 + Math.random() * 6000,
          () => {
            if (!isReducedMotionEnabled()) {
              this.scene.cameras.main.flash(120, 255, 255, 255, true);
            }
            scheduleFlash();
          },
        );
      };
      scheduleFlash();
    }
  }

  private setLifeSource(map: readonly (readonly Terrain[])[], explored: (x: number, y: number) => boolean, location: string): void {
    let seed = 0;
    for (let index = 0; index < location.length; index++) seed = Math.imul(seed ^ location.charCodeAt(index), 16777619) >>> 0;
    this.lifeMap = map;
    this.lifeExplored = explored;
    this.lifeSeed = seed;
    this.lifeKey = null;
  }

  /** Spawn biome decoration creature emitters on an overworld chunk. */
  spawnBiomeCreatures(chunk: WorldChunk, isExplored: (x: number, y: number) => boolean): void {
    if (isReducedMotionEnabled()) return;
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        if (!isExplored(x, y)) continue;
        const terrain = chunk.mapData[y][x];
        const entry = DECO_CREATURES[terrain];
        if (!entry) continue;
        const px = x * TILE_SIZE + TILE_SIZE / 2;
        const py = y * TILE_SIZE + TILE_SIZE / 2;
        const em = this.scene.add.particles(px, py, entry.texture, entry.config);
        em.setDepth(12);
        this.biomeDecoEmitters.push(em);
      }
    }
  }

  /** Clear weather particles and lightning timer. */
  clearWeatherParticles(): void {
    this.weatherParticles?.stop();
    this.weatherParticles = null;
    this.stormLightningTimer?.remove();
    this.stormLightningTimer = null;
  }

  // ── Private helpers ──────────────────────────────────────────────────────

  /** Render dungeon interior tiles. */
  private renderDungeon(player: PlayerState, isExplored: (x: number, y: number) => boolean): void {
    const dungeon = getDungeon(player.position.dungeonId);
    if (!dungeon) return;
    const levelMap = getDungeonLevelMap(dungeon, player.position.dungeonLevel);

    for (let y = 0; y < MAP_HEIGHT; y++) {
      this.tileSprites[y] = [];
      for (let x = 0; x < MAP_WIDTH; x++) {
        const explored = isExplored(x, y);
        const terrain = levelMap[y][x];
        let texKey = explored ? getOrCreateTerrainTexture(this.scene, levelMap, x, y, getDungeonArtGround(dungeon)) : "tile_fog";
        if (explored && terrain === Terrain.Chest) {
          const chest = getChestAt(x, y, {
            type: "dungeon",
            dungeonId: player.position.dungeonId,
            dungeonLevel: player.position.dungeonLevel,
          });
          if (chest && player.progression.openedChests.includes(chest.id)) {
            texKey = "tile_chest_open";
          }
        }
        const sprite = this.scene.add.sprite(
          x * TILE_SIZE + TILE_SIZE / 2,
          y * TILE_SIZE + TILE_SIZE / 2,
          texKey,
        );
        this.tileSprites[y][x] = sprite;
      }
    }

    this.dungeonLighting.render(levelMap, player.position.dungeonLevel, isExplored);
    this.openWorld({
      kind: "dungeon", map: levelMap, ground: getDungeonArtGround(dungeon), level: player.position.dungeonLevel, buildings: [], explored: isExplored,
    });

    // Dungeon name label
    const levelLabel = (dungeon.levels?.length ?? 0) > 0 ? ` (${dungeon.ascending ? "Floor" : "Level"} ${player.position.dungeonLevel + 1})` : "";
    const title = this.scene.add
      .text(MAP_WIDTH * TILE_SIZE / 2, 4, `${dungeon.name}${levelLabel}`, {
        fontSize: "10px",
        fontFamily: "monospace",
        color: "#ff8888",
        stroke: "#000",
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0);
    this.addMapLabel(title, "dungeon-location-name", MAP_WIDTH * TILE_SIZE - 32);

    // Exit and stairs labels
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        const t = levelMap[y][x];
        if (t === Terrain.DungeonExit && isExplored(x, y)) {
          this.scene.add
            .text(x * TILE_SIZE + TILE_SIZE / 2, y * TILE_SIZE - 4, "EXIT", {
              fontSize: "8px",
              fontFamily: "monospace",
              color: "#88ff88",
              stroke: "#000",
              strokeThickness: 2,
            })
            .setOrigin(0.5, 1);
        }
        if (t === Terrain.DungeonStairs && isExplored(x, y)) {
          const connection = getDungeonConnectionAt(
            dungeon,
            player.position.dungeonLevel,
            x,
            y,
          );
          const deeper = !connection || connection.toLevel > connection.fromLevel;
          const label = deeper === !!dungeon.ascending ? "UP" : "DOWN";
          this.scene.add
            .text(x * TILE_SIZE + TILE_SIZE / 2, y * TILE_SIZE - 4, label, {
              fontSize: "8px",
              fontFamily: "monospace",
              color: "#bb88ff",
              stroke: "#000",
              strokeThickness: 2,
            })
            .setOrigin(0.5, 1);
        }
        if (t === Terrain.DungeonBoss && isExplored(x, y)) {
          this.scene.add
            .text(x * TILE_SIZE + TILE_SIZE / 2, y * TILE_SIZE - 4, "BOSS", {
              fontSize: "8px",
              fontFamily: "monospace",
              color: "#ff4444",
              stroke: "#000",
              strokeThickness: 2,
            })
            .setOrigin(0.5, 1);
        }
      }
    }
  }

  /** Render city interior tiles with biome-appropriate materials. */
  private renderCity(
    player: PlayerState,
    isExplored: (x: number, y: number) => boolean,
    cityRenderer: CityRenderer,
    timeStep: number = 0,
  ): void {
    const city = getCity(player.position.cityId);
    if (!city) return;
    const chunk = getCityChunk(city, player.position.cityChunkIndex);
    if (!chunk) return;
    const cityMap = chunk.mapData;
    this.insideRoom = !!chunk.interior;
    const cityTitle = this.scene.add.text(MAP_WIDTH * TILE_SIZE / 2, 4,
      city.name === chunk.name ? city.name : `${city.name}: ${chunk.name}`, {
        fontFamily: "monospace", fontSize: "10px", color: "#ffd700",
        stroke: "#000000", strokeThickness: 2, backgroundColor: "#00000088",
        padding: { x: 4, y: 2 }, align: "center",
      }).setOrigin(0.5, 0);
    this.addMapLabel(cityTitle, "city-location-name", MAP_WIDTH * TILE_SIZE - 32);
    const shops = chunk.shops;

    const cityBiome = getCityGround(city);
    const biomeFloorTex = `tile_${cityBiome}`;
    // Build carpet map from shop types
    const shopCarpetMap = new Map<string, string>();
    for (const shop of shops) {
      const carpetTex = SHOP_CARPET_TEX[shop.type];
      shopCarpetMap.set(`${shop.x},${shop.y}`, carpetTex ?? biomeFloorTex);
    }

    for (let y = 0; y < MAP_HEIGHT; y++) {
      this.tileSprites[y] = [];
      for (let x = 0; x < MAP_WIDTH; x++) {
        const explored = isExplored(x, y);
        const terrain = cityMap[y][x];
        let texKey = explored ? getOrCreateCityTerrainTexture(this.scene, chunk, x, y, cityBiome, city.theme) : "tile_fog";
        if (explored && terrain === Terrain.Carpet) {
          const carpetOverride = shopCarpetMap.get(`${x},${y}`);
          if (carpetOverride) texKey = carpetOverride;
        }
        const sprite = this.scene.add.sprite(
          x * TILE_SIZE + TILE_SIZE / 2,
          y * TILE_SIZE + TILE_SIZE / 2,
          texKey,
        );
        this.tileSprites[y][x] = sprite;
      }
    }

    this.openWorld({
      kind: chunk.interior ? "room" : "city", map: cityMap, ground: cityBiome, theme: city.theme, level: 0,
      buildings: chunk.buildings ?? [], explored: isExplored,
    });

    // Shop labels and exit label
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        if (cityMap[y][x] === Terrain.CityExit && isExplored(x, y)) {
          this.scene.add
            .text(x * TILE_SIZE + TILE_SIZE / 2, y * TILE_SIZE - 4, "EXIT", {
              fontSize: "8px",
              fontFamily: "monospace",
              color: "#88ff88",
              stroke: "#000",
              strokeThickness: 2,
            })
            .setOrigin(0.5, 1);
        }
        const passage = cityMap[y]![x]!;
        if (isCityPassage(passage) && !(chunk.interior && passage === Terrain.CityGate) && isExplored(x, y)
          && Math.abs(player.position.x - x) + Math.abs(player.position.y - y) <= 3) {
          const connection = getCityConnectionAt(city, player.position.cityChunkIndex, x, y);
          const label = getPassageLabel(passage, chunk, connection && getCityChunk(city, connection.toChunkIndex));
          this.scene.add
            .text((x + 0.5) * TILE_SIZE, y === MAP_HEIGHT - 1 ? y * TILE_SIZE - 14 : (y + 1) * TILE_SIZE + 4, label, {
              fontSize: "8px",
              fontFamily: "monospace",
              color: "#ffd966",
              stroke: "#000",
              strokeThickness: 2,
            })
            .setOrigin(0.5, 0);
        }
      }
    }
    for (const shop of chunk.interior ? [] : shops) {
      if (isExplored(shop.x, shop.y)) {
        const service = getCityServiceId(shop);
        const key = `city-service-${service}`;
        if (!this.scene.textures.exists(key)) createPixelTexture(this.scene, key, createCityServiceSignArt(service));
        const icon = this.scene.add
          .image(shop.x * TILE_SIZE + TILE_SIZE / 2, shop.y * TILE_SIZE - 6, key)
          .setOrigin(0.5, 1)
          .setDepth(15)
          .setName("city-service-sign")
          .setData("accessibleLabel", getCityShopSignLabel(shop));
        this.addMapLabel(icon, `city-shop-${shop.x}-${shop.y}`, 24, true);
      }
    }

    if (chunk.interior) {
      this.interiors.render(player, chunk, this.interactInterior);
      cityRenderer.spawnInteriorShopkeepers(city, chunk, this.interactInterior);
      return;
    }

    // City animals, NPCs, and solid building facades
    this.surfaceSprites = getWalkthroughRugTiles(cityMap)
      .filter(({ x, y }) => isExplored(x, y))
      .map(({ x, y }) => this.scene.add.sprite(
        (x + 0.5) * TILE_SIZE, (y + 0.5) * TILE_SIZE, getInteriorPropTexture("rug"),
      ).setDisplaySize(TILE_SIZE, TILE_SIZE).setDepth(1).setName("city-walkthrough-rug"));
    this.surfaceSprites.push(...renderCityLandmarks(this.scene, cityMap, isExplored, (sprite) => this.ambience.spin(sprite)));
    const buildings = chunk.buildings ?? [];
    this.bakeBuildingLayers(renderCityBuildings(this.scene, buildings, isExplored, cityBiome, city.theme));
    this.cityDepth.trackRoofs(this.surfaceSprites.filter(({ name }) => name === "city-building-roofs"));
    this.surfaceSprites.push(
      ...this.cityDepth.renderTowers(buildings, isExplored, cityBiome, city.theme, (name) => this.claimBakedTexture(name)),
      ...this.cityDepth.renderProps(cityMap, isExplored),
    );
    this.cityDepth.update(player.position.x, player.position.y, true);
    this.ambience.addCityBuildings(buildings, cityBiome, isExplored, city.theme);
    cityMap.forEach((row, y) => row.forEach((terrain, x) => {
      const light = STREET_LIGHTS.get(terrain);
      if (light !== undefined && isExplored(x, y)) this.ambience.addStreetLight(x, y, light);
    }));
    const look = getCityThemeLook(city.theme);
    if (look) {
      this.sheltered = look.sheltered;
      this.themeLight = look.light;
      if (look.motes) this.ambience.addCityMotes(look.motes);
    }
    this.setLifeSource(cityMap.map((row) => row.map((terrain) => terrain === Terrain.CityFloor ? cityBiome : terrain)),
      isExplored, `city:${city.id}:${player.position.cityChunkIndex}`);
    cityRenderer.spawnCityAnimals(
      city,
      cityMap,
      player.position.cityChunkIndex,
      isExplored,
    );
    cityRenderer.spawnCityNpcs(
      city,
      chunk,
      player.position.cityChunkIndex,
      timeStep,
      isExplored,
    );
  }

  /** Render overworld chunk tiles. */
  private renderOverworld(
    player: PlayerState,
    defeatedBosses: Set<string>,
    isExplored: (x: number, y: number) => boolean,
  ): void {
    const chunk = getChunk(player.position.chunkX, player.position.chunkY);
    if (!chunk) return;
    const islands = getSecretIslands(player.newGamePlus).filter((island) =>
      island.location.chunkX === player.position.chunkX && island.location.chunkY === player.position.chunkY,
    );
    this.setLifeSource(chunk.mapData, isExplored, `world:${player.position.chunkX},${player.position.chunkY}`);

    for (let y = 0; y < MAP_HEIGHT; y++) {
      this.tileSprites[y] = [];
      for (let x = 0; x < MAP_WIDTH; x++) {
        const explored = isExplored(x, y);
        const terrain = islands.some((island) => island.location.tileX === x && island.location.tileY === y)
          ? Terrain.Town : chunk.mapData[y][x];
        let texKey = explored ? getOrCreateTerrainTexture(this.scene, chunk.mapData, x, y) : "tile_fog";
        if (explored && terrain === Terrain.Town && chunk.mapData[y][x] !== Terrain.Water) {
          const biome = getTownBiome(player.position.chunkX, player.position.chunkY, x, y);
          texKey = getWorldCityGroundTexture(this.scene, biome);
        }
        if (explored && terrain === Terrain.Chest) {
          const chest = getChestAt(x, y, { type: "overworld", chunkX: player.position.chunkX, chunkY: player.position.chunkY });
          if (chest && player.progression.openedChests.includes(chest.id)) {
            texKey = "tile_chest_open";
          }
        }
        if (explored && hasSparkleAt(player.position.chunkX, player.position.chunkY, x, y)) {
          const tKey = `${player.position.chunkX},${player.position.chunkY},${x},${y}`;
          if (!player.progression.collectedTreasures.includes(tKey)) {
            texKey = `tile_${Terrain.MinorTreasure}`;
          }
        }
        if (
          explored
          && getBlockedQuestEntranceAt(
            player,
            player.position.chunkX,
            player.position.chunkY,
            x,
            y,
          )
        ) {
          texKey = "tile_quest_barrier";
        }
        const sprite = this.scene.add.sprite(
          x * TILE_SIZE + TILE_SIZE / 2,
          y * TILE_SIZE + TILE_SIZE / 2,
          texKey,
        );
        this.tileSprites[y][x] = sprite;
      }
    }

    this.openWorld({ kind: "world", map: chunk.mapData, ground: Terrain.Grass, level: 0, buildings: [], explored: isExplored });
    this.renderWorldCityLandmarks(player, isExplored);

    // Boss markers (if not defeated)
    for (const boss of chunk.bosses) {
      if (!defeatedBosses.has(boss.monsterId) && isExplored(boss.x, boss.y)) {
        const label = this.scene.add
          .text(
            boss.x * TILE_SIZE + TILE_SIZE / 2,
            boss.y * TILE_SIZE - 4,
            "☠ " + boss.name,
            {
              fontSize: "8px",
              fontFamily: "monospace",
              color: "#ff4444",
              stroke: "#000",
              strokeThickness: 2,
            },
          )
          .setOrigin(0.5, 1);
        this.addMapLabel(label, `boss-location-${boss.monsterId}`);
      }
    }

    this.renderSignposts(chunk, isExplored);

    // Biome decoration emitters
    this.spawnBiomeCreatures(chunk, isExplored);
  }

  /** Junction signposts appear as soon as their tile is revealed, once each. */
  private renderSignposts(chunk: WorldChunk, isExplored: (x: number, y: number) => boolean): void {
    if (!this.scene.textures.exists("prop_signpost")) createPixelTexture(this.scene, "prop_signpost", createSignpostArt());
    for (const tile of getSignpostTiles(chunk.mapData)) {
      const key = `${tile.x},${tile.y}`;
      if (this.placedSignposts.has(key) || !isExplored(tile.x, tile.y)) continue;
      this.placedSignposts.add(key);
      this.surfaceSprites.push(this.scene.add.sprite(tile.x * TILE_SIZE + 6, (tile.y + 1) * TILE_SIZE - 2, "prop_signpost")
        .setOrigin(0.5, 1).setDepth(3).setName("world-signpost").setTint(this.lastTint));
    }
  }

  /** Small dust, snow or water puff where the hero just stepped. */
  footstep(x: number, y: number, terrain: Terrain | undefined): void {
    this.ambience.footstep(x, y, terrain);
  }

  /** Reveal newly explored dungeon tiles. */
  private revealDungeonTiles(player: PlayerState, isExplored: (x: number, y: number) => boolean): void {
    const dungeon = getDungeon(player.position.dungeonId);
    if (!dungeon) return;
    const levelMap = getDungeonLevelMap(dungeon, player.position.dungeonLevel);
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        if (isExplored(x, y) && this.tileSprites[y]?.[x]) {
          const terrain = levelMap[y][x];
          let texKey = getOrCreateTerrainTexture(this.scene, levelMap, x, y, getDungeonArtGround(dungeon));
          if (terrain === Terrain.Chest) {
            const chest = getChestAt(x, y, {
              type: "dungeon",
              dungeonId: player.position.dungeonId,
              dungeonLevel: player.position.dungeonLevel,
            });
            if (chest && player.progression.openedChests.includes(chest.id)) {
              texKey = "tile_chest_open";
            }
          }
          this.tileSprites[y][x].setTexture(texKey);
        }
      }
      this.dungeonLighting.render(levelMap, player.position.dungeonLevel, isExplored);
    }
  }

  /** Reveal newly explored city tiles with correct biome textures. */
  private revealCityTiles(
    player: PlayerState,
    isExplored: (x: number, y: number) => boolean,
  ): void {
    const city = getCity(player.position.cityId);
    if (!city) return;
    const chunk = getCityChunk(city, player.position.cityChunkIndex);
    if (!chunk) return;
    const cityMap = chunk.mapData;
    const shops = chunk.shops;
    const cityBiome = getCityGround(city);
    const biomeFloorTex = `tile_${cityBiome}`;
    const shopCarpetMap = new Map<string, string>();
    for (const shop of shops) {
      const ct = SHOP_CARPET_TEX[shop.type];
      shopCarpetMap.set(`${shop.x},${shop.y}`, ct ?? biomeFloorTex);
    }
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        if (isExplored(x, y) && this.tileSprites[y]?.[x]) {
          const terrain = cityMap[y][x];
          let texKey = getOrCreateCityTerrainTexture(this.scene, chunk, x, y, cityBiome, city.theme);
          if (terrain === Terrain.Carpet) {
            const override = shopCarpetMap.get(`${x},${y}`);
            if (override) texKey = override;
          }
          this.tileSprites[y][x].setTexture(texKey);
        }
      }
    }
  }

  /** Reveal newly explored overworld tiles. */
  private revealOverworldTiles(player: PlayerState, isExplored: (x: number, y: number) => boolean): void {
    const chunk = getChunk(player.position.chunkX, player.position.chunkY);
    if (!chunk) return;
    const islands = getSecretIslands(player.newGamePlus).filter((island) =>
      island.location.chunkX === player.position.chunkX && island.location.chunkY === player.position.chunkY,
    );
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        if (isExplored(x, y) && this.tileSprites[y]?.[x]) {
          const terrain = islands.some((island) => island.location.tileX === x && island.location.tileY === y)
            ? Terrain.Town : chunk.mapData[y][x];
          let texKey = getOrCreateTerrainTexture(this.scene, chunk.mapData, x, y);
          if (terrain === Terrain.Town && chunk.mapData[y][x] !== Terrain.Water) {
            const biome = getTownBiome(player.position.chunkX, player.position.chunkY, x, y);
            texKey = getWorldCityGroundTexture(this.scene, biome);
          }
          if (terrain === Terrain.Chest) {
            const chest = getChestAt(x, y, { type: "overworld", chunkX: player.position.chunkX, chunkY: player.position.chunkY });
            if (chest && player.progression.openedChests.includes(chest.id)) {
              texKey = "tile_chest_open";
            }
          }
          if (hasSparkleAt(player.position.chunkX, player.position.chunkY, x, y)) {
            const tKey = `${player.position.chunkX},${player.position.chunkY},${x},${y}`;
            if (!player.progression.collectedTreasures.includes(tKey)) {
              texKey = `tile_${Terrain.MinorTreasure}`;
            }
          }
          if (
            getBlockedQuestEntranceAt(
              player,
              player.position.chunkX,
              player.position.chunkY,
              x,
              y,
            )
          ) {
            texKey = "tile_quest_barrier";
          }
          this.tileSprites[y][x].setTexture(texKey);
        }
      }
    }
    this.renderWorldCityLandmarks(player, isExplored);
    this.renderSignposts(chunk, isExplored);
  }

  private renderWorldCityLandmarks(player: PlayerState, isExplored: (x: number, y: number) => boolean): void {
    for (const city of this.worldCities.render(player, isExplored)) {
      const island = getSecretIslands(player.newGamePlus).find((candidate) => candidate.cityId === city.id);
      const id = island ? `island-name-${island.id}` : `town-name-${city.tileX}-${city.tileY}`;
      if (this.labelRows.some((row) => row.id === id)) continue;
      const top = city.tileY - getWorldCityArtProfile(city.id).rows + 1;
      const label = this.scene.add.text(
        city.tileX * TILE_SIZE + TILE_SIZE / 2, Math.max(12, top * TILE_SIZE - 4), city.name,
        { fontSize: "9px", fontFamily: "monospace", color: "#fff", stroke: "#000", strokeThickness: 2 },
      ).setOrigin(0.5, 1);
      this.addMapLabel(label, id);
    }
  }
}
