import type * as Phaser from "phaser";
import { CITY_EMBLEMS, type EmblemId } from "../systems/cityEmblems";

const EXIT_COLOR = 0xf1d49a;

/** A round pin with the same picture as the sign on the building. */
export function drawMapPin(graphics: Phaser.GameObjects.Graphics, emblem: EmblemId, x: number, y: number, radius: number, highContrast: boolean): void {
  graphics.fillStyle(highContrast ? 0x000000 : 0x1c2a33).fillCircle(x, y, radius)
    .lineStyle(0.8, highContrast ? 0xffffff : 0xd9c38f).strokeCircle(x, y, radius);
  const size = radius * 0.68;
  for (const { points, color } of CITY_EMBLEMS[emblem]) {
    graphics.fillStyle(color).fillPoints(points.map(([dx, dy]) => ({ x: x + dx * size, y: y - dy * size }) as Phaser.Math.Vector2), true);
  }
}

/** The white arrow that marks the hero, outlined to show on any ground. */
export function drawHeroArrow(graphics: Phaser.GameObjects.Graphics, x: number, y: number, size: number): void {
  const arrow = (scale: number): void => {
    graphics.fillTriangle(x, y - scale, x - scale * 0.8, y + scale * 0.8, x + scale * 0.8, y + scale * 0.8);
  };
  graphics.fillStyle(0x202c37);
  arrow(size);
  graphics.fillStyle(0xffffff);
  arrow(size * 0.65);
}

/** A ringed gold dot for a way out. */
export function drawExitMark(graphics: Phaser.GameObjects.Graphics, x: number, y: number, radius: number, highContrast: boolean): void {
  graphics.fillStyle(0x1c2a33).fillCircle(x, y, radius).fillStyle(highContrast ? 0xffffff : EXIT_COLOR).fillCircle(x, y, radius * 0.6);
}
