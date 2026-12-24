import {
  isDicePresentationVisible,
  type DicePresentation,
  type DicePresentationEvent,
  type DicePresentationScope,
} from "../systems/dicePresentation";
import type { GamePreferences } from "../systems/accessibility";
import { getInputPromptSource } from "../systems/input";
import { debugLog } from "../config";
import { createDiceThrowMotion } from "../systems/diceMotion";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** Each solid seen from above: its silhouette, then the faces that catch the light. */
const DIE_ART: Readonly<Record<number, { outline: string; faces: readonly (readonly [points: string, light: number])[]; numberY: number }>> = {
  4: { outline: "16,2 30,28 2,28", faces: [["16,2 16,19 2,28", 0.2], ["16,2 30,28 16,19", -0.12], ["2,28 16,19 30,28", -0.26]], numberY: 20.5 },
  6: { outline: "16,1.5 29,8.5 29,23.5 16,30.5 3,23.5 3,8.5", faces: [["16,1.5 29,8.5 16,15.5 3,8.5", 0.26], ["3,8.5 16,15.5 16,30.5 3,23.5", 0.04], ["29,8.5 29,23.5 16,30.5 16,15.5", -0.2]], numberY: 16.5 },
  8: { outline: "16,1.5 29.5,10 29.5,22 16,30.5 2.5,22 2.5,10", faces: [["16,1.5 28,22 4,22", 0.14], ["16,1.5 4,22 2.5,22 2.5,10", 0.28], ["16,1.5 29.5,10 29.5,22 28,22", -0.14], ["4,22 28,22 16,30.5", -0.28]], numberY: 16.5 },
  10: { outline: "16,1.5 30,12 30,19 16,30.5 2,19 2,12", faces: [["16,1.5 24,17 16,21.5 8,17", 0.16], ["16,1.5 8,17 2,19 2,12", 0.28], ["16,1.5 30,12 30,19 24,17", -0.12], ["2,19 8,17 16,21.5 16,30.5", -0.08], ["30,19 16,30.5 16,21.5 24,17", -0.28]], numberY: 14.5 },
  12: { outline: "16,1.5 24.5,4.3 29.8,11.5 29.8,20.5 24.5,27.7 16,30.5 7.5,27.7 2.2,20.5 2.2,11.5 7.5,4.3", faces: [["16,7.5 24,13.4 21,23 11,23 8,13.4", 0.14], ["16,1.5 16,7.5 8,13.4 2.2,11.5 7.5,4.3", 0.3], ["16,1.5 24.5,4.3 29.8,11.5 24,13.4 16,7.5", 0.04], ["2.2,11.5 8,13.4 11,23 7.5,27.7 2.2,20.5", 0.02], ["29.8,11.5 29.8,20.5 24.5,27.7 21,23 24,13.4", -0.2], ["7.5,27.7 11,23 21,23 24.5,27.7 16,30.5", -0.28]], numberY: 16.5 },
  20: { outline: "16,1.5 29,8.8 29,23.2 16,30.5 3,23.2 3,8.8", faces: [["16,8 24.5,21.5 7.5,21.5", 0.16], ["16,1.5 16,8 3,8.8", 0.32], ["16,1.5 29,8.8 16,8", 0.12], ["3,8.8 16,8 7.5,21.5", 0.24], ["29,8.8 24.5,21.5 16,8", -0.06], ["3,8.8 7.5,21.5 3,23.2", 0.06], ["29,8.8 29,23.2 24.5,21.5", -0.2], ["3,23.2 7.5,21.5 16,30.5", -0.14], ["29,23.2 16,30.5 24.5,21.5", -0.3], ["7.5,21.5 24.5,21.5 16,30.5", -0.22]], numberY: 17.2 },
};

function createSvgElement<K extends keyof SVGElementTagNameMap>(name: K, attributes: Readonly<Record<string, string | number>>): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NAMESPACE, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function createNumber(natural: number, y: number): SVGTextElement {
  const face = createSvgElement("text", {
    class: "die-number", "data-number": natural, x: 16, y, "text-anchor": "middle", "dominant-baseline": "central",
    "font-size": [11, 11, 10, 7.5][Math.min(3, String(natural).length)]!,
  });
  face.textContent = String(natural);
  return face;
}

