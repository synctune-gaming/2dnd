import * as Phaser from "phaser";
import { debugLog, isLocalDev } from "../../config";
import type { SceneLight } from "../../systems/sceneLight";
import type { PixelSurface } from "../../systems/pixelArt";
import { createPixelTexture } from "../pixelTexture";

/** Software rasterizers draw the same world without supersampling or lens passes. */
export type DepthQuality = "full" | "lite";

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render|lavapipe/i;
const qualities = new WeakMap<Phaser.Renderer.WebGL.WebGLRenderer, DepthQuality>();

function getWebGL(scene: Phaser.Scene): Phaser.Renderer.WebGL.WebGLRenderer | null {
  const renderer = scene.sys?.renderer as Phaser.Renderer.WebGL.WebGLRenderer | null | undefined;
  return renderer?.gl && typeof scene.add.world3D === "function" ? renderer : null;
}

export function isDepthWorldSupported(scene: Phaser.Scene): boolean {
  return getWebGL(scene) !== null;
}

export function getDepthQuality(scene: Phaser.Scene): DepthQuality {
  const renderer = getWebGL(scene);
  return renderer ? getRendererQuality(renderer) : "lite";
}

export function getRendererQuality(renderer: Phaser.Renderer.WebGL.WebGLRenderer): DepthQuality {
  const known = qualities.get(renderer);
  if (known) return known;
  const forced = isLocalDev() ? new URLSearchParams(globalThis.location?.search ?? "").get("depth") : null;
  const { gl } = renderer;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const quality = forced === "full" || forced === "lite" ? forced : SOFTWARE_RENDERER.test(name) ? "lite" : "full";
  qualities.set(renderer, quality);
  debugLog("[depth] renderer", { name, quality });
  return quality;
}

type RenderableWorld = Phaser.GameObjects.World3D & { renderWorld(): void; renderedFrame: number };

/** Samples per pixel along each side. A processor pays for every sample, so a moving world gets fewer than a still stage. */
const SAMPLES: Readonly<Record<DepthQuality, { readonly still: number; readonly moving: number }>> = {
  full: { still: 2, moving: 2 },
  lite: { still: 1, moving: 0.5 },
};
const LITE_INTERVAL_MS = 80;
const LITE_MAX_INTERVAL_MS = 400;

/** Time to leave between two pictures, so drawing them takes at most about a third of a slow processor. */
export function getLiteInterval(pictureMs: number): number {
  return Math.min(LITE_MAX_INTERVAL_MS, Math.max(LITE_INTERVAL_MS, pictureMs * 3));
}

/**
 * A 3D world and the picture that shows it.
 *
 * The world never draws itself: its picture is refreshed before the scene renders, so a
 * still scene can keep its last picture instead of drawing the same world every frame.
 */
export class DepthView {
  public readonly quality: DepthQuality;
  public readonly image: Phaser.GameObjects.Image;
  private stale = true;
  private still = false;
  private beforeDraw: (() => void) | null = null;
  private drawnAt = -Infinity;
  private pictureMs = 0;
  private slowestFrame = 0;

  private constructor(private readonly scene: Phaser.Scene, public readonly world: Phaser.GameObjects.World3D, width: number, height: number, depth: number) {
    this.quality = getDepthQuality(scene);
    world.setVisible(false);
    world.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.image = scene.add.image(0, 0, world.texture).setOrigin(0, 0).setDisplaySize(width, height).setDepth(depth).setScrollFactor(0);
    scene.events.on(Phaser.Scenes.Events.PRE_RENDER, this.draw, this);
  }

  /** Null when the renderer cannot draw 3D; callers keep their flat scenery then. */
  public static create(scene: Phaser.Scene, width: number, height: number, depth: number, motion: "still" | "moving"): DepthView | null {
    if (!isDepthWorldSupported(scene)) return null;
    const samples = SAMPLES[getDepthQuality(scene)][motion];
    return new DepthView(scene, scene.add.world3D(0, 0, width * samples, height * samples), width, height, depth);
  }

  /** A still view redraws only after `refresh`. */
  public setStill(still: boolean): void {
    this.still = still;
  }

  /** Runs right before each frame, whether or not the picture is drawn again. */
  public setBeforeDraw(callback: () => void): void {
    this.beforeDraw = callback;
  }

  public refresh(): void {
    this.stale = true;
  }

  public destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.PRE_RENDER, this.draw, this);
    this.image.destroy();
    this.world.destroy();
  }

  private draw(): void {
    const { time, rawDelta } = this.scene.game.loop;
    // Without a graphics card every picture costs the processor dearly, so the rest of the game goes first.
    if (this.quality === "lite") {
      this.slowestFrame = Math.max(this.slowestFrame, rawDelta);
      if (!this.stale && time - this.drawnAt < getLiteInterval(this.pictureMs)) return;
      // The picture is drawn after the call returns, so its cost shows up as a long frame.
      this.pictureMs = this.slowestFrame;
      this.slowestFrame = 0;
    }
    this.drawnAt = time;
    this.beforeDraw?.();
    if (!this.image.visible || (this.still && !this.stale)) return;
    const world = this.world as RenderableWorld;
    world.renderWorld();
    // The first frames can pass while shaders compile, so wait for a real picture.
    if (world.renderedFrame === this.scene.game.loop.frame) this.stale = false;
  }
}

export function addPixelTexture(scene: Phaser.Scene, key: string, create: () => PixelSurface): string {
  if (!scene.textures.exists(key)) createPixelTexture(scene, key, create());
  return key;
}

const BLUR_SCALE = 4;

