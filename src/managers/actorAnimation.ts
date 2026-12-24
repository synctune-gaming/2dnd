import * as Phaser from "phaser";
import {
  getMeleeAttackOffset,
  OncePresentation,
  resolveActorTextureFrame,
  resolveAnimationTiming,
  type ActorAnimationRole,
  type ActorAnimationState,
  type ActorTextureFamily,
  type GroundedActorInspection,
  type PresentationActorRef,
} from "../systems/animation";
import { gamePreferences, isReducedMotionEnabled } from "../systems/accessibility";

type AnimationTarget =
  | Phaser.GameObjects.Sprite
  | Phaser.GameObjects.Container;

interface ActorSnapshot {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
  angle: number;
  visible: boolean;
}

interface ActiveActorAnimation {
  lifecycle: OncePresentation;
  tweens: Phaser.Tweens.Tween[];
  timers: Phaser.Time.TimerEvent[];
  settle: () => void;
}

interface ActorRecord extends PresentationActorRef {
  target: AnimationTarget;
  textureFamily: ActorTextureFamily;
  snapshot: ActorSnapshot;
  currentState: ActorAnimationState;
  readonly externalPosition: boolean;
  readonly externalTexture: boolean;
  readonly grounded: boolean;
  readonly groundShadow?: Phaser.GameObjects.Ellipse;
  active?: ActiveActorAnimation;
  idleTween?: Phaser.Tweens.Tween;
}

export interface ActorAnimationBinding {
  readonly id: string;
  readonly role: ActorAnimationRole;
  readonly target: AnimationTarget;
  readonly textureFamily: ActorTextureFamily;
  /** Movement/facing renderers remain authoritative for world actors. */
  readonly externalPosition?: boolean;
  readonly externalTexture?: boolean;
  /** Keep visible feet planted during every pose, including idle and faint. */
  readonly grounded?: boolean;
  readonly groundShadow?: Phaser.GameObjects.Ellipse;
}

export interface ActorAnimationOptions {
  readonly direction?: -1 | 1;
  readonly persistent?: boolean;
  readonly frameIndex?: number;
  readonly restorePosition?: boolean;
  /** Horizontal distance an attack travels toward its target before returning. */
  readonly reach?: number;
  /** Keeps the pose at least this long, for effects that outlast it. */
  readonly holdMs?: number;
  readonly onComplete?: () => void;
}

export class ActorAnimationDirector {
  private readonly actors = new Map<string, ActorRecord>();
  private isCleaningUp = false;
  private disposed = false;
  private readonly unsubscribePreferences: () => void;
  private lastEvent = "idle";

  public constructor(private readonly scene: Phaser.Scene) {
    let reducedMotion = isReducedMotionEnabled();
    this.unsubscribePreferences = gamePreferences.subscribe(() => {
      if (this.disposed || reducedMotion === isReducedMotionEnabled()) return;
      reducedMotion = isReducedMotionEnabled();
      for (const record of this.actors.values()) {
        this.stopIdle(record);
        if (reducedMotion) {
          record.active?.settle();
          if (record.currentState === "idle") this.restoreActor(record);
        } else if (record.currentState === "idle") {
          this.startIdle(record);
        }
      }
    });
  }

  public bind(binding: ActorAnimationBinding): void {
    this.unbind(binding.id);
    const record: ActorRecord = {
      id: binding.id,
      role: binding.role,
      textureFamilyId: binding.textureFamily.id,
      target: binding.target,
      textureFamily: binding.textureFamily,
      snapshot: captureSnapshot(binding.target),
      currentState: "idle",
      externalPosition: binding.externalPosition === true,
      externalTexture: binding.externalTexture === true,
      grounded: binding.grounded === true,
      groundShadow: binding.groundShadow,
    };
    this.actors.set(binding.id, record);
    this.applyTexture(record, "idle", 0);
    this.startIdle(record);
  }

  public unbind(actorId: string): void {
    const record = this.actors.get(actorId);
    if (!record) return;
    this.actors.delete(actorId);
    this.stopActor(record, false);
    this.stopIdle(record);
  }

  public has(actorId: string): boolean {
    return this.actors.has(actorId);
  }

  public get state(): string {
    return this.lastEvent;
  }

