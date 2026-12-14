import * as Phaser from "phaser";
import { gamePreferences, isReducedMotionEnabled } from "../systems/accessibility";
import { getRevealedLength, getTypewriterSchedule } from "../systems/typewriter";

/**
 * Reveals an already measured Text object character by character. The copy is
 * pre-wrapped first, so lines never jump while a word is being typed. Reduced
 * motion, completion, a preference change and destruction all show the full copy.
 */
export class TypewriterText {
  private readonly lines: string;
  private readonly schedule: number[];
  private readonly startedAt: number;
  private timer: Phaser.Time.TimerEvent | null = null;
  private shown = -1;
  private finished = false;
  private readonly unsubscribe: () => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly text: Phaser.GameObjects.Text,
    private readonly onFinished: () => void = () => {},
  ) {
    this.lines = text.getWrappedText(text.text).join("\n");
    this.schedule = getTypewriterSchedule(this.lines);
    this.startedAt = scene.time.now;
    this.unsubscribe = gamePreferences.subscribe(() => {
      if (isReducedMotionEnabled()) this.complete();
    });
    text.once(Phaser.GameObjects.Events.DESTROY, () => this.dispose());
    if (isReducedMotionEnabled() || this.lines.length === 0) {
      this.complete();
      return;
    }
    text.setText("");
    this.timer = scene.time.addEvent({ delay: 16, loop: true, callback: () => this.tick() });
  }

  get revealing(): boolean {
    return !this.finished;
  }

  /** Show everything now. Returns true only when text was still being revealed. */
  complete(): boolean {
    if (this.finished) return false;
    this.finished = true;
    this.stopTimer();
    if (this.text.active) this.text.setText(this.lines);
    this.unsubscribe();
    this.onFinished();
    return true;
  }

  destroy(): void {
    this.dispose();
  }

  private tick(): void {
    if (!this.text.active) {
      this.dispose();
      return;
    }
    const visible = getRevealedLength(this.schedule, this.scene.time.now - this.startedAt);
    if (visible !== this.shown) {
      this.shown = visible;
      this.text.setText(this.lines.slice(0, visible));
    }
    if (visible >= this.lines.length) this.complete();
  }

  private dispose(): void {
    if (this.finished && !this.timer) return;
    this.finished = true;
    this.stopTimer();
    this.unsubscribe();
  }

  private stopTimer(): void {
    this.timer?.remove(false);
    this.timer = null;
  }
}
