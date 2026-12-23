import { rumble } from "./rumble";
import * as Phaser from "phaser";
import { debugPanelLog } from "../config";
import type { PuzzleDefinition } from "../data/puzzles";
import { PuzzleRenderer } from "../renderers/puzzles";
import { audioEngine } from "../systems/audio";
import type { PlayerState } from "../systems/player";
import {
  applyPuzzleElement, getBlockingSeal, getPuzzleState, getPuzzleTarget, getPuzzlesAt, getSteppedPuzzleElement,
} from "../systems/puzzles";

export interface PuzzleManagerCallbacks {
  showMessage(text: string, color?: string): void;
  showTablet(title: string, text: string): void;
  autoSave(): void;
  updateHUD(): void;
}

export class PuzzleManager {
  private readonly renderer: PuzzleRenderer;
  private isExplored: (x: number, y: number) => boolean = () => false;

  constructor(scene: Phaser.Scene, private readonly callbacks: PuzzleManagerCallbacks) {
    this.renderer = new PuzzleRenderer(scene);
  }

  clear(): void {
    this.renderer.clear();
  }

  render(player: PlayerState, isExplored: (x: number, y: number) => boolean): void {
    this.isExplored = isExplored;
    this.renderer.render(
      getPuzzlesAt(player.position),
      (puzzle) => getPuzzleState(player.progression.puzzles, puzzle),
      isExplored,
    );
  }

  blocksMoveTo(player: PlayerState, x: number, y: number): boolean {
    const puzzle = getBlockingSeal(player.position, player.progression.puzzles, x, y);
    if (!puzzle) return false;
    this.callbacks.showMessage(`Sealed. ${puzzle.name} holds it shut; look for a tablet.`, "#ffdd66");
    return true;
  }

  handleArrival(player: PlayerState): void {
    const step = getSteppedPuzzleElement(player.position);
    if (step) this.use(player, step.puzzle, step.index);
  }

  getActionPrompt(player: PlayerState): string | null {
    const target = getPuzzleTarget(player.position);
    if (!target) return null;
    if (target.kind === "tablet") return `${target.puzzle.name}  [SPACE] Read`;
    if (getPuzzleState(player.progression.puzzles, target.puzzle).solved) return null;
    return `${target.element.label}  [SPACE] ${target.puzzle.verb}`;
  }

  handleAction(player: PlayerState): boolean {
    const target = getPuzzleTarget(player.position);
    if (!target) return false;
    if (target.kind === "tablet") {
      this.callbacks.showTablet(target.puzzle.name, target.puzzle.tablet.text);
      return true;
    }
    if (getPuzzleState(player.progression.puzzles, target.puzzle).solved) return false;
    this.use(player, target.puzzle, target.index);
    return true;
  }

  private use(player: PlayerState, puzzle: PuzzleDefinition, index: number): void {
    const { outcome, message } = applyPuzzleElement(player, puzzle, index);
    if (outcome === "ignored") return;
    this.render(player, this.isExplored);
    this.renderer.pulse(puzzle, index);
    this.callbacks.showMessage(message, outcome === "solved" ? "#88ff88" : outcome === "reset" ? "#ff8888" : "#ffe38a");
    if (outcome === "solved") {
      rumble("success");
      if (audioEngine.initialized) audioEngine.playChestOpenSFX();
      this.callbacks.updateHUD();
    }
    this.callbacks.autoSave();
    debugPanelLog(`[PUZZLE] ${puzzle.id}: ${outcome}`, true);
  }
}
