/**
 * Shared UI helper functions for overlay panels.
 * Eliminates duplicated dim-background + bordered-panel patterns
 * used across overlay.ts, dialogue.ts, and scene files.
 */

import * as Phaser from "phaser";
import {
  registerLayoutGroup,
  updateLayoutGroupViewport,
} from "../managers/layout";
import { getAccessibilityPreferences } from "../systems/accessibility";
import { centeredRect, type LayoutInsets, type LayoutRect } from "../systems/layout";
import { UI_COLORS } from "../systems/uiTheme";

/** Standard panel background color. */
export const PANEL_BG_COLOR = UI_COLORS.panel;
/** Standard gold border color. */
export const BORDER_GOLD = UI_COLORS.gold;
/** Alternate warm border color. */
export const BORDER_WARM = UI_COLORS.border;

/** A release belongs only to the same live control that received its press. */
export function bindPointerRelease(
  target: Phaser.GameObjects.GameObject,
  activate: (pointer: Phaser.Input.Pointer) => void,
): () => void {
  const scene = target.scene;
  const pressed = new Set<number>();
  let disposed = false;
  const acceptsInput = (): boolean => !disposed && target.active && target.input?.enabled === true;
  const press = (pointer: Phaser.Input.Pointer): void => {
    if (acceptsInput()) pressed.add(pointer.id);
  };
  const release = (pointer: Phaser.Input.Pointer): void => {
    const owned = pressed.delete(pointer.id);
    if (owned && acceptsInput()) activate(pointer);
  };
  const cancel = (pointer: Phaser.Input.Pointer): void => { pressed.delete(pointer.id); };
  const clear = (): void => pressed.clear();
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    clear();
    target.off("pointerdown", press);
    target.off("pointerup", release);
    target.off("pointerupoutside", cancel);
    target.off(Phaser.GameObjects.Events.DESTROY, dispose);
    scene.game.events.off(Phaser.Core.Events.BLUR, clear);
    scene.game.events.off(Phaser.Core.Events.HIDDEN, clear);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dispose);
  };
  target.on("pointerdown", press);
  target.on("pointerup", release);
  target.on("pointerupoutside", cancel);
  target.once(Phaser.GameObjects.Events.DESTROY, dispose);
  scene.game.events.on(Phaser.Core.Events.BLUR, clear);
  scene.game.events.on(Phaser.Core.Events.HIDDEN, clear);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dispose);
  return dispose;
}

interface PanelLayout {
  w: number;
  h: number;
  panelW: number;
  panelH: number;
  px: number;
  py: number;
}

/** Calculate centered panel dimensions relative to the camera viewport. */
export function calcPanelLayout(
  scene: Phaser.Scene,
  panelW: number,
  panelH: number,
  offsetY = 0,
  safeArea: Partial<LayoutInsets> = {},
): PanelLayout {
  const w = scene.cameras.main.width;
  const h = scene.cameras.main.height;
  const panel = centeredRect(
    { x: 0, y: 0, width: w, height: h },
    { width: panelW, height: panelH },
    safeArea,
  );
  return {
    w,
    h,
    panelW: panel.width,
    panelH: panel.height,
    px: panel.x,
    py: panel.y + offsetY,
  };
}

/** Create a modal container and register its content bounds for debug/test audits. */
export function createOverlayContainer(
  scene: Phaser.Scene,
  id: string,
  depth: number,
  viewport?: { x: number; y: number; width: number; height: number },
): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0).setDepth(depth);
  registerLayoutGroup(scene, id, container, viewport);
  return container;
}

/** Update an overlay audit viewport after responsive panel bounds are measured. */
export function setOverlayViewport(
  scene: Phaser.Scene,
  id: string,
  viewport: { x: number; y: number; width: number; height: number },
): void {
  updateLayoutGroupViewport(scene, id, viewport);
}

/** Create a full-screen dim overlay graphics object. */
export function createDimGraphics(
  scene: Phaser.Scene,
  w: number,
  h: number,
  alpha = 0.6,
): Phaser.GameObjects.Graphics {
  const dim = scene.add.graphics();
  dim.fillStyle(0x000000, alpha);
  dim.fillRect(0, 0, w, h);
  return dim;
}

/** Create a bordered panel background graphics object. */
export function createPanelGraphics(
  scene: Phaser.Scene,
  px: number,
  py: number,
  panelW: number,
  panelH: number,
  bgAlpha = 0.95,
  borderColor: number = BORDER_GOLD,
): Phaser.GameObjects.Graphics {
  const bg = scene.add.graphics();
  paintPanel(bg, px, py, panelW, panelH, bgAlpha, borderColor);
  return bg;
}

const PANEL_RADIUS = 6;
const SLICE = 0.5;

