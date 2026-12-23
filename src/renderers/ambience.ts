import * as Phaser from "phaser";
import { TILE_SIZE } from "../config";
import { MAP_HEIGHT, MAP_WIDTH, type CityBuildingData, type CityTheme } from "../data/mapTypes";
import { gamePreferences, isReducedMotionEnabled } from "../systems/accessibility";
import type { AmbientAgent, AmbientKind } from "../systems/ambientLife";
import { getChimneyAnchor, getCityBuildingStyle } from "../systems/cityArt";
import { TimePeriod } from "../systems/daynight";
import { artNoise, PixelSurface } from "../systems/pixelArt";
import { Terrain } from "../data/mapTypes";
import { getBuildingLanternPoint, getBuildingWindowRects, getCityBuildingBounds } from "./buildings";
import { createPixelTexture } from "./pixelTexture";

function glowArt(size: number, color: number): PixelSurface {
  const art = new PixelSurface(size, size);
  const center = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x - center, y - center) / (size / 2);
      if (distance < 1) art.pixel(x, y, color, Math.round(255 * (1 - distance) ** 2));
    }
  }
  return art;
}

const AMBIENT_TEXTURES: Readonly<Record<AmbientKind | "puff" | "glow", () => PixelSurface>> = {
  puff: () => glowArt(10, 0xd9d6cf),
  glow: () => glowArt(16, 0xffd27a),
  firefly: () => {
    const art = glowArt(7, 0xd8f37a);
    art.pixel(3, 3, 0xfaffd0);
    return art;
  },
  butterfly: () => {
    const art = new PixelSurface(7, 5);
    art.rect(0, 0, 3, 3, 0xf2c94c);
    art.rect(4, 0, 3, 3, 0xf2c94c);
    art.rect(1, 3, 2, 2, 0xe39b3a);
    art.rect(4, 3, 2, 2, 0xe39b3a);
    art.rect(3, 1, 1, 4, 0x3b3126);
    return art;
  },
  leaf: () => {
    const art = new PixelSurface(5, 3);
    art.rect(1, 0, 3, 3, 0xc98a3c);
    art.rect(0, 1, 5, 1, 0xa86a2c);
    return art;
  },
  snowMote: () => glowArt(4, 0xffffff),
  dust: () => glowArt(8, 0xe2c99a),
  ember: () => {
    const art = new PixelSurface(2, 2);
    art.rect(0, 0, 2, 2, 0xf08a3c);
    art.pixel(0, 0, 0xffd27a);
    return art;
  },
  glint: () => {
    const art = new PixelSurface(5, 5);
    art.rect(2, 0, 1, 5, 0xffffff);
    art.rect(0, 2, 5, 1, 0xffffff);
    return art;
  },
  birdShadow: () => {
    const art = new PixelSurface(16, 7);
    art.line(0, 0, 7, 5, 0x1d2420, 2);
    art.line(8, 5, 15, 0, 0x1d2420, 2);
    return art;
  },
};

const FOOTSTEP_COLORS: ReadonlyMap<Terrain, number> = new Map([
  [Terrain.Path, 0xd6c29a], [Terrain.Sand, 0xe8d3a2], [Terrain.Canyon, 0xc89a72], [Terrain.CityPath, 0xcfc6b0],
  [Terrain.Volcanic, 0x8a7a72], [Terrain.Tundra, 0xffffff], [Terrain.Swamp, 0x9fc4b8], [Terrain.CityGate, 0xcfc6b0],
]);

function texture(scene: Phaser.Scene, kind: keyof typeof AMBIENT_TEXTURES): string {
  const key = `ambience_${kind}`;
  if (!scene.textures.exists(key)) createPixelTexture(scene, key, AMBIENT_TEXTURES[kind]());
  return key;
}

/** Owns every ambient object and tween it creates; `clear()` is the single teardown path. */
export class AmbienceRenderer {
  private animated: Phaser.GameObjects.GameObject[] = [];
  private nightLights: Phaser.GameObjects.Image[] = [];
  private tweens: Phaser.Tweens.Tween[] = [];
  private life: Phaser.GameObjects.GameObject[] = [];
  private lifeTweens: Phaser.Tweens.Tween[] = [];
  private readonly unsubscribe: () => void;
  private reducedMotion = isReducedMotionEnabled();

  public constructor(private readonly scene: Phaser.Scene) {
    this.unsubscribe = gamePreferences.subscribe(() => {
      const next = isReducedMotionEnabled();
      if (next === this.reducedMotion) return;
      this.reducedMotion = next;
      if (next) {
        this.clearAnimated();
        this.clearLife();
      }
    });
  }

  public clear(): void {
    this.clearAnimated();
    this.clearLife();
    for (const light of this.nightLights) light.destroy();
    this.nightLights = [];
  }

  public destroy(): void {
    this.clear();
    this.unsubscribe();
  }

