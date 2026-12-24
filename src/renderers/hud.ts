import * as Phaser from "phaser";
import type { PlayerState } from "../systems/player";
import { getChunk, getDungeon, getDungeonLevelMap } from "../data/map";
import { getAccessibilityPreferences } from "../systems/accessibility";
import { layoutVerticalStack } from "../systems/layout";
import { createMinimapPlan, getMinimapBounds, MINIMAP_TILES, type MinimapMarker } from "../systems/minimap";
import { getScaledBounds, subscribeOverlayReflow } from "../managers/layout";
import { createHiddenSummary, createOverlayContainer, paintPanel } from "../utils/ui";
import { isLocalDev } from "../config";
import { drawHeroArrow, drawMapPin } from "./minimapMarkers";
import { PartyCardRenderer } from "./partyCard";

/** Keep event-driven messages separate from location prompts and the persistent minimap. */
export function layoutHudMessages(
  scene: Phaser.Scene, background: Phaser.GameObjects.Graphics,
  message: Phaser.GameObjects.Text, location: Phaser.GameObjects.Text,
): void {
  const width = scene.cameras.main.width;
  const height = scene.cameras.main.height;
  const texts = [message, location].filter((text) => text.active && text.alpha > 0 && text.text.trim().length > 0);
  texts.forEach((text) => text.setWordWrapWidth(width - 24 - text.style.strokeThickness, true));
  const stack = layoutVerticalStack(texts.map((text, index) => ({
    id: String(index), width: text.displayWidth, height: text.displayHeight,
  })), { x: 12, width: width - 24, gap: 6, align: "center" });
  const top = Math.max(0, height - stack.height - 16);
  stack.items.forEach((item, index) => {
    const text = texts[index]!;
    const bounds = getScaledBounds(text);
    text.setPosition(text.x + item.x - bounds.x, text.y + top + 8 + item.y - bounds.y);
  });
  paintPanel(background.clear(), 1, top + 1, width - 2, height - top - 2, 0.95);
}

const PIN_RADIUS = 7;
/** Room for the panel's frame around the tiles. */
const FRAME = 3;

export class HUDRenderer {
  private group: Phaser.GameObjects.Container | null = null;
  private graphics: Phaser.GameObjects.Graphics | null = null;
  private summary: HTMLElement | null = null;
  private player: PlayerState | null = null;
  private isExplored: ((x: number, y: number) => boolean) | null = null;
  private bosses: ReadonlySet<string> = new Set();
  private lastKey = "";
  private visible = false;
  private dataset = "";
  private timeLabel = "";
  private readonly partyCard: PartyCardRenderer;

  constructor(private readonly scene: Phaser.Scene) {
    this.partyCard = new PartyCardRenderer(scene);
  }