  public get grounding(): readonly GroundedActorInspection[] {
    return [...this.actors.values()].flatMap((record) => {
      if (!record.grounded || !(record.target instanceof Phaser.GameObjects.Sprite)) return [];
      const sprite = record.target;
      const origin = record.textureFamily.groundOrigins?.[sprite.texture.key] ?? 1;
      return [{
        id: record.id, state: record.currentState, x: sprite.x,
        footY: sprite.y + (origin - sprite.originY) * sprite.displayHeight,
        groundY: record.snapshot.y, angle: sprite.angle,
        shadowX: record.groundShadow?.x, shadowY: record.groundShadow?.y,
      }];
    });
  }

  public isAnimating(actorId: string): boolean {
    return this.actors.get(actorId)?.active?.lifecycle.status === "pending";
  }

  public get isBusy(): boolean {
    for (const actor of this.actors.values()) {
      if (actor.active?.lifecycle.status === "pending") return true;
    }
    return false;
  }

  public refreshBase(actorId: string): void {
    const record = this.actors.get(actorId);
    if (!record) return;
    if (record.externalPosition) {
      record.snapshot.x = record.target.x;
      record.snapshot.y = record.target.y;
    } else if (!this.isAnimating(actorId)) {
      record.snapshot = captureSnapshot(record.target);
    }
  }

  public play(
    actorId: string,
    state: ActorAnimationState,
    options: ActorAnimationOptions = {},
  ): boolean {
    const record = this.actors.get(actorId);
    if (!record || !record.target.active) {
      options.onComplete?.();
      return false;
    }
    if (record.currentState === "faint" && state !== "faint") {
      options.onComplete?.();
      return false;
    }

    this.stopActor(record, true);
    this.stopIdle(record);
    this.restoreActor(record);
    record.currentState = state;
    this.lastEvent = `${actorId}:${state}`;
    this.applyTexture(record, state, options.frameIndex ?? 0);

    const timing = resolveAnimationTiming(state, isReducedMotionEnabled());
    const holdMs = Math.max(timing.holdMs, options.holdMs ?? 0);
    const persistent = options.persistent === true
      || state === "faint"
      || state === "defend";
    const restorePosition = options.restorePosition !== false;
    const active: ActiveActorAnimation = {
      lifecycle: new OncePresentation({
        onComplete: () => options.onComplete?.(),
        cleanup: () => {
          for (const tween of active.tweens.splice(0)) {
            tween.stop();
            tween.remove();
          }
          for (const timer of active.timers.splice(0)) {
            timer.remove(false);
          }
          const ownsActor = record.active === active;
          if (ownsActor) record.active = undefined;
          if (
            ownsActor && active.lifecycle.status === "completed" && !persistent
            && !this.isCleaningUp && record.target.active && this.actors.get(actorId) === record
          ) {
            this.restoreActor(record, restorePosition);
            record.snapshot.x = record.target.x;
            record.snapshot.y = record.target.y;
            record.currentState = "idle";
            this.applyTexture(record, "idle", 0);
            this.startIdle(record);
          }
        },
      }),
      tweens: [],
      timers: [],
      settle: () => {
        this.applyImmediatePose(record, state, options.direction ?? 1, persistent);
        active.lifecycle.complete();
      },
    };
    record.active = active;

    if (timing.immediate) {
      active.settle();
      return true;
    }

    if (!record.externalTexture && (record.textureFamily.frames[state]?.length ?? 0) > 1) {
      active.timers.push(this.scene.time.delayedCall(Math.round(timing.durationMs * 0.45), () => {
        if (!this.disposed && record.active === active && active.lifecycle.status === "pending") {
          this.applyTexture(record, state, 1);
        }
      }));
    }
    const tween = this.createStateTween(
      record,
      state,
      timing.durationMs,
      options.direction ?? 1,
      persistent,
      options.reach ?? 30,
      () => {
        if (this.disposed || record.active !== active || active.lifecycle.status !== "pending") return;
        if (holdMs > 0) {
          active.timers.push(this.scene.time.delayedCall(
            holdMs,
            () => active.lifecycle.complete(),
          ));
        } else {
          active.lifecycle.complete();
        }
      },
    );
    if (tween) active.tweens.push(tween);
    else active.lifecycle.complete();

    active.timers.push(this.scene.time.delayedCall(
      timing.delayMs + timing.durationMs + holdMs + 120,
      () => active.lifecycle.complete(),
    ));
    return true;
  }

  public setPersistentState(
    actorId: string,
    state: "idle" | "defend" | "faint",
  ): void {
    const record = this.actors.get(actorId);
    if (!record || !record.target.active) return;
    if (state === "idle") {
      if (this.isAnimating(actorId) || record.currentState === "idle") return;
      this.stopActor(record, true);
      this.restoreActor(record);
      record.currentState = "idle";
      this.applyTexture(record, "idle", 0);
      this.startIdle(record);
      return;
    }
    if (record.currentState === state) return;
    this.play(actorId, state, { persistent: true });
  }