  /** Lit windows and door lanterns stay untinted, so they read as light sources at night. */
  public addCityBuildings(buildings: readonly CityBuildingData[], biome: Terrain, explored: (x: number, y: number) => boolean, theme?: CityTheme): void {
    for (const building of buildings) {
      if (!explored(building.x, building.y)) continue;
      const bounds = getCityBuildingBounds(building);
      for (const pane of getBuildingWindowRects(bounds)) {
        this.nightLights.push(this.scene.add.image(pane.x + pane.width / 2, pane.y + pane.height / 2, texture(this.scene, "glow"))
          .setDisplaySize(pane.width + 10, pane.height + 10).setDepth((building.floors ?? 1) > 1 ? 14.3 : 9.5).setName("city-window-light").setVisible(false));
      }
      if (building.door) {
        const lantern = getBuildingLanternPoint(bounds);
        this.nightLights.push(this.scene.add.image(lantern.x, lantern.y + 2, texture(this.scene, "glow"))
          .setDisplaySize(22, 22).setDepth(9.5).setName("city-lantern-light").setVisible(false));
      }
      const style = getCityBuildingStyle(biome, building, theme);
      if (style.chimney && !this.reducedMotion) this.addChimneySmoke(getChimneyAnchor(bounds));
    }
  }

  private addChimneySmoke(anchor: { x: number; y: number }): void {
    for (let index = 0; index < 2; index++) {
      const puff = this.scene.add.image(anchor.x, anchor.y, texture(this.scene, "puff"))
        .setDepth(14.5).setAlpha(0).setName("city-chimney-smoke");
      this.animated.push(puff);
      this.tweens.push(this.scene.tweens.add({
        targets: puff, y: anchor.y - 24, x: anchor.x + 7, alpha: { from: 0.55, to: 0 }, scale: { from: 0.5, to: 1.6 },
        duration: 2800, delay: index * 1400, repeat: -1, ease: "Sine.Out",
      }));
    }
  }

  /** Street lamps, braziers and crystals join the same night lights as windows. */
  public addStreetLight(tileX: number, tileY: number, tint: number): void {
    this.nightLights.push(this.scene.add.image((tileX + 0.5) * TILE_SIZE, tileY * TILE_SIZE - 4, texture(this.scene, "glow"))
      .setDisplaySize(72, 72).setTint(tint).setDepth(14.2).setName("city-street-light").setVisible(false));
  }

  /** Bubbles, spores and wisps rise; fog drifts. Positions are fixed so no gameplay RNG is spent. */
  public addCityMotes(motes: { readonly tint: number; readonly kind: "rise" | "fog" }): void {
    if (this.reducedMotion) return;
    const width = MAP_WIDTH * TILE_SIZE;
    const height = MAP_HEIGHT * TILE_SIZE;
    const fog = motes.kind === "fog";
    for (let index = 0; index < (fog ? 9 : 16); index++) {
      const x = artNoise(index, 11, 503) % width;
      const y = artNoise(index, 17, 509) % height;
      const mote = this.scene.add.image(x, y, texture(this.scene, "puff")).setTint(motes.tint)
        .setDepth(14.6).setAlpha(0).setName("city-theme-mote");
      if (fog) mote.setDisplaySize(260, 90);
      else mote.setScale(0.25 + (index % 4) * 0.12);
      this.animated.push(mote);
      this.tweens.push(this.scene.tweens.add({
        targets: mote, x: fog ? x + 120 : x + (index % 2 ? 9 : -9), y: fog ? y : y - 90,
        alpha: { from: 0, to: fog ? 0.16 : 0.6 }, duration: fog ? 9000 : 4200 + index * 170,
        delay: index * 260, repeat: -1, yoyo: true, ease: "Sine.InOut",
      }));
    }
  }

  public spin(sprite: Phaser.GameObjects.Sprite): void {
    if (this.reducedMotion) return;
    this.tweens.push(this.scene.tweens.add({ targets: sprite, angle: 360, duration: 9000, repeat: -1 }));
  }

  /** Night lights follow the clock without re-rendering the district. */
  public applyPeriod(period: TimePeriod): void {
    const lit = period === TimePeriod.Night || period === TimePeriod.Dusk;
    for (const light of this.nightLights) {
      light.setVisible(lit).setAlpha(light.name === "city-lantern-light" ? 0.95 : period === TimePeriod.Night ? 0.85 : 0.55);
    }
  }

  public addLife(agents: readonly AmbientAgent[]): void {
    if (this.reducedMotion) return;
    for (const agent of agents) this.spawn(agent);
  }