/** Coarse art magnified and blurred once, for shapes that sit in front of the focal plane. */
export function addBlurredTexture(scene: Phaser.Scene, key: string, create: () => PixelSurface): string {
  if (scene.textures.exists(key)) return key;
  const source = addPixelTexture(scene, `${key}_sharp`, create);
  const image = scene.textures.get(source).getSourceImage() as HTMLCanvasElement;
  const texture = scene.textures.createCanvas(key, image.width * BLUR_SCALE, image.height * BLUR_SCALE);
  if (!texture) throw new Error(`[depth] Cannot create blurred texture ${key}.`);
  texture.context.imageSmoothingEnabled = true;
  texture.context.filter = "blur(5px)";
  texture.context.drawImage(image, 0, 0, texture.width, texture.height);
  texture.context.filter = "none";
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  scene.textures.remove(source);
  return key;
}

const css = (color: number, alpha = 1): string => `rgba(${color >> 16 & 255},${color >> 8 & 255},${color & 255},${alpha})`;

type SoftTexture = "glow" | "blob" | "shaft" | "puff" | "vignette";

/** Smooth light and air; unlike the pixel art these are filtered, so they never show texels. */
export function getSoftTexture(scene: Phaser.Scene, kind: SoftTexture): string {
  const key = `depth_${kind}`;
  if (scene.textures.exists(key)) return key;
  const size = 128;
  const texture = scene.textures.createCanvas(key, size, size);
  if (!texture) throw new Error(`[depth] Cannot create soft texture ${key}.`);
  const { context } = texture;
  const radial = (x: number, y: number, radius: number, stops: readonly (readonly [number, string])[]): void => {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    for (const [at, color] of stops) gradient.addColorStop(at, color);
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  };
  switch (kind) {
    case "glow": radial(64, 64, 64, [[0, css(0xffffff)], [0.25, css(0xffffff, 0.5)], [0.6, css(0xffffff, 0.12)], [1, css(0xffffff, 0)]]); break;
    case "blob": radial(64, 64, 64, [[0, css(0x05080f, 0.75)], [0.55, css(0x05080f, 0.5)], [1, css(0x05080f, 0)]]); break;
    case "puff":
      for (const [x, y, radius] of [[64, 74, 46], [38, 82, 32], [92, 80, 32], [54, 54, 32], [80, 58, 28]] as const) {
        radial(x, y, radius, [[0, css(0xffffff, 0.6)], [0.6, css(0xffffff, 0.3)], [1, css(0xffffff, 0)]]);
      }
      break;
    case "shaft": {
      const across = context.createLinearGradient(0, 0, size, 0);
      for (const [at, alpha] of [[0, 0], [0.3, 0.45], [0.45, 0.9], [0.62, 0.5], [0.8, 0.7], [1, 0]] as const) across.addColorStop(at, css(0xffffff, alpha));
      context.fillStyle = across;
      context.fillRect(0, 0, size, size);
      context.globalCompositeOperation = "destination-in";
      const down = context.createLinearGradient(0, 0, 0, size);
      for (const [at, alpha] of [[0, 0.9], [0.5, 0.6], [1, 0]] as const) down.addColorStop(at, css(0xffffff, alpha));
      context.fillStyle = down;
      context.fillRect(0, 0, size, size);
      context.globalCompositeOperation = "source-over";
      break;
    }
    case "vignette": radial(64, 60, 88, [[0, css(0x02060f, 0)], [0.55, css(0x02060f, 0)], [0.8, css(0x02060f, 0.3)], [1, css(0x02060f, 0.72)]]); break;
  }
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}

/** Panorama strip whose middle is the horizon. */
export function setSkyGradient(world: Phaser.GameObjects.World3D, light: SceneLight): void {
  const key = `depth_sky_${light.skyTop.toString(16)}_${light.skyLow.toString(16)}_${light.haze.toString(16)}`;
  const { textures } = world.scene;
  if (!textures.exists(key)) {
    const texture = textures.createCanvas(key, 8, 256);
    if (!texture) throw new Error(`[depth] Cannot create sky texture ${key}.`);
    const gradient = texture.context.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, css(light.skyTop));
    gradient.addColorStop(0.34, css(light.skyTop));
    gradient.addColorStop(0.46, css(light.skyLow));
    gradient.addColorStop(0.5, css(light.haze));
    gradient.addColorStop(1, css(light.haze));
    texture.context.fillStyle = gradient;
    texture.context.fillRect(0, 0, 8, 256);
    texture.refresh();
    texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  world.setSky(key);
}

export function applySceneLight(world: Phaser.GameObjects.World3D, light: SceneLight, fogNear: number, fogFar: number): void {
  world.setAmbientColor(light.ambient)
    .setDirectionalLight(0.55, -1, -0.62, light.sun, light.sunIntensity)
    .setFog(light.haze, fogNear, fogFar)
    .setBackgroundColor(light.haze, 1);
  setSkyGradient(world, light);
}

/** Miniature focus and a graded finish; the cheap tier relies on haze alone. */
export function applyLens({ image, quality }: DepthView, focus: { readonly blur: number; readonly saturation: number }): void {
  if (quality !== "full") return;
  image.enableFilters();
  const filters = image.filters?.internal;
  if (!filters) return;
  // Any contrast here squares every colour, so the grade below handles it.
  if (focus.blur > 0) filters.addTiltShift(focus.blur, 0.6, 0, 0.45, 1, 1);
  const own = 1 + focus.saturation;
  const other = -focus.saturation / 2;
  const contrast = 1.07;
  const lift = (1 - contrast) * 127.5;
  const row = (red: number, green: number, blue: number): number[] => [red * contrast, green * contrast, blue * contrast, 0, lift];
  // Offsets run to 255. Tilt shift clears alpha, so the grade also makes the picture opaque again.
  filters.addColorMatrix().colorMatrix.set([...row(own, other, other), ...row(other, own, other), ...row(other, other, own), 0, 0, 0, 0, 255]);
}
