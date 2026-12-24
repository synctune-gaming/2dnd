import * as Phaser from "phaser";
import { gamePreferences, getAccessibilityPreferences, isReducedMotionEnabled } from "../systems/accessibility";
import { EFFECT_PALETTES, type ActionEffect, type ActionEffectTiming } from "../systems/actionEffects";
import { drawCharge, drawConfetti, IMPACTS, TRAVELS, type EffectBrush, type EffectContext, type EffectPalette } from "../systems/effectMotifs";
import type { PixelPoint } from "../systems/pixelArt";
import { BATTLE_DEPTH } from "./battleDepth";

export interface ActionEffectTarget extends PixelPoint {
  readonly floor: number;
  readonly reach: number;
  readonly hit: boolean;
}

export interface ActionEffectRequest {
  readonly id: string;
  readonly effect: ActionEffect;
  readonly timing: ActionEffectTiming;
  readonly direction: -1 | 1;
  readonly from: PixelPoint;
  readonly feet: number;
  readonly targets: readonly ActionEffectTarget[];
  readonly title?: string;
}

interface ActiveEffect {
  readonly request: ActionEffectRequest;
  readonly contexts: readonly EffectContext[];
  readonly totalMs: number;
  readonly solid: Phaser.GameObjects.Graphics;
  readonly light: Phaser.GameObjects.Graphics;
  readonly shade: Phaser.GameObjects.Rectangle | null;
  readonly banner: Phaser.GameObjects.Text | null;
  readonly motion: { elapsed: number };
  tween: Phaser.Tweens.Tween | null;
  watchdog: Phaser.Time.TimerEvent | null;
}

const MAX_EFFECTS = 4;
const MAX_TARGETS = 6;
const SHADE_ALPHA = 0.5;
const CONTRAST_PALETTE: EffectPalette = { main: 0xffffff, light: 0xffffff, dark: 0x000000 };

class GraphicsBrush implements EffectBrush {
  constructor(private readonly solid: Phaser.GameObjects.Graphics, private readonly light: Phaser.GameObjects.Graphics) {}

  glow(x: number, y: number, radius: number, color: number, alpha: number): void {
    if (radius <= 0 || alpha <= 0) return;
    // Large glows need more steps before their edges stop reading as rings.
    const steps = radius > 24 ? 9 : 3;
    const strength = radius > 24 ? 0.13 : 0.36;
    for (let i = steps; i > 0; i--) this.light.fillStyle(color, alpha * strength).fillCircle(x, y, radius * i / steps);
  }

  ray(x1: number, y1: number, x2: number, y2: number, width: number, color: number, alpha: number): void {
    if (width > 0 && alpha > 0) this.light.lineStyle(width, color, alpha).lineBetween(x1, y1, x2, y2);
  }

  ring(x: number, y: number, radiusX: number, radiusY: number, width: number, color: number, alpha: number): void {
    if (radiusX > 0 && radiusY > 0 && alpha > 0) this.light.lineStyle(width, color, alpha).strokeEllipse(x, y, radiusX * 2, radiusY * 2, 28);
  }

  square(x: number, y: number, size: number, color: number, alpha: number): void {
    if (size > 0 && alpha > 0) this.solid.fillStyle(color, Math.min(1, alpha)).fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
  }

  shape(points: readonly PixelPoint[], color: number, alpha: number): void {
    const first = points[0];
    if (!first || alpha <= 0) return;
    this.solid.fillStyle(color, Math.min(1, alpha)).beginPath().moveTo(first.x, first.y);
    for (let i = 1; i < points.length; i++) this.solid.lineTo(points[i]!.x, points[i]!.y);
    this.solid.closePath().fillPath();
  }
}

/** Plays one move's own animation: gathering light, flight, then what lands on every target. */
export class ActionEffectRenderer {
  private readonly active = new Set<ActiveEffect>();
  private readonly unsubscribe: () => void;
  private disposed = false;

  constructor(private readonly scene: Phaser.Scene) {
    this.unsubscribe = gamePreferences.subscribe(() => {
      if (isReducedMotionEnabled()) this.clear();
    });
  }

  get activeCount(): number { return this.active.size; }

  get debugState(): string {
    return [...this.active].map((effect) => effect.request.id).join(",") || "none";
  }

