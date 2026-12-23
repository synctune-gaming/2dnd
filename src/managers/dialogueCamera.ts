import * as Phaser from "phaser";
import { isReducedMotionEnabled } from "../systems/accessibility";
import { frameDialogue, type Point } from "../systems/cameraShots";

/** Region cards, HUD and overlays start here; everything lower belongs to the map. */
const UI_DEPTH = 18;
const MOVE_MS = 420;
const RETURN_MS = 260;

export interface DialogueSubjects {
  readonly hero: Point;
  readonly speaker?: Point;
}

/** A lens that can move through the scene itself, instead of enlarging a flat picture of it. */
export interface DialogueLens {
  setFocus(focus: { readonly point: Point; readonly zoom: number } | null): void;
}

/**
 * Moves the main camera in on a conversation. A second camera draws the interface at its
 * usual size, and exists only until the map is back at its resting frame.
 */
export class DialogueCamera {
  private uiCamera: Phaser.Cameras.Scene2D.Camera | null = null;
  private tween: Phaser.Tweens.Tween | null = null;
  private subjects: DialogueSubjects | null = null;
  private shot = 0;
  private lens: DialogueLens | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly getSubjects: () => DialogueSubjects | null,
    private readonly getLens: () => DialogueLens | null = () => null,
  ) {}

  isActive(): boolean {
    return this.uiCamera !== null || this.lens !== null;
  }

  open(): void {
    this.shot = 0;
    this.subjects = isReducedMotionEnabled() ? null : this.getSubjects();
    this.move();
  }

  /** Cut to the other side of the conversation when a page turns. */
  advance(): void {
    this.shot++;
    this.move();
  }

  release(): void {
    this.subjects = null;
    this.releaseLens();
    if (!this.uiCamera) return;
    if (isReducedMotionEnabled()) {
      this.reset();
      return;
    }
    this.tweenTo({ scrollX: 0, scrollY: 0, zoom: 1 }, RETURN_MS, () => this.reset());
  }

  private move(): void {
    if (!this.subjects) return;
    const frame = frameDialogue(this.subjects.hero, this.subjects.speaker, this.shot);
    this.lens = this.getLens();
    if (this.lens) {
      const { width, height } = this.scene.cameras.main;
      this.lens.setFocus({ point: { x: frame.scrollX + width / 2, y: frame.scrollY + height / 2 }, zoom: frame.zoom });
      return;
    }
    if (!this.uiCamera) {
      const { width, height } = this.scene.cameras.main;
      this.uiCamera = this.scene.cameras.add(0, 0, width, height, false, "dialogue-ui");
      this.scene.events.on(Phaser.Scenes.Events.PRE_RENDER, this.assignLayers, this);
    }
    this.tweenTo(frame, MOVE_MS);
  }

  private tweenTo(
    frame: { readonly scrollX: number; readonly scrollY: number; readonly zoom: number },
    duration: number,
    onComplete?: () => void,
  ): void {
    this.stopTween();
    this.tween = this.scene.tweens.add({
      targets: this.scene.cameras.main, ...frame, duration, ease: "Sine.InOut", onComplete,
    });
  }

  private releaseLens(): void {
    this.lens?.setFocus(null);
    this.lens = null;
  }

  private stopTween(): void {
    this.tween?.stop();
    this.tween?.remove();
    this.tween = null;
  }

  /** Objects come and go mid-conversation, so every frame sorts them between the two cameras. */
  private assignLayers(): void {
    const ui = this.uiCamera;
    if (!ui) return;
    const { main } = this.scene.cameras;
    if (main.fadeEffect.isRunning) {
      this.reset();
      return;
    }
    for (const object of this.scene.children.list) {
      const depth = (object as Phaser.GameObjects.GameObject & { depth?: number }).depth ?? 0;
      const [hidden, shown] = depth >= UI_DEPTH ? [main.id, ui.id] : [ui.id, main.id];
      object.cameraFilter = (object.cameraFilter | hidden) & ~shown;
    }
  }

  /** Drop straight back to the resting frame; also the shutdown path. */
  reset(): void {
    this.stopTween();
    this.releaseLens();
    this.subjects = null;
    const ui = this.uiCamera;
    if (!ui) return;
    this.uiCamera = null;
    this.scene.events.off(Phaser.Scenes.Events.PRE_RENDER, this.assignLayers, this);
    const main = this.scene.cameras?.main;
    if (!main) return;
    const mask = ~(main.id | ui.id);
    for (const object of this.scene.children.list) object.cameraFilter &= mask;
    main.setScroll(0, 0).setZoom(1);
    this.scene.cameras.remove(ui);
  }
}
