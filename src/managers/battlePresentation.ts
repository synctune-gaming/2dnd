import { rumble } from "./rumble";
import * as Phaser from "phaser";
import { audioEngine } from "../systems/audio";
import {
  MELEE_CONTACT_FRACTION,
  resolveAnimationTiming,
  selectActorAnimationState,
  type ActorAnimationRole,
  type ActorTextureFamily,
  type PresentationActionKind,
} from "../systems/animation";
import {
  getAccessibilityPreferences,
  isReducedMotionEnabled,
} from "../systems/accessibility";
import type {
  BattleCombatantState,
  BattleCombatantId,
} from "../systems/groupCombat";
import {
  ActorAnimationDirector,
  type ActorAnimationBinding,
} from "./actorAnimation";
import { BATTLE_DEPTH } from "../renderers/battleDepth";
import { BattleImpactRenderer } from "../renderers/battleEffects";
import { describeBattleCue, type BattleCue, type BattleCueTone, type BattleImpactKind } from "../systems/battleEffects";
import type { DamageInteraction } from "../data/damageTypes";
import type { Element } from "../data/elements";
import { getActionEffectColor } from "../systems/battleChoreography";
import { getActionEffect, getActionEffectTiming, type ActionEffect, type ActionEffectSource, type ActionEffectTiming } from "../systems/actionEffects";
import { ActionEffectRenderer } from "../renderers/actionEffects";
import { BattleChoreographyRenderer } from "../renderers/battleChoreography";
import { isLocalDev } from "../config";

export interface BattlePresentationTarget {
  readonly targetId: BattleCombatantId;
  readonly hit: boolean;
  readonly damage: number;
  readonly healing: number;
  readonly elementalLabel?: DamageInteraction;
  readonly physicalLabel?: DamageInteraction;
}

const CUE_COLORS: Readonly<Record<BattleCueTone, number>> = {
  damage: 0xffffff,
  critical: 0xffd84a,
  heal: 0x8ff0a4,
  miss: 0xc9ced8,
  effect: 0xc6b2ff,
  guard: 0x8fd0ff,
  escape: 0x9be38c,
  blocked: 0xffc26b,
  faint: 0xd7d7d7,
};
const MAX_STACKED_CUES = 3;

export interface BattleActionPresentation {
  readonly actorId: BattleCombatantId;
  readonly kind: PresentationActionKind;
  readonly targets: readonly BattlePresentationTarget[];
  readonly critical?: boolean;
  readonly successful?: boolean;
  readonly element?: Element;
  readonly ranged?: boolean;
  /** Which move this is, so it gets its own animation. */
  readonly effect?: ActionEffectSource;
  /** Name shown on stage for the strongest moves. */
  readonly title?: string;
}

export interface BattleActorPresentationBinding {
  readonly id: BattleCombatantId;
  readonly role: ActorAnimationRole;
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly textureFamily: ActorTextureFamily;
  readonly groundShadow?: Phaser.GameObjects.Ellipse;
  /** Monsters are always grounded; party actors opt in when they own a contact shadow. */
  readonly grounded?: boolean;
}

export class BattlePresentationDirector {
  private readonly actors: ActorAnimationDirector;
  private readonly impacts: BattleImpactRenderer;
  private readonly choreography: BattleChoreographyRenderer;
  private readonly effects: ActionEffectRenderer;
  /** Scene time at which the latest action reaches its target. */
  private contactAt = 0;
  private readonly roles = new Map<BattleCombatantId, ActorAnimationRole>();
  private readonly sprites = new Map<
    BattleCombatantId,
    Phaser.GameObjects.Sprite
  >();
  private readonly transientObjects = new Set<Phaser.GameObjects.GameObject>();
  private readonly transientTweens = new Set<Phaser.Tweens.Tween>();
  private readonly transientTimers = new Set<Phaser.Time.TimerEvent>();
  private readonly faintedActors = new Set<BattleCombatantId>();
  private readonly activeCues = new Map<BattleCombatantId, number>();
  private readonly flashTimers = new Map<BattleCombatantId, Phaser.Time.TimerEvent>();
  private readonly eventHistory: string[] = [];
  private lastEvent = "idle";
  private lastGrounding = "";

