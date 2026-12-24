import type * as Phaser from "phaser";
import { MAP_HEIGHT, MAP_WIDTH, type CityBuildingData, type CityTheme, type Terrain } from "../data/mapTypes";
import { TILE_SIZE } from "../config";
import { isReducedMotionEnabled } from "../systems/accessibility";
import { STOREY_HEIGHT } from "../systems/cityArt";
import { isStreetPropTerrain } from "../systems/citySurface";
import { artNoise } from "../systems/pixelArt";
import { createStreetPropArt } from "../systems/terrainArt";
import { getCityBuildingBounds, renderTallBuildings } from "./buildings";
import { createPixelTexture } from "./pixelTexture";

interface Occluder {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly covers: (tileX: number, tileY: number) => boolean;
  /** Opacity while it covers the hero. */
  readonly faded: number;
}

const HERO_DEPTH = 10;
/** Above ordinary roofs, so a tower is never cut by the house behind it. */
const TOWER_DEPTH = 14.1;
const ROOF_PARALLAX = 3;
const ART_OVERHANG = 16;
const ROOF_OVERHANG = 48;

/** True when the hero stands on street hidden behind the storeys rising above a building's footprint. */
export function isBehindBuilding(building: CityBuildingData, tileX: number, tileY: number): boolean {
  const risenTiles = Math.ceil((((building.floors ?? 1) - 1) * STOREY_HEIGHT + 18) / TILE_SIZE);
  return tileX >= building.x && tileX < building.x + building.width
    && tileY < building.y && tileY >= building.y - risenTiles;
}

/**
 * Gives a flat tile district depth: props sort against the hero by row, storeys hide the street behind
 * them until the hero steps there, and roofs slide slightly against the ground.
 */
export class CityDepthRenderer {
  private props: Array<{ readonly sprite: Phaser.GameObjects.Sprite; readonly row: number }> = [];
  private towers: Occluder[] = [];
  private roofs: Phaser.GameObjects.Sprite[] = [];
  private tweens: Phaser.Tweens.Tween[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  /** Sprites are owned and tinted by the map renderer; this class only orders and moves them. */
  public renderProps(
    map: readonly (readonly Terrain[])[], explored: (x: number, y: number) => boolean,
  ): Phaser.GameObjects.Sprite[] {
    map.forEach((row, y) => row.forEach((terrain, x) => {
      if (!isStreetPropTerrain(terrain) || !explored(x, y)) return;
      const variant = artNoise(x, y, 409) % 3;
      const key = `city_prop_${terrain}_${variant}`;
      if (!this.scene.textures.exists(key)) createPixelTexture(this.scene, key, createStreetPropArt(terrain, variant));
      const sprite = this.scene.add.sprite((x + 0.5) * TILE_SIZE, (y + 1) * TILE_SIZE, key)
        .setOrigin(0.5, 1).setDepth(HERO_DEPTH - 1).setName("city-street-prop");
      this.props.push({ sprite, row: y });
    }));
    return this.props.map(({ sprite }) => sprite);
  }

  public renderTowers(
    buildings: readonly CityBuildingData[], explored: (x: number, y: number) => boolean,
    biome: Terrain, theme: CityTheme | undefined, claimTextureKey: (name: string) => string,
  ): Phaser.GameObjects.Sprite[] {
    const sprites: Phaser.GameObjects.Sprite[] = [];
    for (const { building, graphics } of renderTallBuildings(this.scene, buildings, explored, biome, theme)) {
      const key = claimTextureKey(graphics.name);
      graphics.generateTexture(key, MAP_WIDTH * TILE_SIZE, MAP_HEIGHT * TILE_SIZE);
      graphics.destroy();
      const bounds = getCityBuildingBounds(building);
      const split = bounds.y + bounds.height - 38;
      // Drawing only the building keeps transparent map-sized layers off software renderers.
      const left = Math.max(0, bounds.x - ART_OVERHANG);
      const right = Math.min(MAP_WIDTH * TILE_SIZE, bounds.x + bounds.width + ART_OVERHANG);
      const top = Math.max(0, bounds.y - (bounds.rise ?? 0) - ROOF_OVERHANG);
      const bottom = Math.min(MAP_HEIGHT * TILE_SIZE, bounds.y + bounds.height + ART_OVERHANG);
      const street = this.scene.add.sprite(0, 0, key).setOrigin(0, 0).setDepth(9)
        .setCrop(left, split, right - left, bottom - split).setName("city-tower-base");
      const upper = this.scene.add.sprite(0, 0, key).setOrigin(0, 0).setDepth(TOWER_DEPTH + building.y / 100)
        .setCrop(left, top, right - left, split - top).setName("city-tower-upper");
      sprites.push(street, upper);
      this.towers.push({ sprite: upper, covers: (x, y) => isBehindBuilding(building, x, y), faded: 0.35 });
    }
    return sprites;
  }

  public trackRoofs(roofs: readonly Phaser.GameObjects.Sprite[]): void {
    this.roofs.push(...roofs);
  }

  /** A sign over a door turns to glass while the hero stands in that doorway. */
  public trackSigns(signs: readonly Phaser.GameObjects.Sprite[]): readonly Phaser.GameObjects.Sprite[] {
    for (const sprite of signs) {
      const door = sprite.getData("signDoor") as { readonly x: number; readonly y: number } | undefined;
      if (door) this.towers.push({ sprite, covers: (x, y) => x === door.x && y === door.y, faded: 0.1 });
    }
    return signs;
  }

  /** Re-sort after every step; `instant` is used when the district first appears. */
  public update(tileX: number, tileY: number, instant = false): void {
    for (const { sprite, row } of this.props) sprite.setDepth(row < tileY ? HERO_DEPTH - 1 : HERO_DEPTH + 1.5);
    for (const tween of this.tweens) tween.remove();
    this.tweens = [];
    const still = instant || isReducedMotionEnabled();
    for (const { sprite, covers, faded } of this.towers) this.move(sprite, { alpha: covers(tileX, tileY) ? faded : 1 }, still);
    const parallax = isReducedMotionEnabled() ? 0 : ROOF_PARALLAX * (1 - 2 * (tileX + 0.5) / MAP_WIDTH);
    for (const roof of this.roofs) this.move(roof, { x: parallax }, still);
  }

  private move(sprite: Phaser.GameObjects.Sprite, to: { alpha?: number; x?: number }, instant: boolean): void {
    if (instant) {
      if (to.alpha !== undefined) sprite.setAlpha(to.alpha);
      if (to.x !== undefined) sprite.setX(to.x);
      return;
    }
    this.tweens.push(this.scene.tweens.add({ targets: sprite, ...to, duration: 140, ease: "Sine.Out" }));
  }

  /** The map renderer destroys the sprites themselves. */
  public clear(): void {
    for (const tween of this.tweens) tween.remove();
    this.tweens = [];
    this.props = [];
    this.towers = [];
    this.roofs = [];
  }
}