function createDie(sides: number, natural: number, selected: boolean): HTMLDivElement {
  const die = document.createElement("div");
  die.className = `resolved-die${selected ? " selected" : ""}`;
  die.dataset.natural = String(natural);
  die.dataset.sides = String(sides);
  die.dataset.selected = String(selected);
  const art = DIE_ART[sides === 100 ? 10 : sides] ?? DIE_ART[20]!;
  const svg = createSvgElement("svg", { viewBox: "0 0 32 32", "aria-hidden": "true" });
  const outline = createSvgElement("polygon", { points: art.outline, class: "die-outline", "stroke-width": selected ? 2 : 1 });
  const faces = art.faces.map(([points, light]) => createSvgElement("polygon", {
    points, class: "die-facets", fill: light > 0 ? "#ffffff" : "#000000", "fill-opacity": Math.abs(light),
  }));
  const face = createNumber(natural, art.numberY);
  const caption = document.createElement("span");
  caption.textContent = `d${sides}${selected ? " selected" : ""}`;
  svg.append(outline, ...faces, face);
  die.append(svg, caption);
  return die;
}

export class DiceRollRenderer {
  readonly root: HTMLElement;
  private readonly glyphs: HTMLDivElement;
  private readonly result: HTMLParagraphElement | null;
  private readonly announcement: HTMLDivElement;
  private readonly fastForwardButton: HTMLButtonElement;
  private readonly animations = new Set<Animation>();
  private readonly stage: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly resizeObserver: ResizeObserver;
  private currentEvent: DicePresentationEvent | null = null;

  constructor(onFastForward: () => void, scope: DicePresentationScope = "transient") {
    const host = document.getElementById("game-inner");
    const canvasHost = document.getElementById("game-container");
    if (!host || !canvasHost) {
      throw new Error("[dice] Game container is unavailable.");
    }
    const canvas = canvasHost.querySelector("canvas");
    if (!canvas) throw new Error("[dice] Game canvas is unavailable.");
    this.canvas = canvas;
    this.stage = document.createElement("div");
    this.stage.id = "dice-roll-stage";
    this.stage.className = "dice-roll-stage resolved-dice";
    this.stage.hidden = true;
    this.stage.setAttribute("aria-hidden", "true");
    this.resizeObserver = new ResizeObserver(() => this.fitToCanvas());
    this.resizeObserver.observe(canvas);
    this.root = document.createElement("section");
    this.root.id = "dice-presentation";
    this.root.className = "dice-presentation";
    this.root.hidden = true;
    this.root.dataset.phase = "ready";
    this.root.dataset.scope = scope;
    this.root.setAttribute("aria-label", "Resolved dice");
    this.glyphs = this.stage;
    this.result = scope === "transient" ? document.createElement("p") : null;
    if (this.result) this.result.id = "dice-result";
    this.announcement = document.createElement("div");
    this.announcement.id = "dice-announcement";
    this.announcement.className = "dice-announcement";
    this.announcement.setAttribute("role", "status");
    this.announcement.setAttribute("aria-live", "polite");
    this.announcement.setAttribute("aria-atomic", "true");
    this.fastForwardButton = document.createElement("button");
    this.fastForwardButton.type = "button";
    this.fastForwardButton.id = "dice-fast-forward";
    this.fastForwardButton.dataset.action = "fastForwardDice";
    this.fastForwardButton.addEventListener("click", onFastForward);
    this.root.append(this.stage);
    if (this.result) this.root.append(this.result);
    this.root.append(this.fastForwardButton);
    const stopGameKeys = (event: KeyboardEvent): void => {
      if (event.code === "Escape") {
        this.restoreCanvasFocus();
      }
      if (event.code !== "KeyZ") event.stopPropagation();
    };
    this.root.addEventListener("keydown", stopGameKeys);
    this.root.addEventListener("keyup", stopGameKeys);
    host.append(this.root);
    host.append(this.announcement);
  }

  show(
    event: DicePresentationEvent,
    preferences: Readonly<GamePreferences>,
    announce = true,
  ): void {
    this.hide();
    this.currentEvent = event;
    this.root.dataset.phase = event.duration > 0 ? "animating" : "ready";
    this.root.dataset.sequence = String(event.sequence);
    this.root.dataset.category = event.presentation.category;
    this.root.dataset.label = event.presentation.label;
    this.root.dataset.skipped = "false";
    if (this.result) this.result.textContent = event.text;
    this.applyPreferences(preferences);
    const visible = isDicePresentationVisible(event.presentation, preferences.dice);
    if (announce && visible) this.announcement.textContent = event.text;
    if (visible) this.placeDice(event.duration, preferences);
    this.setResultVisibility(event.duration === 0, announce && visible);
    this.fastForwardButton.disabled = !visible || event.duration === 0;
    this.fastForwardButton.hidden = this.fastForwardButton.disabled;
    this.updatePrompt();
    if (this.result) this.result.scrollTop = 0;
  }