  public constructor(private readonly scene: Phaser.Scene) {
    this.actors = new ActorAnimationDirector(scene);
    this.impacts = new BattleImpactRenderer(scene);
    this.choreography = new BattleChoreographyRenderer(scene);
    this.effects = new ActionEffectRenderer(scene);
  }

  public registerActor(binding: BattleActorPresentationBinding): void {
    const animationBinding: ActorAnimationBinding = {
      id: binding.id,
      role: binding.role,
      target: binding.sprite,
      textureFamily: binding.textureFamily,
      grounded: binding.grounded === true || binding.role === "monster" || binding.role === "boss",
      groundShadow: binding.groundShadow,
    };
    this.roles.set(binding.id, binding.role);
    this.sprites.set(binding.id, binding.sprite);
    this.actors.bind(animationBinding);
  }

  public get debugState(): string {
    if (this.lastEvent !== "clean" && isLocalDev()) {
      const grounding = JSON.stringify(this.actors.grounding);
      if (grounding !== this.lastGrounding) {
        this.lastGrounding = grounding;
        this.scene.game.canvas.dataset.battleGrounding = grounding;
      }
    }
    if (this.eventHistory.length > 0) {
      return `${this.eventHistory.join(">")} | Impacts: ${this.impacts.activeCount} [${this.impacts.debugState}] | Trails: ${this.choreography.activeCount} | Effects: ${this.effects.debugState}`;
    }
    return this.lastEvent === "idle" ? this.actors.state : this.lastEvent;
  }

  public get isBusy(): boolean {
    return this.actors.isBusy || this.choreography.activeCount > 0 || this.effects.activeCount > 0
      || (!isReducedMotionEnabled()
        && (this.transientTweens.size > 0 || this.transientTimers.size > 0 || this.impacts.activeCount > 0));
  }

  public presentAction(presentation: BattleActionPresentation): void {
    const role = this.roles.get(presentation.actorId);
    const direction: -1 | 1 = role === "monster" || role === "boss" ? -1 : 1;
    const actorState = selectActorAnimationState({
      alive: true,
      knockedOut: false,
      defending: presentation.kind === "defend",
      moving: false,
      action: presentation.kind,
      outcome: presentation.kind === "flee" && presentation.successful
        ? "flee"
        : "success",
    });
    this.recordEvent(
      `${presentation.actorId}:${actorState}:${presentation.kind}`
      + (isReducedMotionEnabled() ? ":immediate" : ""),
    );
    this.playActionAudio(presentation);
    const effect = presentation.effect ? getActionEffect(presentation.effect) : undefined;
    const melee = presentation.kind === "attack" ? presentation.ranged !== true : effect?.lunge === true;
    const strikeMs = Math.round(resolveAnimationTiming("attack", false).durationMs * MELEE_CONTACT_FRACTION);
    const timing = effect ? getActionEffectTiming(effect, strikeMs) : undefined;
    this.actors.play(presentation.actorId, melee ? "attack" : actorState, {
      direction,
      holdMs: timing && !melee ? timing.chargeMs + timing.travelMs + timing.impactMs / 2 - resolveAnimationTiming(actorState, false).durationMs : 0,
      reach: melee ? this.getMeleeReach(presentation) : 12,
      persistent: presentation.kind === "flee"
        && presentation.successful === true,
    });

    if (presentation.kind === "defend") {
      this.spawnCue(presentation.actorId, { value: "GUARD", caption: "", tone: "guard", label: "defending" });
      this.spawnImpact(presentation.actorId, "guard", direction, false);
      return;
    }
    if (presentation.kind === "flee") {
      this.spawnCue(presentation.actorId, presentation.successful
        ? { value: "ESCAPED", caption: "", tone: "escape", label: "escaped" }
        : { value: "BLOCKED", caption: "", tone: "blocked", label: "escape blocked" });
      return;
    }

    if (!effect || presentation.kind === "attack") this.showTrail(presentation);
    if (effect && timing) this.showEffect(presentation, effect, timing, direction);
    const react = (): void => this.presentReactions(presentation, direction);
    if (isReducedMotionEnabled()) react();
    else {
      const contactDelay = timing ? timing.chargeMs + timing.travelMs : melee ? strikeMs : presentation.kind === "spell" ? 140 : 105;
      this.contactAt = this.scene.time.now + contactDelay;
      const timer = this.scene.time.delayedCall(contactDelay, () => {
        this.transientTimers.delete(timer);
        react();
      });
      this.transientTimers.add(timer);
    }
  }

