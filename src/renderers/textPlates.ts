import * as Phaser from "phaser";
import { getAccessibilityPreferences } from "../systems/accessibility";

const RADIUS = 4;

function paintPlate(context: CanvasRenderingContext2D, width: number, height: number): void {
  const radius = Math.min(RADIUS, height / 3, width / 3);
  context.beginPath();
  context.roundRect(0, 0, width, height, radius);
  context.fill();
  if (getAccessibilityPreferences().highContrast) return;
  const light = context.createLinearGradient(0, 0, 0, height);
  light.addColorStop(0, "rgba(255,255,255,0.13)");
  light.addColorStop(0.5, "rgba(255,255,255,0)");
  light.addColorStop(1, "rgba(0,0,0,0.2)");
  context.fillStyle = light;
  context.fill();
  context.beginPath();
  context.roundRect(0.5, 0.5, width - 1, height - 1, radius);
  context.lineWidth = 0.75;
  context.strokeStyle = "rgba(217,195,143,0.38)";
  context.stroke();
}

/** Buttons and labels with a background get a rounded, lit plate instead of a flat box. */
export function installTextPlates(): void {
  const prototype = Phaser.GameObjects.Text.prototype;
  const update = prototype.updateText;
  prototype.updateText = function updateWithPlate(this: Phaser.GameObjects.Text): Phaser.GameObjects.Text {
    const { context, style } = this;
    if (!style.backgroundColor || typeof context.roundRect !== "function") return update.call(this);
    const fillRect = context.fillRect;
    // The background is the first box the text draws, before any letter.
    context.fillRect = (_x, _y, width, height) => {
      context.fillRect = fillRect;
      const resolution = style.resolution || 1;
      paintPlate(context, width / resolution, height / resolution);
    };
    try {
      return update.call(this);
    } finally {
      context.fillRect = fillRect;
    }
  };
}
