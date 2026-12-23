import * as Phaser from "phaser";
import { Terrain, isWalkable } from "../data/map";
import { TILE_SIZE } from "../config";
import { artNoise } from "../systems/pixelArt";

const MAX_TORCHES = 12;

/** Wall tiles that carry a torch: explored, facing open floor, and picked without gameplay randomness. */
export function getTorchTiles(
  map: readonly (readonly Terrain[])[], level: number, isExplored: (x: number, y: number) => boolean,
): readonly { readonly x: number; readonly y: number }[] {
  const torches: Array<{ readonly x: number; readonly y: number }> = [];
  map.forEach((row, y) => row.forEach((terrain, x) => {
    if (torches.length >= MAX_TORCHES || terrain !== Terrain.DungeonWall || !isExplored(x, y) || artNoise(x, y, level) % 7 !== 0) return;
    const floor = map[y + 1]?.[x];
    if (floor !== undefined && isWalkable(floor) && isExplored(x, y + 1)) torches.push({ x, y });
  }));
  return torches;
}

export class DungeonLightingRenderer {
  private graphics: Phaser.GameObjects.Graphics | null = null;
  private lifecycleBound = false;

  constructor(private readonly scene: Phaser.Scene) {}

  render(map: Terrain[][], level: number, isExplored: (x: number, y: number) => boolean): void {
    if (!this.lifecycleBound) {
      this.lifecycleBound = true;
      this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.clear());
    }
    if (!this.graphics) this.graphics = this.scene.add.graphics().setDepth(6).setName("dungeon-torches");
    const graphics = this.graphics.clear();
    for (const { x, y } of getTorchTiles(map, level, isExplored)) {
      const px = x * TILE_SIZE + 16;
      const py = y * TILE_SIZE + 28;
      graphics.fillStyle(0xe8bd78, 0.12).fillEllipse(px, py + 14, 54, 33);
      graphics.fillStyle(0xf4cb86, 0.13).fillEllipse(px, py + 8, 32, 24);
      graphics.fillStyle(0x514131).fillRect(px - 1, py - 6, 3, 10);
      graphics.fillStyle(0xc98149).fillRect(px - 3, py - 10, 7, 5);
      graphics.fillStyle(0xf2d18d).fillRect(px - 1, py - 13, 3, 8);
    }
  }

  clear(): void {
    this.graphics?.destroy();
    this.graphics = null;
  }
}
