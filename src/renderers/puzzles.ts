import * as Phaser from "phaser";
import { TILE_SIZE } from "../config";
import type { PuzzleDefinition, PuzzleElementArt } from "../data/puzzles";
import { isReducedMotionEnabled } from "../systems/accessibility";
import type { PuzzleState } from "../systems/puzzles";

type PuzzleArt = PuzzleElementArt | "tablet" | "seal";

const STONE = 0xa8a294;
const STONE_DARK = 0x5e5a52;
const LIT = 0xffd36b;

/** Facing arrows: north, east, south, west. */
const FACING = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

function paint(g: Phaser.GameObjects.Graphics, art: PuzzleArt, active: boolean, facing: number): void {
  const accent = active ? LIT : 0x7fa8b8;
  switch (art) {
    case "statue": {
      const [dx, dy] = FACING[facing] ?? FACING[0];
      g.fillStyle(0x000000, 0.35).fillEllipse(16, 29, 24, 6);
      g.fillStyle(STONE_DARK).fillRect(7, 23, 18, 6);
      g.fillStyle(STONE).fillRect(8, 21, 16, 5);
      g.fillStyle(STONE_DARK).fillRect(11, 9, 10, 13);
      g.fillStyle(STONE).fillRect(11, 9, 8, 13);
      g.fillStyle(STONE).fillCircle(16, 7, 5);
      const cx = 16 + dx * 9;
      const cy = 13 + dy * 9;
      g.fillStyle(accent).fillTriangle(cx + dx * 5, cy + dy * 5, cx - dy * 4, cy + dx * 4, cx + dy * 4, cy - dx * 4);
      break;
    }
    case "lever":
      g.fillStyle(STONE_DARK).fillRect(8, 14, 16, 14);
      g.fillStyle(STONE).fillRect(9, 13, 14, 11);
      g.lineStyle(4, 0x6b4a2b).lineBetween(16, 19, active ? 23 : 9, 6);
      g.fillStyle(accent).fillCircle(active ? 23 : 9, 6, 4);
      break;
    case "stone":
      g.fillStyle(0x000000, 0.35).fillEllipse(16, 29, 22, 6);
      g.fillStyle(STONE_DARK).fillRoundedRect(7, 4, 18, 25, 8);
      g.fillStyle(STONE).fillRoundedRect(8, 4, 15, 24, 7);
      g.lineStyle(2, accent).lineBetween(11, 12, 20, 12).lineBetween(11, 17, 20, 17).lineBetween(11, 22, 17, 22);
      break;
    case "plate":
      g.fillStyle(0x000000, 0.45).fillRect(3, 3, 26, 26);
      g.fillStyle(active ? 0x8a7a45 : STONE).fillRect(active ? 5 : 3, active ? 5 : 2, active ? 22 : 26, active ? 22 : 24);
      g.lineStyle(2, accent).strokeRect(8, 8, 16, 14);
      break;
    case "bell":
      g.fillStyle(0x4a3524).fillRect(14, 2, 4, 6).fillRect(8, 2, 16, 3);
      g.fillStyle(active ? LIT : 0xb98a3a).fillTriangle(16, 6, 7, 23, 25, 23);
      g.fillStyle(active ? 0xfff0b8 : 0x8a6428).fillRect(6, 22, 20, 3);
      g.fillStyle(0x4a3524).fillCircle(16, 27, 3);
      break;
    case "tablet":
      g.fillStyle(STONE_DARK).fillRect(5, 5, 22, 22);
      g.fillStyle(0xd8cfb4).fillRect(6, 5, 19, 20);
      g.lineStyle(1, 0x5b4a33);
      for (let y = 9; y <= 21; y += 4) g.lineBetween(9, y, y % 8 === 1 ? 22 : 19, y);
      break;
    case "seal":
      g.fillStyle(0x2c2a30).fillRect(1, 1, 30, 30);
      for (let x = 4; x <= 24; x += 6) g.fillStyle(0x7d8790).fillRect(x, 1, 4, 30);
      g.fillStyle(0x4c5560).fillRect(1, 8, 30, 3).fillRect(1, 21, 30, 3);
      g.fillStyle(LIT).fillCircle(16, 16, 4);
      break;
  }
}

/** Sprites for puzzle elements, their tablet and the seal in front of the hidden alcove. */
export class PuzzleRenderer {
  private readonly sprites = new Map<string, Phaser.GameObjects.Image>();

  constructor(private readonly scene: Phaser.Scene) {}

  clear(): void {
    for (const sprite of this.sprites.values()) {
      this.scene.tweens.killTweensOf(sprite);
      sprite.destroy();
    }
    this.sprites.clear();
  }

  render(
    puzzles: readonly PuzzleDefinition[],
    getState: (puzzle: PuzzleDefinition) => PuzzleState,
    isExplored: (x: number, y: number) => boolean,
  ): void {
    this.clear();
    for (const puzzle of puzzles) {
      const state = getState(puzzle);
      const place = (id: string, x: number, y: number, art: PuzzleArt, active = false, facing = 0): void => {
        if (!isExplored(x, y)) return;
        this.sprites.set(`${puzzle.id}:${id}`, this.scene.add
          .image((x + 0.5) * TILE_SIZE, (y + 0.5) * TILE_SIZE, this.getTexture(art, active, facing))
          .setDepth(6).setName("puzzle-element"));
      };
      puzzle.elements.forEach(({ x, y }, index) => puzzle.kind === "facing"
        ? place(String(index), x, y, puzzle.art, state.solved, state.progress[index])
        : place(String(index), x, y, puzzle.art, state.solved ? puzzle.solution.includes(index) : state.progress.includes(index)));
      place("tablet", puzzle.tablet.x, puzzle.tablet.y, "tablet");
      if (puzzle.seal && !state.solved) place("seal", puzzle.seal.x, puzzle.seal.y, "seal");
    }
  }

  pulse(puzzle: PuzzleDefinition, index: number): void {
    const sprite = this.sprites.get(`${puzzle.id}:${index}`);
    if (!sprite || isReducedMotionEnabled()) return;
    this.scene.tweens.add({ targets: sprite, scale: 1.2, duration: 110, yoyo: true });
  }

  private getTexture(art: PuzzleArt, active: boolean, facing: number): string {
    const key = `puzzle_${art}_${active ? "on" : "off"}_${facing}`;
    if (!this.scene.textures.exists(key)) {
      const g = this.scene.make.graphics({}, false);
      paint(g, art, active, facing);
      g.generateTexture(key, TILE_SIZE, TILE_SIZE);
      g.destroy();
    }
    return key;
  }
}