  createHUD(): void {
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.clear());
    this.group = createOverlayContainer(this.scene, "exploration-minimap", 19, {
      x: 0, y: 0, width: this.scene.cameras.main.width, height: this.scene.cameras.main.height,
    }).setVisible(false);
    this.graphics = this.scene.add.graphics().setData("layoutId", "minimap-panel");
    this.group.add(this.graphics);
    this.summary = createHiddenSummary("exploration-minimap-summary");
    this.summary.hidden = true;
    this.partyCard.create();
    const unsubscribe = subscribeOverlayReflow(this.scene, () => this.redraw());
    this.group.once(Phaser.GameObjects.Events.DESTROY, unsubscribe);
  }

  updateHUD(
    player: PlayerState, isExplored: (x: number, y: number) => boolean,
    defeatedBosses: ReadonlySet<string>, timeLabel: string,
  ): void {
    this.player = player;
    this.timeLabel = timeLabel;
    this.isExplored = isExplored;
    this.bosses = defeatedBosses;
    this.redraw();
  }

  setVisible(visible: boolean): void {
    if (this.visible === visible) return;
    this.visible = visible;
    this.showMinimap();
    this.partyCard.setVisible(visible);
  }

  /** Towns have their own map screen instead. */
  private showMinimap(): void {
    const shown = this.visible && !this.player?.position.inCity;
    this.group?.setVisible(shown);
    if (this.summary) this.summary.hidden = !shown;
  }

  private redraw(): void {
    const player = this.player;
    if (!player || !this.isExplored || !this.graphics) return;
    const { position } = player;
    this.showMinimap();
    if (position.inCity) {
      this.partyCard.update({ player, minimap: null, timeLabel: this.timeLabel });
      this.clearDataset();
      return;
    }
    const dungeon = position.inDungeon ? getDungeon(position.dungeonId) : undefined;
    const chunk = position.inDungeon ? undefined : getChunk(position.chunkX, position.chunkY);
    const map = dungeon ? getDungeonLevelMap(dungeon, position.dungeonLevel) : chunk?.mapData;
    if (!map) throw new Error("[minimap] The current location has no canonical map.");
    const markers = new Map<string, MinimapMarker | undefined>();
    for (const boss of chunk?.bosses ?? []) if (this.bosses.has(boss.monsterId)) markers.set(`${boss.x},${boss.y}`, undefined);
    const plan = createMinimapPlan(map, position.x, position.y, this.isExplored, markers);
    const bounds = getMinimapBounds({ x: 0, y: 0, width: this.scene.cameras.main.width,
      height: this.scene.cameras.main.height }, position.x, position.y);
    this.partyCard.update({ player, minimap: bounds, timeLabel: this.timeLabel });
    if (isLocalDev()) {
      this.dataset = JSON.stringify({ bounds, cells: plan.cells.length, explored: plan.cells.filter((cell) => cell.explored).length });
      this.scene.game.canvas.dataset.explorationMinimap = this.dataset;
    }
    const contrast = getAccessibilityPreferences().highContrast;
    const key = JSON.stringify([plan, bounds, contrast]);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.graphics.setData("layoutBounds", bounds);
    const graphics = this.graphics.clear();
    const cellSize = (bounds.width - FRAME * 2) / MINIMAP_TILES;
    const left = bounds.x + FRAME;
    const top = bounds.y + FRAME;
    paintPanel(graphics, bounds.x, bounds.y, bounds.width, bounds.height, 0.9);
    for (const { column, row, color, explored, marker } of plan.cells) {
      const x = left + column * cellSize;
      const y = top + row * cellSize;
      graphics.fillStyle(contrast && explored ? 0xbfc5bb : color).fillRect(x, y, cellSize, cellSize);
      if (!marker || marker === "town" || marker === "dungeon") continue;
      const markColor = marker === "boss" ? 0xdd8b7b : 0xf1d49a;
      graphics.lineStyle(1, contrast ? 0xffffff : markColor).strokeRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);
      if (marker === "stairs") {
        graphics.fillStyle(markColor).fillRect(x + 3, y + 3, 5, 1.5).fillRect(x + 4.5, y + 4.5, 3.5, 1.5).fillRect(x + 6, y + 6, 2, 1.5);
      }
    }
    const pinInset = PIN_RADIUS + FRAME;
    for (const { column, row, marker } of plan.cells) {
      if (marker !== "town" && marker !== "dungeon") continue;
      // Pins are larger than a tile, so those at the edge lean inwards.
      const x = Phaser.Math.Clamp(left + (column + 0.5) * cellSize, bounds.x + pinInset, bounds.x + bounds.width - pinInset);
      const y = Phaser.Math.Clamp(top + (row + 0.5) * cellSize, bounds.y + pinInset, bounds.y + bounds.height - pinInset);
      drawMapPin(graphics, marker === "town" ? "home" : "dungeon", x, y, PIN_RADIUS, contrast);
    }
    drawHeroArrow(graphics, left + (plan.hero.column + 0.5) * cellSize, top + (plan.hero.row + 0.5) * cellSize, 6);
    graphics.lineStyle(1.5, contrast ? 0xffffff : 0xc4ad7c)
      .strokeRect(left, top, bounds.width - FRAME * 2, bounds.height - FRAME * 2);
    this.summary?.setAttribute("aria-label", plan.description);
  }

  private clearDataset(): void {
    if (this.scene.game.canvas.dataset.explorationMinimap === this.dataset) delete this.scene.game.canvas.dataset.explorationMinimap;
  }

  clear(): void {
    this.partyCard.clear();
    this.group?.destroy(true);
    this.group = null;
    this.graphics = null;
    this.summary?.remove();
    this.summary = null;
    this.clearDataset();
  }
}