  private showTrail(presentation: BattleActionPresentation): void {
    const actor = this.getActorSprite(presentation.actorId);
    if (!actor) return;
    const bounds = actor.getBounds();
    const kind = presentation.targets.some((target) => target.healing > 0) ? "heal"
      : presentation.kind === "spell" || presentation.kind === "ability" ? "spell"
        : presentation.ranged ? "ranged" : "melee";
    this.choreography.show(presentation.actorId, kind, { x: bounds.centerX, y: bounds.centerY - 8 },
      presentation.targets.flatMap((target) => {
        const sprite = this.getActorSprite(target.targetId);
        if (!sprite) return [];
        const targetBounds = sprite.getBounds();
        return [{ x: targetBounds.centerX, y: targetBounds.centerY - (target.hit ? 8 : 28) }];
      }), kind === "heal" ? 0x98cba1 : getActionEffectColor(presentation.element));
  }

  private showEffect(presentation: BattleActionPresentation, effect: ActionEffect, timing: ActionEffectTiming, direction: -1 | 1): void {
    const actor = this.getActorSprite(presentation.actorId);
    if (!actor) return;
    const bounds = actor.getBounds();
    this.effects.show({
      id: presentation.effect?.id ?? presentation.kind, effect, timing, direction, title: presentation.title,
      from: { x: bounds.centerX + direction * bounds.width * 0.22, y: bounds.centerY }, feet: bounds.bottom - 4,
      targets: presentation.targets.flatMap((target) => {
        const sprite = this.getActorSprite(target.targetId);
        if (!sprite) return [];
        const box = sprite.getBounds();
        return [{
          x: box.centerX, y: box.centerY + box.height * 0.06 - (target.hit ? 0 : 34), floor: box.bottom - 4,
          reach: Math.max(28, Math.min(74, box.width * 0.36)), hit: target.hit,
        }];
      }),
    });
  }

  private presentReactions(presentation: BattleActionPresentation, direction: -1 | 1): void {
    const power = presentation.effect ? getActionEffect(presentation.effect)?.power ?? 1 : 1;
    let heavyHit = power >= 3 && presentation.targets.some((target) => target.hit && target.damage > 0);
    for (const target of presentation.targets) {
      const critical = presentation.critical === true && target.damage > 0;
      if (target.damage > 0 && target.hit) {
        this.actors.play(target.targetId, "damage", {
          direction: direction === 1 ? -1 : 1,
        });
        this.flashActor(target.targetId);
        heavyHit ||= critical || (!this.isEnemy(target.targetId) && target.damage >= 10);
      }
      this.spawnCue(target.targetId, describeBattleCue(target, critical));
      if (target.hit || target.healing > 0) {
        const kind: BattleImpactKind = target.healing > 0 || presentation.kind === "item" ? "heal"
          : presentation.kind === "attack" ? "strike"
            : presentation.kind === "ability" ? "ability" : "spell";
        this.spawnImpact(target.targetId, kind, direction, critical);
      }
    }
    if (heavyHit) rumble(presentation.critical ? "critical" : "hit");
    if (heavyHit && !isReducedMotionEnabled()) {
      this.scene.cameras.main.shake(presentation.critical || power === 4 ? 160 + power * 40 : 110, presentation.critical || power === 4 ? 0.007 : 0.004);
    }
  }

  /** Melee attackers travel to just short of their primary target's visible body. */
  private getMeleeReach(presentation: BattleActionPresentation): number {
    const actor = this.getActorSprite(presentation.actorId);
    const primary = presentation.targets.find((target) => target.targetId !== presentation.actorId);
    const target = primary ? this.getActorSprite(primary.targetId) : undefined;
    if (!actor || !target) return 30;
    const actorBounds = actor.getBounds();
    const targetBounds = target.getBounds();
    const gap = Math.abs(targetBounds.centerX - actorBounds.centerX)
      - (actorBounds.width + targetBounds.width) * 0.3;
    return Math.round(Math.max(24, Math.min(320, gap)));
  }