  private spawn(agent: AmbientAgent): void {
    const x = (agent.x + 0.5) * TILE_SIZE;
    const y = (agent.y + 0.5) * TILE_SIZE;
    const jitter = (shift: number, range: number): number => ((agent.seed >>> shift) % (range * 2 + 1)) - range;
    const add = (config: Phaser.Types.Tweens.TweenBuilderConfig): void => {
      this.lifeTweens.push(this.scene.tweens.add(config));
    };
    const image = this.scene.add.image(x, y, texture(this.scene, agent.kind)).setName(`ambient-${agent.kind}`);
    this.life.push(image);
    switch (agent.kind) {
      case "butterfly":
        image.setDepth(12);
        add({ targets: image, x: x + jitter(1, 40), y: y + jitter(7, 26), duration: 2400 + agent.seed % 1600,
          yoyo: true, repeat: -1, ease: "Sine.InOut" });
        add({ targets: image, scaleX: 0.3, duration: 140, yoyo: true, repeat: -1 });
        break;
      case "firefly":
        image.setDepth(12).setAlpha(0.2);
        add({ targets: image, x: x + jitter(2, 18), y: y + jitter(9, 14), duration: 3000 + agent.seed % 2000,
          yoyo: true, repeat: -1, ease: "Sine.InOut" });
        add({ targets: image, alpha: 1, duration: 900 + agent.seed % 700, yoyo: true, repeat: -1, ease: "Sine.InOut" });
        break;
      case "leaf":
        image.setDepth(12).setAlpha(0);
        add({ targets: image, y: { from: y - 18, to: y + 26 }, x: { from: x, to: x + jitter(3, 16) },
          angle: 220, alpha: { from: 0.95, to: 0 }, duration: 3600, repeat: -1, repeatDelay: 1800 + agent.seed % 2400 });
        break;
      case "snowMote":
        image.setDepth(12).setAlpha(0);
        add({ targets: image, y: { from: y - 14, to: y + 16 }, x: { from: x, to: x + 10 },
          alpha: { from: 0.9, to: 0 }, duration: 4200, repeat: -1, delay: agent.seed % 2000 });
        break;
      case "dust":
        image.setDepth(12).setAlpha(0);
        add({ targets: image, x: { from: x - 20, to: x + 40 }, alpha: { from: 0.5, to: 0 }, scale: { from: 0.8, to: 2 },
          duration: 2600, repeat: -1, repeatDelay: 2200 + agent.seed % 3000 });
        break;
      case "ember":
        image.setDepth(12).setAlpha(0);
        add({ targets: image, y: { from: y + 6, to: y - 34 }, x: { from: x, to: x + jitter(4, 8) },
          alpha: { from: 1, to: 0 }, duration: 2000, repeat: -1, delay: agent.seed % 1800 });
        break;
      case "glint":
        image.setDepth(1).setAlpha(0).setPosition(x + jitter(5, 9), y + jitter(11, 9));
        add({ targets: image, alpha: 0.9, scale: { from: 0.4, to: 1 }, duration: 380, yoyo: true,
          repeat: -1, repeatDelay: 1600 + agent.seed % 2600 });
        break;
      case "birdShadow": {
        const width = this.scene.scale.width;
        image.setDepth(2).setAlpha(0.22).setPosition(-24, y);
        add({ targets: image, x: width + 24, y: y + jitter(6, 60), duration: 9000, repeat: -1,
          repeatDelay: 12000 + agent.seed % 6000 });
        add({ targets: image, scaleX: 0.7, duration: 260, yoyo: true, repeat: -1 });
        break;
      }
    }
  }

  /** Short-lived step puffs; each destroys itself and is also swept by `clear()`. */
  public footstep(tileX: number, tileY: number, terrain: Terrain | undefined): void {
    if (this.reducedMotion || terrain === undefined) return;
    const color = FOOTSTEP_COLORS.get(terrain);
    if (color === undefined) return;
    const x = (tileX + 0.5) * TILE_SIZE;
    const y = (tileY + 1) * TILE_SIZE - 4;
    for (const side of [-1, 1]) {
      const puff = this.scene.add.image(x + side * 4, y, texture(this.scene, "puff"))
        .setTint(color).setDepth(9).setAlpha(0.7).setScale(0.45).setName("footstep-puff");
      this.animated.push(puff);
      const tween = this.scene.tweens.add({
        targets: puff, x: x + side * 10, y: y - 3, alpha: 0, scale: 0.9, duration: 420, ease: "Quad.Out",
        onComplete: () => {
          this.tweens = this.tweens.filter((entry) => entry !== tween);
          this.animated = this.animated.filter((entry) => entry !== puff);
          puff.destroy();
        },
      });
      this.tweens.push(tween);
    }
  }

  public clearLife(): void {
    for (const tween of this.lifeTweens) tween.remove();
    this.lifeTweens = [];
    for (const object of this.life) object.destroy();
    this.life = [];
  }

  private clearAnimated(): void {
    for (const tween of this.tweens) tween.remove();
    this.tweens = [];
    for (const object of this.animated) object.destroy();
    this.animated = [];
  }
}