  applyPreferences(preferences: Readonly<GamePreferences>): void {
    if (this.root.dataset.phase === "fading") this.hide();
    this.root.style.setProperty(
      "--dice-text-scale", String(preferences.accessibility.textScale),
    );
    this.root.classList.toggle("high-contrast", preferences.accessibility.highContrast);
    this.stage.classList.toggle("high-contrast", preferences.accessibility.highContrast);
    this.stage.style.setProperty("--dice-text-scale", String(preferences.accessibility.textScale));
    this.root.dataset.frequency = preferences.dice.frequency;
    this.root.dataset.speed = preferences.dice.speed;
    const event = this.currentEvent;
    if (!event) return;
    const visible = isDicePresentationVisible(event.presentation, preferences.dice);
    this.root.hidden = !visible;
    this.cancelAnimations();
    this.glyphs.replaceChildren();
    this.stage.hidden = true;
    if (visible) {
      this.appendResultDice(event.presentation);
      this.placeDice(0, preferences);
    } else this.announcement.textContent = "";
    if (this.root.hidden && this.root.contains(document.activeElement)) {
      this.restoreCanvasFocus();
    }
  }

  private appendResultDice(view: DicePresentation, sharedGroups = new Set<string>()): void {
    const actionKey = `${view.actorId ?? ""}:${view.actionId ?? ""}`;
    const attackKey = `${actionKey}:attack`;
    if (view.roll && (!view.sharedRoll || !sharedGroups.has(attackKey))) {
      this.appendDiceGroup(view.category, 20, view.roll.naturalRolls, view.roll.selectedIndex);
      if (view.sharedRoll) sharedGroups.add(attackKey);
    } else if (view.components) {
      this.appendDiceGroup(view.category, view.components.sides, view.components.naturalRolls);
    }
    const effectKey = `${actionKey}:${view.effect?.kind}`;
    if (view.effect?.roll && (!view.effect.shared || !sharedGroups.has(effectKey))) {
      this.appendDiceGroup(view.effect.kind, view.effect.roll.sides, view.effect.roll.naturalRolls);
      if (view.effect.shared) sharedGroups.add(effectKey);
    }
    for (const result of view.additionalResults ?? []) this.appendResultDice(result, sharedGroups);
  }

  private appendDiceGroup(
    kind: string,
    sides: number,
    naturals: readonly number[],
    selectedIndex?: number,
  ): void {
    const group = document.createElement("div");
    group.className = "dice-group";
    group.dataset.rollKind = kind;
    const label = document.createElement("span");
    label.className = "dice-group-label";
    label.textContent = kind.charAt(0).toUpperCase() + kind.slice(1);
    const faces = document.createElement("div");
    faces.className = "dice-faces";
    naturals.forEach((natural, index) => faces.append(createDie(sides, natural, index === selectedIndex)));
    group.append(label, faces);
    this.glyphs.append(group);
  }

  private placeDice(duration: number, preferences: Readonly<GamePreferences>): void {
    for (const shadow of this.stage.querySelectorAll(".rolling-die-shadow")) shadow.remove();
    const bounds = this.canvas.getBoundingClientRect();
    const height = bounds.height * 0.52;
    const dice = [...this.glyphs.querySelectorAll<HTMLElement>(".resolved-die")];
    const motion = createDiceThrowMotion(dice.length, bounds.width, height, preferences.accessibility.textScale);
    this.stage.style.width = `${bounds.width}px`;
    this.stage.style.height = `${height}px`;
    this.stage.dataset.sequence = this.root.dataset.sequence;
    this.stage.hidden = dice.length === 0;
    this.fitToCanvas();
    for (const [index, die] of dice.entries()) {
      const path = motion[index]!;
      die.classList.add("rolling-die");
      die.style.left = `${path.x}px`;
      die.style.top = `${path.y}px`;
      die.style.width = `${path.size}px`;
      die.style.setProperty("--rolling-die-size", `${path.size}px`);
      const caption = die.querySelector("span");
      if (caption) caption.textContent = `d${die.dataset.sides}${die.dataset.selected === "true" ? "*" : ""}`;
      const shadow = document.createElement("div");
      shadow.className = "rolling-die-shadow";
      shadow.style.left = `${path.x}px`;
      shadow.style.top = `${path.y + path.size * 0.9}px`;
      shadow.style.width = `${path.size}px`;
      shadow.style.height = `${path.size * 0.15}px`;
      this.stage.append(shadow);
      if (duration === 0 || typeof die.animate !== "function") continue;
      this.ownAnimation(die.animate(path.frames.map((frame) => ({
        offset: frame.offset,
        transform: `translate3d(${frame.x}px,${frame.y}px,0) rotateZ(${frame.rotation}deg)`
          + ` rotateX(${frame.tilt}deg) rotateY(${frame.yaw}deg) scale(${frame.scaleX},${frame.scaleY})`,
      })), { duration, easing: "linear", fill: "forwards" }));
      this.ownAnimation(shadow.animate(path.frames.map((frame) => ({
        offset: frame.offset,
        transform: `translateX(${frame.x}px) scale(${frame.shadowScale},${frame.shadowScale})`,
        opacity: frame.shadowOpacity,
      })), { duration, easing: "linear", fill: "forwards" }));
    }
  }

