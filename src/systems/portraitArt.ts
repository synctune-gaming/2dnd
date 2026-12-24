import { createHeroArt } from "./humanoidArt";
import { createNpcArt } from "./npcArt";
import { PixelSurface } from "./pixelArt";
import type { HeroVisualDescriptor } from "./heroVisuals";
import type { NpcVisualDescriptor } from "./npcVisuals";
import { createMonsterArt } from "./monsterArt";
import type { Monster } from "../data/monsters";

export type PortraitVisual =
  | { readonly kind: "hero"; readonly visual: HeroVisualDescriptor }
  | { readonly kind: "npc"; readonly visual: NpcVisualDescriptor }
  | { readonly kind: "monster"; readonly monster: Monster };

/** Head and shoulders, cut from the same figure that walks the map. */
export function createBust(source: PixelSurface): PixelSurface {
  const art = new PixelSurface(48, 48);
  for (let y = 0; y < 48; y++) {
    const from = (y * source.width + 8) * 4;
    art.pixels.set(source.pixels.subarray(from, from + 48 * 4), y * 48 * 4);
  }
  return art;
}

export function createHeroPortraitArt(descriptor: HeroVisualDescriptor): PixelSurface {
  return createBust(createHeroArt(descriptor, "front", "standard"));
}

export function createNpcPortraitArt(visual: NpcVisualDescriptor): PixelSurface {
  return createBust(createNpcArt(visual));
}

export function createMonsterPortraitArt(monster: Monster): PixelSurface {
  const source = createMonsterArt(monster);
  const art = new PixelSurface(48, 48);
  // Area averaging keeps small faces readable at half size.
  const step = source.width / 48;
  const rise = Math.floor((48 - source.height / step) / 2);
  for (let y = 0; y < 48; y++) {
    for (let x = 0; x < 48; x++) {
      let red = 0, green = 0, blue = 0, count = 0;
      for (let v = Math.floor((y - rise) * step); v < (y - rise + 1) * step; v++) {
        for (let u = Math.floor(x * step); u < (x + 1) * step; u++) {
          const index = (v * source.width + u) * 4;
          if (v < 0 || v >= source.height || !source.pixels[index + 3]) continue;
          red += source.pixels[index]!; green += source.pixels[index + 1]!; blue += source.pixels[index + 2]!;
          count++;
        }
      }
      if (count >= step * step / 2) art.pixel(x, y, (Math.round(red / count) << 16) | (Math.round(green / count) << 8) | Math.round(blue / count));
    }
  }
  return art;
}