  show(request: ActionEffectRequest): void {
    if (this.disposed || isReducedMotionEnabled()) return;
    if (this.active.size >= MAX_EFFECTS) {
      const [oldest] = this.active;
      if (oldest) this.remove(oldest);
    }
    const { effect, timing } = request;
    const contrast = getAccessibilityPreferences().highContrast;
    const palette = contrast ? CONTRAST_PALETTE : EFFECT_PALETTES[effect.palette];
    const targets = request.targets.slice(0, MAX_TARGETS);
    const contexts = targets.map((target, index): EffectContext => {
      const previous = effect.chain ? targets[index - 1] : undefined;
      return {
        from: previous ?? request.from, to: target, floor: target.floor, reach: target.reach, palette, count: effect.count,
        // A crowd shares the show, so the frame cost stays flat.
        power: targets.length > 3 && effect.power > 2 ? 2 : effect.power, seed: 97 + index * 41, direction: request.direction,
      };
    });
    const major = effect.power >= 3;
    const { width, height } = this.scene.cameras.main;
    const entry: ActiveEffect = {
      request, contexts, totalMs: timing.chargeMs + timing.travelMs + timing.impactMs, motion: { elapsed: 0 },
      solid: this.scene.add.graphics().setDepth(BATTLE_DEPTH.actionParticles - 1).setName("action-effect"),
      light: this.scene.add.graphics().setDepth(BATTLE_DEPTH.actionParticles).setName("action-effect-light")
        .setBlendMode(contrast ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD),
      shade: major && !contrast ? this.scene.add.rectangle(width / 2, height / 2, width * 1.1, height * 1.1, 0x070512).setDepth(BATTLE_DEPTH.actorShadows - 1).setAlpha(0) : null,
      banner: major && request.title ? this.scene.add.text(width / 2, height * 0.16, request.title, {
        fontSize: "17px", fontFamily: "monospace", fontStyle: "bold", color: "#ffffff", backgroundColor: "#0b0d14e0", padding: { x: 22, y: 6 },
      }).setOrigin(0.5).setDepth(BATTLE_DEPTH.frontWeather + 1).setAlpha(0).setName("action-effect-title") : null,
      tween: null, watchdog: null,
    };
    this.active.add(entry);
    entry.tween = this.scene.tweens.add({
      targets: entry.motion, elapsed: entry.totalMs, duration: entry.totalMs, ease: "Linear",
      onUpdate: () => this.draw(entry),
      onComplete: () => this.remove(entry),
    });
    entry.watchdog = this.scene.time.delayedCall(entry.totalMs + 200, () => this.remove(entry));
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribe();
    this.clear();
  }

  private clear(): void {
    for (const entry of this.active) this.remove(entry);
  }

  private draw(entry: ActiveEffect): void {
    if (!this.active.has(entry)) return;
    const { effect, timing, targets, feet } = entry.request;
    const { elapsed } = entry.motion;
    const contact = timing.chargeMs + timing.travelMs;
    const brush = new GraphicsBrush(entry.solid.clear(), entry.light.clear());
    // One slow swell and release, never a flash.
    const swell = Math.min(1, elapsed / 220, (entry.totalMs - elapsed) / 260);
    entry.shade?.setAlpha(SHADE_ALPHA * swell);
    entry.banner?.setAlpha(swell);
    const first = entry.contexts[0];
    if (!first) return;
    if (elapsed < timing.chargeMs) {
      drawCharge(brush, first, feet, elapsed / timing.chargeMs, effect.power > 1);
      return;
    }
    entry.contexts.forEach((context, index) => {
      if (elapsed < contact) {
        TRAVELS[effect.travel](brush, context, (elapsed - timing.chargeMs) / timing.travelMs);
        return;
      }
      if (!targets[index]?.hit) return;
      const t = Math.min(1, (elapsed - contact) / timing.impactMs);
      if (effect.power > 1) brush.glow(context.to.x, context.floor, context.reach * (1 + effect.power * 0.3), context.palette.main, 0.3 * (1 - t));
      IMPACTS[effect.impact](brush, context, t);
      if (effect.also) IMPACTS[effect.also](brush, context, t);
      if (effect.power > 2) drawConfetti(brush, context, t);
    });
  }

  private remove(entry: ActiveEffect): void {
    if (!this.active.delete(entry)) return;
    entry.watchdog?.remove(false);
    entry.tween?.stop();
    entry.tween?.remove();
    entry.solid.destroy();
    entry.light.destroy();
    entry.shade?.destroy();
    entry.banner?.destroy();
  }
}