  private fitToCanvas(): void {
    if (this.root.hidden) return;
    const bounds = this.canvas.getBoundingClientRect();
    this.root.style.left = `${bounds.left}px`;
    this.root.style.top = `${bounds.top + bounds.height * 0.05}px`;
    this.root.style.width = `${bounds.width}px`;
    this.root.style.height = `${bounds.height * 0.72}px`;
    this.stage.style.transformOrigin = "0 0";
    const originalWidth = Number.parseFloat(this.stage.style.width);
    const originalHeight = Number.parseFloat(this.stage.style.height);
    if (originalWidth > 0 && originalHeight > 0) {
      this.stage.style.transform = `scale(${bounds.width / originalWidth},${bounds.height * 0.52 / originalHeight})`;
    }
  }

  private ownAnimation(animation: Animation): void {
    this.animations.add(animation);
    void animation.finished.catch((error: unknown) => {
      this.animations.delete(animation);
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        debugLog("[dice] Visual animation failed", error);
      }
    });
  }

  updatePrompt(): void {
    const source = getInputPromptSource();
    const shortcut = source === "gamepad" ? "L3" : source === "keyboard" ? "Z" : "tap";
    this.fastForwardButton.textContent = `Skip (${shortcut})`;
    this.fastForwardButton.setAttribute("aria-label", `Fast-forward dice animation, ${shortcut}`);
  }

  settle(): void {
    this.cancelAnimations();
    this.root.dataset.phase = "ready";
    this.setResultVisibility(true, !this.root.hidden);
    if (document.activeElement === this.fastForwardButton) this.restoreCanvasFocus();
    this.fastForwardButton.disabled = true;
    this.fastForwardButton.hidden = true;
  }

  private setResultVisibility(revealed: boolean, announce: boolean): void {
    this.root.dataset.resultsRevealed = String(revealed);
    for (const die of this.glyphs.querySelectorAll<HTMLElement>(".resolved-die")) {
      die.dataset.revealed = String(revealed);
      die.querySelector(".die-number")?.setAttribute("visibility", revealed ? "visible" : "hidden");
      const selected = revealed && die.dataset.selected === "true";
      die.classList.toggle("selected", selected);
      die.querySelector(".die-outline")?.setAttribute("stroke-width", selected ? "2" : "1");
      const caption = die.querySelector("span");
      if (caption) caption.textContent = `d${die.dataset.sides}${selected ? "*" : ""}`;
    }
    if (this.currentEvent) {
      if (this.result) this.result.textContent = revealed ? this.currentEvent.text : "Rolling...";
      this.announcement.textContent = announce
        ? revealed ? this.currentEvent.text : "Rolling dice."
        : "";
    }
  }

  private cancelAnimations(): void {
    for (const animation of this.animations) animation.cancel();
    this.animations.clear();
  }

  private restoreCanvasFocus(): void {
    this.canvas.tabIndex = -1;
    this.canvas.focus({ preventScroll: true });
  }

  dismiss(duration: number): void {
    this.settle();
    const event = this.currentEvent;
    if (this.root.hidden || duration === 0 || typeof this.root.animate !== "function") {
      this.hide();
      return;
    }
    this.root.dataset.phase = "fading";
    const fade = this.root.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration, easing: "ease-out", fill: "forwards",
    });
    this.ownAnimation(fade);
    void fade.finished.then(() => {
      if (this.currentEvent === event) this.hide();
    }, (error: unknown) => {
      if (!(error instanceof DOMException && error.name === "AbortError")
        && this.currentEvent === event) this.hide();
    });
  }

  hide(): void {
    this.settle();
    this.currentEvent = null;
    this.root.hidden = true;
    this.stage.hidden = true;
    this.stage.replaceChildren();
    if (this.result) this.result.textContent = "";
    this.announcement.textContent = "";
  }

  destroy(): void {
    if (this.root.contains(document.activeElement)) {
      this.restoreCanvasFocus();
    }
    this.hide();
    this.root.remove();
    this.announcement.remove();
    this.stage.remove();
    this.resizeObserver.disconnect();
  }
}