  public cleanup(): void {
    this.disposed = true;
    this.unsubscribePreferences();
    this.isCleaningUp = true;
    for (const record of this.actors.values()) {
      this.stopActor(record, false);
      this.stopIdle(record);
    }
    this.actors.clear();
    this.isCleaningUp = false;
    this.lastEvent = "clean";
  }

  private createStateTween(
    record: ActorRecord,
    state: ActorAnimationState,
    durationMs: number,
    direction: -1 | 1,
    persistent: boolean,
    reach: number,
    onComplete: () => void,
  ): Phaser.Tweens.Tween | null {
    const target = record.target;
    const halfDuration = Math.max(1, Math.round(durationMs / 2));
    const verticalMotion = record.grounded ? 0 : 1;
    const tilt = record.grounded ? 0 : direction;
    const common = {
      targets: target,
      ease: "Sine.InOut",
      onComplete,
      ...(record.grounded ? { onUpdate: () => this.syncGroundShadow(record) } : {}),
    };

    switch (state) {
      case "idle":
        return null;
      case "walk":
        return this.scene.tweens.add({
          ...common,
          scaleY: record.snapshot.scaleY * 0.9,
          angle: 2 * tilt,
          duration: halfDuration,
          yoyo: true,
        });
      case "attack": {
        const motion = { progress: 0 };
        const distance = Math.max(0, reach);
        return this.scene.tweens.add({
          targets: motion,
          progress: 1,
          duration: durationMs,
          ease: "Linear",
          onUpdate: () => {
            if (!target.active) return;
            const offset = getMeleeAttackOffset(motion.progress, distance);
            const lean = Math.sin(motion.progress * Math.PI);
            target.setPosition(record.snapshot.x + offset * direction, record.snapshot.y - 3 * verticalMotion * lean);
            target.setAngle(-6 * tilt * lean);
            target.setScale(record.snapshot.scaleX * (1 + 0.05 * lean), record.snapshot.scaleY * (1 - 0.03 * lean));
            if (record.grounded) this.syncGroundShadow(record);
          },
          onComplete,
        });
      }
      case "cast":
        return this.scene.tweens.add({
          ...common,
          y: record.snapshot.y - 7 * verticalMotion,
          scaleX: record.snapshot.scaleX * 1.08,
          scaleY: record.snapshot.scaleY * 1.08,
          angle: -3 * tilt,
          duration: halfDuration,
          yoyo: true,
        });
      case "ability":
        return this.scene.tweens.add({
          ...common,
          y: record.snapshot.y - 5 * verticalMotion,
          angle: 8 * tilt,
          scaleX: record.snapshot.scaleX * 1.1,
          scaleY: record.snapshot.scaleY * 0.92,
          duration: halfDuration,
          yoyo: true,
        });
      case "item":
        return this.scene.tweens.add({
          ...common,
          y: record.snapshot.y - 10 * verticalMotion,
          scaleX: record.snapshot.scaleX * 1.05,
          scaleY: record.snapshot.scaleY * 1.05,
          duration: halfDuration,
          yoyo: true,
        });
      case "defend":
        return this.scene.tweens.add({
          ...common,
          scaleX: record.snapshot.scaleX * 1.1,
          scaleY: record.snapshot.scaleY * 0.9,
          duration: persistent ? durationMs : halfDuration,
          yoyo: !persistent,
        });
      case "damage":
        return this.scene.tweens.add({
          ...common,
          x: record.snapshot.x - 7 * direction,
          angle: -6 * tilt,
          duration: Math.max(1, Math.round(durationMs / 6)),
          repeat: 2,
          yoyo: true,
        });
      case "victory":
        return this.scene.tweens.add({
          ...common,
          y: record.snapshot.y - 14 * verticalMotion,
          angle: 4 * tilt,
          duration: halfDuration,
          yoyo: true,
        });
      case "faint":
        return this.scene.tweens.add({
          ...common,
          y: record.snapshot.y + 12 * verticalMotion,
          angle: record.grounded || this.hasStateFrame(record, "faint") ? 0 : 88 * direction,
          alpha: 0.28,
          duration: durationMs,
          ease: "Quad.In",
        });
      case "flee":
        return this.scene.tweens.add({
          ...common,
          x: record.snapshot.x - 70 * direction,
          alpha: persistent ? 0 : 0.45,
          duration: durationMs,
          ease: "Quad.In",
          yoyo: !persistent,
        });
    }
  }

