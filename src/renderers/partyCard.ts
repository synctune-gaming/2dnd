import * as Phaser from "phaser";
import { TILE_SIZE } from "../config";
import type { LayoutRect } from "../systems/layout";
import type { PlayerState } from "../systems/player";
import { getAccessibilityPreferences } from "../systems/accessibility";
import {
  createPartyCardRows, isTileUnderRect, layoutPartyCard, PARTY_CARD_BAR_HEIGHT,
  type PartyCardMember, type PartyCardRow, type PartyCardTextSize,
} from "../systems/partyCard";
import { getScaledBounds } from "../managers/layout";
import { createOverlayContainer } from "../utils/ui";

const TONE_COLORS: Record<PartyCardRow["tone"], number> = {
  healthy: 0x6cc46a, wounded: 0xe0b84a, critical: 0xe06a5a, down: 0x6b6b6b,
};
const MP_COLOR = 0x5a9de0;
const TEXT_STYLE = { fontFamily: "monospace", color: "#e7d7af" } as const;
const PAD = 8;
const OBSCURED_ALPHA = 0.28;

export interface PartyCardState {
  player: PlayerState;
  minimap: LayoutRect;
  timeLabel: string;
}

function getMembers(player: PlayerState): PartyCardMember[] {
  const companions = player.party.activeCompanionIds.flatMap((id) => {
    const companion = player.party.companions.find((entry) => entry.id === id);
    return companion ? [{ ...companion }] : [];
  });
  return [{ ...player, id: "hero" }, ...companions].map(({ id, name, level, hp, maxHp, mp, maxMp }) => ({
    id, name, level, hp, maxHp, mp, maxMp,
  }));
}

function measure(text: Phaser.GameObjects.Text): PartyCardTextSize {
  const bounds = getScaledBounds(text);
  return { width: bounds.width, height: bounds.height };
}

/** Moves a text so its scaled bounds start at the given point, whatever its origin or scale. */
function placeText(text: Phaser.GameObjects.Text, x: number, y: number): void {
  const bounds = getScaledBounds(text);
  text.setPosition(text.x + x - bounds.x, text.y + y - bounds.y);
}

/** Compact always-on party vitals for exploration, laid out opposite the minimap. */
export class PartyCardRenderer {
  private group: Phaser.GameObjects.Container | null = null;
  private panel: Phaser.GameObjects.Graphics | null = null;
  private labels: Phaser.GameObjects.Text[] = [];
  private vitals: Phaser.GameObjects.Text[] = [];
  private gold: Phaser.GameObjects.Text | null = null;
  private time: Phaser.GameObjects.Text | null = null;
  private summary: HTMLElement | null = null;
  private lastKey = "";
  private visible = false;
  private obscured = false;

  constructor(private readonly scene: Phaser.Scene) {}

  create(): void {
    const { width, height } = this.scene.cameras.main;
    this.group = createOverlayContainer(this.scene, "exploration-party", 19, { x: 0, y: 0, width, height })
      .setVisible(false);
    this.panel = this.scene.add.graphics().setData("layoutId", "party-card-panel");
    this.gold = this.scene.add.text(0, 0, "", { ...TEXT_STYLE, fontSize: "9px", color: "#f1d49a" })
      .setData("layoutId", "party-card-gold");
    this.time = this.scene.add.text(0, 0, "", { ...TEXT_STYLE, fontSize: "9px", color: "#c9d4dc" })
      .setData("layoutId", "party-card-time");
    this.group.add([this.panel, this.gold, this.time]);
    this.summary = document.createElement("div");
    this.summary.id = "exploration-party-summary";
    this.summary.setAttribute("role", "img");
    this.summary.hidden = true;
    this.summary.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
    const host = document.getElementById("game-inner");
    if (!host) throw new Error("[partyCard] Game container is unavailable.");
    host.append(this.summary);
  }

  setVisible(visible: boolean): void {
    if (this.visible === visible) return;
    this.visible = visible;
    this.group?.setVisible(visible);
    if (this.summary) this.summary.hidden = !visible;
  }

