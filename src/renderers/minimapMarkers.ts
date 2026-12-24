import type * as Phaser from "phaser";
import { CITY_EMBLEMS, type EmblemId } from "../systems/cityEmblems";

/** A round pin with the same picture as the sign on the building. */
export function drawMinimapPin(graphics: Phaser.GameObjects.Graphics, emblem: EmblemId, x: number, y: number, radius: number, highContrast: boolean): void {
  graphics.fillStyle(highContrast ? 0x000000 : 0x1c2a33).fillCircle(x, y, radius)
    .lineStyle(0.8, highContrast ? 0xffffff : 0xd9c38f).strokeCircle(x, y, radius);
  const size = radius * 0.68;
  for (const { points, color } of CITY_EMBLEMS[emblem]) {
    graphics.fillStyle(color).fillPoints(points.map(([dx, dy]) => ({ x: x + dx * size, y: y - dy * size }) as Phaser.Math.Vector2), true);
  }
}
