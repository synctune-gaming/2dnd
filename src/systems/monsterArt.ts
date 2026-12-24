import type { Monster } from "../data/monsters";
import { getMonsterPalette, type MonsterFamilyId } from "../data/monsterFamilies";
import {
  paintColossus, paintConstruct, paintCrown, paintDrake, paintElemental, paintFey, paintFlora, paintHydra, paintKraken,
  paintMimic, paintRaider, paintSkeleton, paintSlime, paintSpectre, paintSpider, paintWolf, type CreaturePainter,
} from "./monsterBodies";
import { mixPixelColors, type PixelSurface } from "./pixelArt";
import { layDown, type SculptMaterial, SculptSurface } from "./sculptArt";

export type MonsterArtPose = "idle" | "blink" | "ready" | "strike" | "cast" | "hurt" | "fallen";

const MATERIALS: Readonly<Record<MonsterFamilyId, SculptMaterial>> = {
  raider: "smooth", skeletal: "bone", colossus: "fur", lupine: "fur", drake: "scales", chimaera: "scales", stalker: "fur",
  slime: "gel", construct: "stone", spectral: "cloth", elemental: "mist", fey: "smooth", flora: "bark", mimic: "bark",
};
const INK = 0x14111f;

/** Where a boss wears its crown, relative to the body centre and feet. */
function getCrownPlace(monster: Monster): readonly [x: number, y: number] {
  switch (monster.family) {
    case "slime": return [0, -20];
    case "lupine": return [-12, -28];
    case "drake": return [-5, -35];
    case "chimaera": return monster.anatomy === "tentacled" ? [0, -37] : [-1, -36];
    case "stalker": return [-5, -17];
    case "mimic": return [0, -28];
    default: return [-1, -36];
  }
}

function paintBody(monster: Monster, painter: CreaturePainter): void {
  switch (monster.family) {
    case "raider": return paintRaider(painter, monster.size === "small" || monster.size === "tiny");
    case "skeletal": return paintSkeleton(painter);
    case "colossus": return paintColossus(painter);
    case "lupine": return paintWolf(painter);
    case "drake": return paintDrake(painter, monster.anatomy !== "serpent");
    case "chimaera": return monster.anatomy === "tentacled" ? paintKraken(painter) : paintHydra(painter, monster.anatomy === "hydra" ? 5 : 3);
    case "stalker": return paintSpider(painter);
    case "slime": return paintSlime(painter);
    case "construct": return paintConstruct(painter);
    case "spectral": return paintSpectre(painter);
    case "elemental": return paintElemental(painter);
    case "fey": return paintFey(painter);
    case "flora": return paintFlora(painter);
    case "mimic": return paintMimic(painter);
  }
}

/** Paints one creature frame; bosses use the same drawing with more real pixels per unit. */
export function createMonsterArt(monster: Monster, pose: MonsterArtPose = "idle"): PixelSurface {
  const art = monster.isBoss ? new SculptSurface(48, 44, 8 / 3, 28 / 11) : new SculptSurface(48, 44, 2);
  art.material = MATERIALS[monster.family];
  const palette = getMonsterPalette(monster);
  const x = art.width / 2 + (pose === "hurt" ? 2 : 0), y = art.height - (pose === "blink" ? 4.5 : 4);
  const painter: CreaturePainter = {
    art, palette, x, y, ink: mixPixelColors(palette.outline, INK, 0.66),
    blink: pose === "blink" || pose === "hurt" || pose === "fallen",
    attack: pose === "strike" ? 1 : pose === "ready" ? 0.5 : 0, casting: pose === "cast",
  };
  paintBody(monster, painter);
  if (monster.isBoss) {
    const [dx, dy] = getCrownPlace(monster);
    paintCrown(painter, x + dx, Math.max(8, y + dy));
  }
  if (pose === "cast") {
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      art.ellipse(x + Math.cos(angle) * 20, y - 20 + Math.sin(angle) * 16, 0.9, 0.9, palette.detail);
    }
  }
  const { surface } = art;
  if (pose !== "fallen") return surface;
  const floor = Math.round((y - 7) * surface.height / art.height);
  return layDown(surface, (px, py) => ({ x: px, y: floor + (py - floor) * 0.32 }));
}