  update(state: PartyCardState): void {
    if (!this.group || !this.panel || !this.gold || !this.time) return;
    const { width, height } = this.scene.cameras.main;
    const rows = createPartyCardRows(getMembers(state.player));
    this.syncTextPool(rows.length);
    rows.forEach((row, index) => {
      this.labels[index]!.setText(row.label).setColor(row.tone === "down" ? "#9a9a9a" : "#e7d7af");
      this.vitals[index]!.setText(row.vitals);
    });
    this.gold.setText(`◆ ${state.player.gold}g`);
    this.time.setText(state.timeLabel);
    const layout = layoutPartyCard({ x: 0, y: 0, width, height }, state.minimap, {
      rows: rows.map((_, index) => ({ name: measure(this.labels[index]!), hp: measure(this.vitals[index]!) })),
      gold: measure(this.gold),
      time: measure(this.time),
    });
    const { bounds } = layout;
    const contrast = getAccessibilityPreferences().highContrast;
    const position = state.player.position;
    this.setObscured(isTileUnderRect(position.x, position.y, TILE_SIZE, bounds));
    const key = JSON.stringify([rows, layout, contrast]);
    if (key === this.lastKey) return;
    this.lastKey = key;
    const ids = [...this.labels, ...this.vitals, this.gold, this.time].map((text) => String(text.getData("layoutId")));
    this.panel.setData("layoutBounds", bounds).setData("layoutAllowOverlapWith", ids);
    const panel = this.panel.clear();
    panel.fillStyle(contrast ? 0x000000 : 0x25353d, 0.92).fillRoundedRect(bounds.x, bounds.y, bounds.width, bounds.height, 6);
    panel.lineStyle(1, contrast ? 0xffffff : 0xc4ad7c).strokeRoundedRect(bounds.x, bounds.y, bounds.width, bounds.height, 6);
    const inner = bounds.width - PAD * 2;
    const right = bounds.x + bounds.width - PAD;
    rows.forEach((row, index) => {
      const { textY, barY } = layout.rows[index]!;
      placeText(this.labels[index]!, bounds.x + PAD, textY);
      placeText(this.vitals[index]!, right - measure(this.vitals[index]!).width, textY);
      const hpWidth = row.mpRatio === null ? inner : Math.round(inner * 0.68);
      this.drawBar(bounds.x + PAD, barY, hpWidth, row.hpRatio, TONE_COLORS[row.tone], contrast);
      if (row.mpRatio !== null) {
        this.drawBar(bounds.x + PAD + hpWidth + 4, barY, inner - hpWidth - 4, row.mpRatio, MP_COLOR, contrast);
      }
    });
    panel.lineStyle(1, contrast ? 0xffffff : 0x4b5d66, 0.8)
      .lineBetween(bounds.x + PAD, layout.footerY - 1, right, layout.footerY - 1);
    placeText(this.gold, bounds.x + PAD, layout.footerY);
    placeText(this.time, right - measure(this.time).width, layout.footerY);
    if (this.summary) {
      const members = rows.map((row) => `${row.label}, HP ${row.vitals}${row.tone === "down" ? ", knocked out" : ""}`);
      this.summary.setAttribute("aria-label", `Party: ${members.join("; ")}. Gold ${state.player.gold}. ${state.timeLabel}.`);
    }
  }

  clear(): void {
    this.group?.destroy(true);
    this.group = null;
    this.panel = null;
    this.labels = [];
    this.vitals = [];
    this.gold = null;
    this.time = null;
    this.summary?.remove();
    this.summary = null;
    this.lastKey = "";
  }

  private setObscured(obscured: boolean): void {
    if (this.obscured === obscured || !this.group) return;
    this.obscured = obscured;
    this.group.setAlpha(obscured ? OBSCURED_ALPHA : 1);
  }

  private drawBar(x: number, y: number, width: number, ratio: number, color: number, contrast: boolean): void {
    if (!this.panel || width <= 0) return;
    const barHeight = PARTY_CARD_BAR_HEIGHT;
    this.panel.fillStyle(0x10171b, 1).fillRect(x, y, width, barHeight);
    if (ratio > 0) this.panel.fillStyle(color, 1).fillRect(x, y, Math.max(1, Math.round(width * ratio)), barHeight);
    this.panel.fillStyle(0xffffff, 0.18).fillRect(x, y, width, 1);
    if (contrast) this.panel.lineStyle(1, 0xffffff).strokeRect(x, y, width, barHeight);
  }

  private syncTextPool(count: number): void {
    if (!this.group) return;
    while (this.labels.length < count) {
      const index = this.labels.length;
      const label = this.scene.add.text(0, 0, "", { ...TEXT_STYLE, fontSize: "10px", fontStyle: "bold" })
        .setData("layoutId", `party-card-name-${index}`);
      const vital = this.scene.add.text(0, 0, "", { ...TEXT_STYLE, fontSize: "9px", color: "#c9d4dc" })
        .setData("layoutId", `party-card-hp-${index}`);
      this.labels.push(label);
      this.vitals.push(vital);
      this.group.add([label, vital]);
    }
    while (this.labels.length > count) {
      this.labels.pop()?.destroy();
      this.vitals.pop()?.destroy();
    }
  }
}