  /** One short white flash per struck actor; reduced motion keeps the sprite steady. */
  private flashActor(actorId: BattleCombatantId): void {
    const sprite = this.getActorSprite(actorId);
    if (!sprite || isReducedMotionEnabled() || getAccessibilityPreferences().highContrast) return;
    this.flashTimers.get(actorId)?.remove(false);
    sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    const timer = this.scene.time.delayedCall(70, () => {
      this.transientTimers.delete(timer);
      if (this.flashTimers.get(actorId) === timer) this.flashTimers.delete(actorId);
      if (sprite.active) sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    });
    this.flashTimers.set(actorId, timer);
    this.transientTimers.add(timer);
  }

  public presentFaint(actorId: BattleCombatantId, delayMs = 100): void {
    if (this.faintedActors.has(actorId)) return;
    this.faintedActors.add(actorId);
    const timer = this.scene.time.delayedCall(
      isReducedMotionEnabled() ? 0 : Math.max(180, delayMs, this.contactAt - this.scene.time.now + 80),
      () => {
        this.transientTimers.delete(timer);
        this.recordEvent(
          `${actorId}:faint`
          + (isReducedMotionEnabled() ? ":immediate" : ""),
        );
        this.actors.play(actorId, "faint", {
          direction: this.isEnemy(actorId) ? 1 : -1,
          persistent: true,
        });
        this.spawnCue(actorId, { value: "DOWN", caption: "", tone: "faint", label: "knocked out" });
        if (audioEngine.initialized) audioEngine.playFaintSFX();
      },
    );
    this.transientTimers.add(timer);
  }

  public presentVictory(combatantIds: readonly BattleCombatantId[]): void {
    for (const combatantId of combatantIds) {
      if (this.faintedActors.has(combatantId)) continue;
      this.actors.play(combatantId, "victory", {
        direction: this.isEnemy(combatantId) ? -1 : 1,
      });
    }
    this.recordEvent(`${combatantIds.join(",")}:victory`);
  }

  public syncCombatants(combatants: readonly BattleCombatantState[]): void {
    for (const combatant of combatants) {
      if (!this.actors.has(combatant.id)) continue;
      if (!combatant.isAlive || combatant.isKnockedOut) {
        this.presentFaint(combatant.id, 0);
      } else {
        this.actors.setPersistentState(
          combatant.id,
          combatant.isDefending ? "defend" : "idle",
        );
      }
    }
  }

  public cleanup(): void {
    if (this.lastEvent === "clean") return;
    this.choreography.destroy();
    this.effects.destroy();
    this.impacts.destroy();
    for (const [actorId, timer] of this.flashTimers) {
      timer.remove(false);
      const sprite = this.sprites.get(actorId);
      if (sprite?.active) sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    }
    this.flashTimers.clear();
    this.activeCues.clear();
    for (const timer of this.transientTimers) timer.remove(false);
    for (const tween of this.transientTweens) {
      tween.stop();
      tween.remove();
    }
    for (const object of this.transientObjects) object.destroy();
    this.transientTimers.clear();
    this.transientTweens.clear();
    this.transientObjects.clear();
    this.faintedActors.clear();
    this.eventHistory.length = 0;
    this.roles.clear();
    this.sprites.clear();
    this.actors.cleanup();
    if (this.scene.game.canvas.dataset.battleGrounding === this.lastGrounding) {
      delete this.scene.game.canvas.dataset.battleGrounding;
    }
    this.lastEvent = "clean";
  }