function mixColor(from: number, to: number, amount: number): number {
  const channel = (shift: number): number => {
    const start = from >> shift & 255;
    return Math.round(start + ((to >> shift & 255) - start) * amount) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}

/** Lit from above: a soft shadow, a graded body, a hairline frame and small corner jewels. */
export function paintPanel(
  graphics: Phaser.GameObjects.Graphics, x: number, y: number, width: number, height: number,
  alpha = 0.94, borderColor: number = BORDER_GOLD, baseColor: number = PANEL_BG_COLOR,
): void {
  const radius = Math.min(PANEL_RADIUS, width / 4, height / 4);
  if (getAccessibilityPreferences().highContrast) {
    graphics.fillStyle(0x000000, 1).fillRoundedRect(x, y, width, height, radius);
    graphics.lineStyle(1.5, 0xffffff, 1).strokeRoundedRect(x, y, width, height, radius);
    return;
  }
  for (const spread of [3, 2, 1]) {
    graphics.lineStyle(1, 0x02060a, 0.12 * (4 - spread) * alpha)
      .strokeRoundedRect(x - spread + 0.5, y - spread + 1, width + spread * 2 - 1, height + spread * 2 - 1, radius + spread);
  }
  const top = mixColor(baseColor, 0x5f86a0, 0.26);
  const bottom = mixColor(baseColor, 0x04080d, 0.42);
  const row = (offset: number): void => {
    const edge = Math.max(0, radius - Math.min(offset, height - offset));
    const inset = radius - Math.sqrt(Math.max(0, radius * radius - edge * edge));
    graphics.fillStyle(mixColor(top, bottom, offset / height), alpha)
      .fillRect(x + inset, y + offset - SLICE / 2, width - inset * 2, SLICE);
  };
  for (let offset = SLICE / 2; offset < radius; offset += SLICE) { row(offset); row(height - offset); }
  const upper = mixColor(top, bottom, radius / height);
  const lower = mixColor(top, bottom, 1 - radius / height);
  graphics.fillGradientStyle(upper, upper, lower, lower, alpha).fillRect(x, y + radius, width, height - radius * 2);
  graphics.lineStyle(1, borderColor, 0.9).strokeRoundedRect(x, y, width, height, radius);
  if (width < 24 || height < 24) return;
  graphics.lineStyle(0.5, 0xffffff, 0.16).lineBetween(x + radius, y + 1.25, x + width - radius, y + 1.25);
  if (width < 90 || height < 60) return;
  graphics.lineStyle(0.5, borderColor, 0.32).strokeRoundedRect(x + 3.5, y + 3.5, width - 7, height - 7, radius - 2);
  for (const cornerX of [x + 3.5, x + width - 3.5]) {
    for (const cornerY of [y + 3.5, y + height - 3.5]) {
      paintJewel(graphics, cornerX, cornerY, 2.6, mixColor(borderColor, 0x000000, 0.35));
      paintJewel(graphics, cornerX, cornerY, 1.6, mixColor(borderColor, 0xffffff, 0.45));
    }
  }
}

/** A gauge with a dark groove and a fill lit from above. */
export function paintBar(
  graphics: Phaser.GameObjects.Graphics, { x, y, width, height }: LayoutRect, ratio: number, color: number,
  track = 0x10171b, outline: number | null = null,
): void {
  graphics.fillStyle(track, 1).fillRect(x, y, width, height);
  if (ratio > 0) {
    const fill = Math.max(1, Math.round((width - 1) * Math.min(1, ratio)));
    const [upper, lower] = [mixColor(color, 0xffffff, 0.28), mixColor(color, 0x000000, 0.24)];
    graphics.fillGradientStyle(upper, upper, lower, lower, 1).fillRect(x + 0.5, y + 0.5, fill, height - 1)
      .fillStyle(0xffffff, 0.28).fillRect(x + 0.5, y + 0.5, fill, 0.5);
  }
  if (outline !== null) graphics.lineStyle(1, outline, 0.9).strokeRect(x, y, width, height);
}

function paintJewel(graphics: Phaser.GameObjects.Graphics, x: number, y: number, size: number, color: number): void {
  graphics.fillStyle(color, 1)
    .fillTriangle(x - size, y, x, y - size, x + size, y)
    .fillTriangle(x - size, y, x, y + size, x + size, y);
}

/** A thin rule that fades out at its far end. */
export function paintFadingRule(graphics: Phaser.GameObjects.Graphics, x: number, y: number, width: number, color: number): void {
  const strong = width * 0.35;
  graphics.fillStyle(color, 0.85).fillRect(x, y, strong, 1);
  graphics.fillGradientStyle(color, color, color, color, 0.85, 0, 0.85, 0).fillRect(x + strong, y, width - strong, 1);
}

/** Scene-owned text alternative for something drawn on the canvas; the owner updates and removes it. */
export function createHiddenSummary(id: string): HTMLDivElement {
  const summary = document.createElement("div");
  summary.id = id;
  summary.setAttribute("role", "img");
  summary.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
  const host = document.getElementById("game-inner");
  if (!host) throw new Error(`[ui] The game container is unavailable for ${id}.`);
  host.append(summary);
  return summary;
}

/** Scene-owned polite status region; the owner removes it when its modal closes. */
export function createStatusAnnouncer(id: string): HTMLDivElement {
  const region = document.createElement("div");
  region.id = id;
  region.setAttribute("role", "status");
  region.setAttribute("aria-live", "polite");
  region.setAttribute("aria-atomic", "true");
  Object.assign(region.style, {
    position: "fixed", width: "1px", height: "1px",
    overflow: "hidden", clipPath: "inset(50%)",
  });
  document.body.append(region);
  return region;
}
