import * as Phaser from "phaser";
import { TILE_SIZE } from "../config";
import { MAP_HEIGHT, MAP_WIDTH } from "../data/mapTypes";
import { getScaledBounds, subscribeOverlayReflow } from "../managers/layout";
import { layoutAnchoredLabels, type LayoutRect } from "../systems/layout";
import { createOverlayContainer } from "../utils/ui";
import type { WorldView } from "./depth/worldView";

/** Place names and exits, kept readable above the map and apart from each other. */
export class MapLabels {
  private layer: Phaser.GameObjects.Container | null = null;
  private rows: Array<{
    object: Phaser.GameObjects.Text; id: string; x: number; y: number; maxWidth: number;
  }> = [];
  private obstructions: readonly LayoutRect[] = [];

  constructor(private readonly scene: Phaser.Scene, private readonly getWorld: () => WorldView | null) {}

  has(id: string): boolean {
    return this.rows.some((row) => row.id === id);
  }

  clear(obstruction: LayoutRect | null): void {
    this.layer?.destroy(true);
    this.layer = null;
    this.rows = [];
    this.obstructions = obstruction ? [obstruction] : [];
  }

  avoid(obstruction: LayoutRect): void {
    if (obstruction.x === this.obstructions[0]?.x) return;
    this.obstructions = [obstruction];
    this.reflow();
  }

  add(object: Phaser.GameObjects.Text, id: string, maxWidth = 160): void {
    if (!this.layer) {
      this.layer = createOverlayContainer(this.scene, "map-labels", 15, {
        x: 0, y: 0, width: MAP_WIDTH * TILE_SIZE, height: MAP_HEIGHT * TILE_SIZE,
      });
      const unsubscribe = subscribeOverlayReflow(this.scene, () => this.reflow());
      this.layer.once(Phaser.GameObjects.Events.DESTROY, unsubscribe);
    }
    object.setData("layoutId", id);
    this.rows.push({ object, id, x: object.x, y: object.y, maxWidth });
    this.layer.add(object);
    this.reflow();
  }

  reflow(): void {
    const viewport = { x: 0, y: 0, width: MAP_WIDTH * TILE_SIZE, height: MAP_HEIGHT * TILE_SIZE };
    const rows = this.rows.map((row) => {
      const world = this.getWorld();
      if (!world || row.id.endsWith("-location-name")) return { ...row, shown: true };
      // Signs hang above the tile they were painted over.
      const { x, y } = world.toScreen({ x: row.x, y: row.y + TILE_SIZE }, 1.35);
      return { ...row, x, y, shown: x > 0 && x < viewport.width && y > 0 && y < viewport.height };
    });
    rows.forEach(({ object, x, y, maxWidth, shown }) => {
      object.setVisible(shown);
      object.setPosition(x, y);
      object.setWordWrapWidth(
        maxWidth - (object.padding.left ?? 0) - (object.padding.right ?? 0) - object.style.strokeThickness, true,
      );
    });
    const visible = rows.filter(({ shown }) => shown);
    const layout = layoutAnchoredLabels(visible.map(({ object, id }) => ({
      id, bounds: getScaledBounds(object),
    })), viewport, 4, this.obstructions);
    layout.forEach((item, index) => {
      const { object } = visible[index]!;
      const bounds = getScaledBounds(object);
      object.setPosition(object.x + item.bounds.x - bounds.x, object.y + item.bounds.y - bounds.y);
    });
  }
}
