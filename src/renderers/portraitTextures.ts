import type * as Phaser from "phaser";
import { getHeroVisualTextureKey } from "../systems/heroVisuals";
import { PixelSurface } from "../systems/pixelArt";
import { createBust, createHeroPortraitArt, createMonsterPortraitArt, createNpcPortraitArt, smoothArt } from "../systems/portraitArt";
import type { PortraitVisual } from "../systems/portraitArt";
import { HeroTextureLeaseRegistry, type HeroTextureLease } from "./heroTextures";
import { createPixelTexture } from "./pixelTexture";

const SMOOTH_SCALE = 4;
const registries = new WeakMap<Phaser.Textures.TextureManager, HeroTextureLeaseRegistry>();

export function getPortraitTextureKey(portrait: PortraitVisual): string {
  return portrait.kind === "hero" ? `portrait-${getHeroVisualTextureKey(portrait.visual, "front")}`
    : portrait.kind === "monster" ? `portrait-monster-${portrait.monster.id}`
      : `portrait-npc-${portrait.visual.template.id}-${portrait.visual.skinColor}-${portrait.visual.hairColor}-${portrait.visual.dressColor}`;
}

export function acquirePortraitTexture(scene: Phaser.Scene, portrait: PortraitVisual): HeroTextureLease {
  const key = getPortraitTextureKey(portrait);
  let registry = registries.get(scene.textures);
  if (!registry) {
    registry = new HeroTextureLeaseRegistry();
    registries.set(scene.textures, registry);
  }
  return registry.acquire(key, () => scene.textures.exists(key), () => {
    const art = portrait.kind === "hero" ? createHeroPortraitArt(portrait.visual)
      : portrait.kind === "npc" ? createNpcPortraitArt(portrait.visual) : createMonsterPortraitArt(portrait.monster);
    createPixelTexture(scene, key, smoothArt(art), SMOOTH_SCALE);
  }, () => scene.textures.remove(key));
}

/** A close-up of whoever wears this map sprite. */
export function getTalkPortrait(scene: Phaser.Scene, spriteKey: string): string {
  const key = `talk-${spriteKey}`;
  if (scene.textures.exists(key)) return key;
  const image = scene.textures.get(spriteKey).getSourceImage();
  if (!(image instanceof HTMLCanvasElement) || image.width !== 64 || image.height < 48) return spriteKey;
  const context = image.getContext("2d");
  if (!context) return spriteKey;
  const source = new PixelSurface(image.width, image.height);
  source.pixels.set(context.getImageData(0, 0, image.width, image.height).data);
  createPixelTexture(scene, key, smoothArt(createBust(source)), SMOOTH_SCALE);
  return key;
}
