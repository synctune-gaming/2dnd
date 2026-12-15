import * as Phaser from "phaser";
import { getAccessibilityPreferences, isReducedMotionEnabled } from "../systems/accessibility";
import type { RegionCard } from "../systems/regions";
import { getScaledBounds } from "../managers/layout";
import { createOverlayContainer } from "../utils/ui";

const VISIBLE_MS = 3200;
const FADE_MS = 350;
const PAD_X = 14;
const PAD_Y = 8;
const GAP = 3;
const TOP = 104;

function placeCentered(text: Phaser.GameObjects.Text, centerX: number, top: number): number {
  const bounds = getScaledBounds(text);
  text.setPosition(text.x + centerX - (bounds.x + bounds.width / 2), text.y + top - bounds.y);
  return top + bounds.height;
}

/** A brief, non-interactive title card when the hero crosses into a region. */
export class RegionCardRenderer {
  private group: Phaser.GameObjects.Container | null = null;
  private tween: Phaser.Tweens.Tween | null = null;
  private timer: Phaser.Time.TimerEvent | null = null;
  private announcer: HTMLElement | null = null;
  private lifecycleBound = false;

  constructor(private readonly scene: Phaser.Scene) {}

  show(card: RegionCard): void {
    if (!this.lifecycleBound) {
      this.lifecycleBound = true;
      this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    }
    this.clear();
    const { width } = this.scene.cameras.main;
    const contrast = getAccessibilityPreferences().highContrast;
    const group = createOverlayContainer(this.scene, "region-card", 18, { x: 0, y: 0, width, height: this.scene.cameras.main.height });
    this.group = group;
    const maxWidth = width - 48;
    const kicker = this.scene.add.text(0, 0, card.kicker.toUpperCase(), {
      fontFamily: "monospace", fontSize: "9px", color: contrast ? "#ffffff" : "#d9c38a", letterSpacing: 2,
    }).setData("layoutId", "region-card-kicker").setData("layoutAllowOverlapWith", ["region-card-panel"]);
    const name = this.scene.add.text(0, 0, card.name, {
      fontFamily: "monospace", fontSize: "18px", color: "#fff4d6", stroke: "#000000", strokeThickness: 3,
    }).setData("layoutId", "region-card-name").setData("layoutAllowOverlapWith", ["region-card-panel"]);
    const detail = this.scene.add.text(0, 0, card.detail, {
      fontFamily: "monospace", fontSize: "9px", color: contrast ? "#ffffff" : "#c9d4dc", align: "center",
      wordWrap: { width: maxWidth - PAD_X * 2, useAdvancedWrap: true },
    }).setData("layoutId", "region-card-detail").setData("layoutAllowOverlapWith", ["region-card-panel"]);
    const texts = [kicker, name, detail];
    const contentWidth = Math.min(maxWidth - PAD_X * 2, Math.max(...texts.map((text) => getScaledBounds(text).width)));
    const panelWidth = Math.ceil(contentWidth + PAD_X * 2);
    let bottom = TOP + PAD_Y;
    for (const text of texts) bottom = placeCentered(text, width / 2, bottom) + GAP;
    const panelHeight = Math.ceil(bottom - GAP + PAD_Y - TOP);
    const left = Math.round(width / 2 - panelWidth / 2);
    const panel = this.scene.add.graphics().setData("layoutId", "region-card-panel")
      .setData("layoutBounds", { x: left, y: TOP, width: panelWidth, height: panelHeight })
      .setData("layoutAllowOverlapWith", ["region-card-kicker", "region-card-name", "region-card-detail"]);
    panel.fillStyle(contrast ? 0x000000 : 0x14202a, contrast ? 1 : 0.82).fillRect(left, TOP, panelWidth, panelHeight)
      .lineStyle(1, contrast ? 0xffffff : 0xd1b780).strokeRect(left + 2, TOP + 2, panelWidth - 4, panelHeight - 4)
      .fillStyle(0xd1b780).fillRect(left + panelWidth / 2 - 20, TOP + panelHeight - 1, 40, 1);
    group.add([panel, ...texts]);
    this.announce(`${card.kicker}: ${card.name}. ${card.detail}.`);
    if (isReducedMotionEnabled()) {
      this.timer = this.scene.time.delayedCall(VISIBLE_MS, () => this.clear());
      return;
    }
    group.setAlpha(0);
    this.tween = this.scene.tweens.add({
      targets: group, alpha: 1, duration: FADE_MS, hold: VISIBLE_MS, yoyo: true, ease: "Sine.Out",
      onComplete: () => this.clear(),
    });
  }

  isVisible(): boolean {
    return this.group !== null;
  }

  private announce(message: string): void {
    if (!this.announcer) {
      const host = document.getElementById("game-inner");
      if (!host) return;
      this.announcer = document.createElement("div");
      this.announcer.id = "region-card-announcement";
      this.announcer.setAttribute("role", "status");
      this.announcer.setAttribute("aria-live", "polite");
      this.announcer.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
      host.append(this.announcer);
    }
    this.announcer.textContent = message;
  }

  clear(): void {
    this.tween?.remove();
    this.tween = null;
    this.timer?.remove();
    this.timer = null;
    this.group?.destroy(true);
    this.group = null;
  }

  private destroy(): void {
    this.clear();
    this.announcer?.remove();
    this.announcer = null;
  }
}