  private applyImmediatePose(
    record: ActorRecord,
    state: ActorAnimationState,
    direction: -1 | 1,
    persistent: boolean,
  ): void {
    if (state === "faint") {
      record.target
        .setAngle(record.grounded || this.hasStateFrame(record, "faint") ? 0 : 88 * direction)
        .setAlpha(0.35)
        .setY(record.snapshot.y + (record.grounded ? 0 : 8));
    } else if (state === "defend") {
      record.target.setScale(
        record.snapshot.scaleX * 1.08,
        record.snapshot.scaleY * 0.92,
      );
    } else if (state === "flee" && persistent) {
      record.target.setAlpha(0);
    }
  }

  private applyTexture(
    record: ActorRecord,
    state: ActorAnimationState,
    frameIndex: number,
  ): void {
    if (this.disposed || !record.target.active || this.actors.get(record.id) !== record
      || record.externalTexture || !(record.target instanceof Phaser.GameObjects.Sprite)) return;
    const resolution = resolveActorTextureFrame(
      record.textureFamily,
      state,
      frameIndex,
      (textureKey) => this.scene.textures.exists(textureKey),
    );
    if (resolution.textureKey) {
      record.target.setTexture(resolution.textureKey);
      if (record.grounded) {
        record.target.setOrigin(0.5, record.textureFamily.groundOrigins?.[resolution.textureKey] ?? 1);
      }
    }
  }

  private startIdle(record: ActorRecord): void {
    this.stopIdle(record);
    if (isReducedMotionEnabled() || !record.target.active) return;
    const timing = resolveAnimationTiming("idle", false);
    record.idleTween = this.scene.tweens.add({
      targets: record.target,
      ...(record.externalPosition || record.grounded
        ? { scaleY: record.snapshot.scaleY * 1.025 }
        : { y: record.snapshot.y - (record.role === "boss" ? 3 : 2) }),
      duration: timing.durationMs,
      ease: "Sine.InOut",
      yoyo: true,
      repeat: -1,
      onYoyo: () => this.applyTexture(record, "idle", 1),
      onRepeat: () => this.applyTexture(record, "idle", 0),
    });
  }

  private hasStateFrame(record: ActorRecord, state: ActorAnimationState): boolean {
    return (record.textureFamily.frames[state] ?? []).some((frame) =>
      this.scene.textures.exists(frame.textureKey));
  }

  private stopActor(record: ActorRecord, restore: boolean): void {
    record.active?.lifecycle.cancel();
    record.active = undefined;
    if (restore && record.target.active) {
      this.restoreActor(record);
    }
  }

  private stopIdle(record: ActorRecord): void {
    record.idleTween?.stop();
    record.idleTween?.remove();
    record.idleTween = undefined;
  }

  private restoreActor(record: ActorRecord, restorePosition = true): void {
    if (record.externalPosition || !restorePosition) {
      restorePresentationSnapshot(record.target, record.snapshot);
    } else {
      restoreSnapshot(record.target, record.snapshot);
    }
    this.syncGroundShadow(record);
  }

  private syncGroundShadow(record: ActorRecord): void {
    if (record.grounded && record.groundShadow?.active
      && (record.groundShadow.x !== record.target.x || record.groundShadow.y !== record.snapshot.y)) {
      record.groundShadow.setPosition(record.target.x, record.snapshot.y);
    }
  }
}

function captureSnapshot(target: AnimationTarget): ActorSnapshot {
  return {
    x: target.x,
    y: target.y,
    scaleX: target.scaleX,
    scaleY: target.scaleY,
    alpha: target.alpha,
    angle: target.angle,
    visible: target.visible,
  };
}

function restoreSnapshot(
  target: AnimationTarget,
  snapshot: ActorSnapshot,
): void {
  target
    .setPosition(snapshot.x, snapshot.y)
    .setScale(snapshot.scaleX, snapshot.scaleY)
    .setAlpha(snapshot.alpha)
    .setAngle(snapshot.angle)
    .setVisible(snapshot.visible);
}

function restorePresentationSnapshot(
  target: AnimationTarget,
  snapshot: ActorSnapshot,
): void {
  target
    .setScale(snapshot.scaleX, snapshot.scaleY)
    .setAlpha(snapshot.alpha)
    .setAngle(snapshot.angle)
    .setVisible(snapshot.visible);
}
