import type * as Phaser from "phaser";
import { smoothArt, type PixelSurface } from "../systems/pixelArt";

/** Phaser's linear filter mode; importing the engine here would tie painted art to a browser. */
const LINEAR_FILTER: Phaser.Textures.FilterMode.LINEAR = 0;
/** Second frame of a dense texture, sized in real pixels for billboards, which ignore density. */
export const DENSE_FRAME = "dense";

/** Uploads painted art. Density packs more real pixels into each unit of the sprite's nominal size. */
export function createPixelTexture(scene: Phaser.Scene, key: string, art: PixelSurface, density = 1): void {
  if (scene.textures.exists(key)) return;
  const { width, height } = art;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) throw new Error(`[art] Cannot create procedural texture ${key}.`);
  const image = texture.context.createImageData(width, height);
  image.data.set(art.pixels);
  texture.context.putImageData(image, 0, 0);
  texture.refresh();
  if (density !== 1) {
    texture.add(DENSE_FRAME, 0, 0, 0, width, height);
    texture.firstFrame = "__BASE";
    // Dense art is often shown slightly shrunk, where hard sampling would drop whole eyes.
    texture.setFilter(LINEAR_FILTER);
    texture.source[0]!.resolution = density;
    const { data } = texture.get("__BASE") as unknown as { readonly data: { readonly sourceSize: { w: number; h: number } } };
    Object.assign(data.sourceSize, { w: width / density, h: height / density });
  }
}

const SMOOTH_DENSITY = 4;

/** Uploads interface art with rounded steps at four times its painted detail; the nominal size stays the same. */
export function createSmoothTexture(scene: Phaser.Scene, key: string, art: PixelSurface): void {
  if (!scene.textures.exists(key)) createPixelTexture(scene, key, smoothArt(art), SMOOTH_DENSITY);
}