  private spawnCue(actorId: BattleCombatantId, cue: BattleCue): void {
    const sprite = this.getActorSprite(actorId);
    if (!sprite) return;
    const preferences = getAccessibilityPreferences();
    const bounds = sprite.getBounds();
    const stack = this.activeCues.get(actorId) ?? 0;
    this.activeCues.set(actorId, stack + 1);
    const color = preferences.highContrast ? "#ffffff" : `#${CUE_COLORS[cue.tone].toString(16).padStart(6, "0")}`;
    const numeric = /^[+]?\d+$/.test(cue.value);
    const emphasis = cue.tone === "critical";
    const text = this.scene.add.text(0, 0, cue.value, {
      fontSize: emphasis ? "22px" : numeric ? "17px" : "12px",
      fontFamily: "monospace",
      fontStyle: "bold",
      color,
      stroke: "#0b0d14",
      strokeThickness: emphasis ? 5 : 4,
      ...(preferences.highContrast ? { backgroundColor: "#000000", padding: { x: 3, y: 1 } } : {}),
    }).setOrigin(0.5, 1);
    const parts: Phaser.GameObjects.Text[] = [text];
    if (cue.caption) {
      parts.push(this.scene.add.text(0, -text.displayHeight + 2, cue.caption, {
        fontSize: "9px", fontFamily: "monospace", fontStyle: "bold",
        color: preferences.highContrast ? "#ffffff" : cue.tone === "critical" ? "#ffd84a" : "#ffe7b3",
        stroke: "#0b0d14", strokeThickness: 3,
      }).setOrigin(0.5, 1));
    }
    const offset = Math.min(stack, MAX_STACKED_CUES - 1) * 16;
    const cueObject = this.scene.add.container(bounds.centerX, bounds.top + 6 - offset, parts)
      .setDepth(BATTLE_DEPTH.actionParticles + 1)
      .setData("battleCue", cue.label);
    this.transientObjects.add(cueObject);
    const release = (): void => {
      this.transientObjects.delete(cueObject);
      cueObject.destroy();
      const remaining = (this.activeCues.get(actorId) ?? 1) - 1;
      if (remaining > 0) this.activeCues.set(actorId, remaining);
      else this.activeCues.delete(actorId);
    };
    if (isReducedMotionEnabled()) {
      const timer = this.scene.time.delayedCall(700, () => {
        this.transientTimers.delete(timer);
        release();
      });
      this.transientTimers.add(timer);
      return;
    }
    cueObject.setScale(0.4);
    const drift = (stack % 2 === 0 ? 1 : -1) * 6;
    const pop = this.scene.tweens.add({
      targets: cueObject,
      scale: emphasis ? 1.35 : 1.15,
      duration: 110,
      ease: "Back.Out",
      onComplete: () => {
        this.transientTweens.delete(pop);
        const rise = this.scene.tweens.add({
          targets: cueObject,
          scale: 1,
          x: cueObject.x + drift,
          y: cueObject.y - 22,
          alpha: { from: 1, to: 0 },
          delay: emphasis ? 320 : 220,
          duration: 520,
          ease: "Quad.Out",
          onComplete: () => {
            this.transientTweens.delete(rise);
            release();
          },
        });
        this.transientTweens.add(rise);
      },
    });
    this.transientTweens.add(pop);
  }

  private spawnImpact(
    actorId: BattleCombatantId,
    kind: BattleImpactKind,
    direction: -1 | 1,
    critical: boolean,
  ): void {
    const sprite = this.getActorSprite(actorId);
    if (!sprite) return;
    const bounds = sprite.getBounds();
    this.impacts.show(actorId, bounds.centerX, bounds.centerY, { kind, direction, critical });
  }

  private playActionAudio(presentation: BattleActionPresentation): void {
    if (!audioEngine.initialized) return;
    if (presentation.kind === "attack") {
      if (presentation.critical) audioEngine.playCriticalHitSFX();
      else if (presentation.targets.some((target) => target.hit)) {
        audioEngine.playAttackSFX();
      } else {
        audioEngine.playMissSFX();
      }
    } else if (presentation.kind === "spell") {
      audioEngine.playSpellSFX();
    } else if (presentation.kind === "ability") {
      audioEngine.playAbilitySFX();
    } else if (presentation.kind === "item") {
      audioEngine.playPotionSFX();
    } else if (presentation.kind === "defend") {
      audioEngine.playDefendSFX();
    } else if (presentation.kind === "flee") {
      audioEngine.playFleeSFX();
    }
  }

  private getActorSprite(
    actorId: BattleCombatantId,
  ): Phaser.GameObjects.Sprite | undefined {
    const sprite = this.sprites.get(actorId);
    return sprite?.active ? sprite : undefined;
  }

  private isEnemy(actorId: BattleCombatantId): boolean {
    const role = this.roles.get(actorId);
    return role === "monster" || role === "boss";
  }

  private recordEvent(event: string): void {
    this.lastEvent = event;
    this.eventHistory.push(event);
    if (this.eventHistory.length > 8) this.eventHistory.shift();
  }
}
