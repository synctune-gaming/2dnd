import { formatControlPrompt } from "../systems/input";
import * as Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../config";
import { CAMPAIGN_EPILOGUE_CUTSCENE_ID } from "../data/cutscenes";
import type { CutsceneBackdrop, CutsceneDialogueStep, CutsceneId, CutsceneStep } from "../data/cutscenes";
import type { CampaignEndingSummary } from "../systems/cutscenes";
import type { PartyDefeatResult } from "../systems/party";
import { isReducedMotionEnabled } from "../systems/accessibility";
import { layoutTextStack, registerLayoutGroup } from "../managers/layout";
import type { PlayerState } from "../systems/player";
import {
  describeHeroVisual,
  resolveHeroVisualDescriptor,
  type HeroVisualDescriptor,
} from "../systems/heroVisuals";
import {
  acquireHeroTexture,
  type HeroTextureLease,
} from "./heroTextures";
import { getAccessibilityPreferences } from "../systems/accessibility";
import { EndingSummaryRenderer } from "./endingSummary";
import { buildCutsceneScenery } from "../systems/cutsceneScenery";
import { CUTSCENE_RESULT_DIM, drawCutsceneScenery } from "./cutsceneBackdrop";
import { CutsceneDialogueRenderer } from "./cutsceneDialogue";

export interface CampaignEndingChoiceCallbacks {
  continuePostGame: () => void;
  replay: () => void;
  returnToTitle: () => void;
  select: (index: number) => void;
}

export interface DefeatResultPresentation {
  encounterName: string;
  encounterType: "boss" | "random";
  result: PartyDefeatResult;
}

export type ResultTheme = "ending" | "defeat";

export class ResultRenderer {
  private content: Phaser.GameObjects.Container | null = null;
  private choiceButtons: Phaser.GameObjects.Text[] = [];
  private choiceLabels: string[] = [];
  private selectedChoice = 0;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private ambientTweens: Phaser.Tweens.Tween[] = [];
  private heroTextureLease: HeroTextureLease | null = null;
  private heroSprite: Phaser.GameObjects.Sprite | null = null;
  private dialogue: CutsceneDialogueRenderer | null = null;
  private readonly heroDescriptor: HeroVisualDescriptor | null;
  private heroInspection = "";
  private summaryRenderer: EndingSummaryRenderer | null = null;
  private sceneryBackground: Phaser.GameObjects.Graphics | null = null;
  private currentBackdrop: CutsceneBackdrop | null = null;
  private sceneryReport = "";

  constructor(
    private readonly scene: Phaser.Scene,
    theme: ResultTheme = "ending",
    private readonly player?: PlayerState,
    heroDescriptor?: HeroVisualDescriptor,
    private readonly cutsceneId: CutsceneId = CAMPAIGN_EPILOGUE_CUTSCENE_ID,
  ) {
    this.heroDescriptor = heroDescriptor
      ?? (player ? resolveHeroVisualDescriptor(player) : null);
    this.createBackdrop(theme);
  }

  get heroInspectionReport(): string {
    return this.heroInspection;
  }

  get sceneryInspectionReport(): string {
    return this.sceneryReport;
  }

  createAdvanceZone(): Phaser.GameObjects.Zone {
    return this.scene.add.zone(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      GAME_WIDTH,
      GAME_HEIGHT,
    ).setInteractive().setDepth(1);
  }

  renderStep(
    step: CutsceneStep,
    summary: CampaignEndingSummary,
    advance: () => void,
  ): void {
    this.clearContent();
    this.drawScenery(step.presentation?.backdrop ?? (step.type === "credits" ? "stars" : "heartlands"));
    this.content = this.scene.add.container(0, 0).setDepth(2);
    this.registerContentLayout("ending-step");

    if (step.type === "narration") {
      this.renderNarration(step.heading, step.text);
    } else if (step.type === "dialogue") {
      this.renderDialogue(step);
    } else if (step.type === "summary") {
      if (step.section === "devotion") this.renderDevotionSummary(step.heading, summary.devotion);
      else this.renderSummary(step.heading, summary, advance);
    } else {
      this.renderCredits(step.lines);
    }
    if (
      this.heroDescriptor
      && step.presentation?.actors?.some((actor) => actor.role === "hero")
    ) {
      this.renderHero();
    }
    if (step.type === "dialogue") return;

    const hint = this.scene.add.text(
      GAME_WIDTH / 2,
      GAME_HEIGHT - 24,
      formatControlPrompt("Space / Enter / click to continue  |  Esc to skip"),
      {
        fontSize: "11px",
        fontFamily: "monospace",
        color: "#8f96ba",
      },
    ).setOrigin(0.5);
    this.content.add(hint);
    if (!isReducedMotionEnabled()) {
      this.hintTween = this.scene.tweens.add({
        targets: hint,
        alpha: 0.45,
        duration: 800,
        yoyo: true,
        repeat: -1,
      });
    }
  }

  private renderHero(): void {
    if (!this.content || !this.heroDescriptor) return;
    this.heroTextureLease?.release();
    this.heroTextureLease = acquireHeroTexture(
      this.scene,
      this.heroDescriptor,
      "front",
      "standard",
      getAccessibilityPreferences().highContrast,
    );
    const sprite = this.scene.add.sprite(
      GAME_WIDTH / 2,
      this.dialogue ? this.dialogue.panelTop - 12 : 405,
      this.heroTextureLease.key,
    ).setScale(3).setOrigin(0.5, 1);
    this.heroSprite = sprite;
    this.content.add(sprite);
    const fallbacks = this.heroDescriptor.equipmentLayers
      .filter((layer) => layer.fallbackUsed)
      .map((layer) => `${layer.slot}:${layer.itemId}`)
      .join(",") || "none";
    this.heroInspection = `actor=hero`
      + ` descriptor=${describeHeroVisual(this.heroDescriptor)}`
      + ` texture=${this.heroTextureLease.key}`
      + ` fallback=${fallbacks}`;
  }

  renderDefeatIntro(presentation: DefeatResultPresentation): void {
    this.clearContent();
    this.content = this.scene.add.container(0, 0).setDepth(2);
    this.registerContentLayout("defeat-intro");
    const encounterLabel = presentation.encounterType === "boss"
      ? "BOSS ENCOUNTER"
      : "WILDERNESS ENCOUNTER";
    const title = this.scene.add.text(
      GAME_WIDTH / 2,
      105,
      "THE PARTY HAS FALLEN",
      {
        fontSize: "27px",
        fontFamily: "monospace",
        color: "#ff9a9a",
        fontStyle: "bold",
      },
    ).setOrigin(0.5);
    const encounter = this.scene.add.text(
      GAME_WIDTH / 2,
      158,
      `${encounterLabel}\n${presentation.encounterName}`,
      {
        fontSize: "14px",
        fontFamily: "monospace",
        color: "#d7c2cf",
        align: "center",
        lineSpacing: 6,
      },
    ).setOrigin(0.5);
    const party = presentation.result.actors.map((actor) =>
      `${actor.name}  Lv.${actor.level}  [KO]`
    );
    const defeatedParty = this.scene.add.text(
      GAME_WIDTH / 2,
      270,
      ["DEFEATED PARTY", ...party].join("\n"),
      {
        fontSize: "16px",
        fontFamily: "monospace",
        color: "#f4e8ee",
        align: "center",
        lineSpacing: 10,
      },
    ).setOrigin(0.5);
    const hint = this.createHint("SPACE / ENTER / click to view recovery");
    this.content.add([title, encounter, defeatedParty, hint]);
  }

  renderDefeatSummary(
    presentation: DefeatResultPresentation,
    continueRecovery: () => void,
  ): void {
    this.clearContent();
    this.content = this.scene.add.container(0, 0).setDepth(3);
    this.registerContentLayout("defeat-summary");
    const { result } = presentation;
    const title = this.scene.add.text(
      GAME_WIDTH / 2,
      44,
      "DEFEAT RECOVERY",
      {
        fontSize: "24px",
        fontFamily: "monospace",
        color: "#ffb0a6",
        fontStyle: "bold",
      },
    ).setOrigin(0.5);
    const panels = this.scene.add.graphics();
    panels.fillStyle(0x180d16, 0.92);
    panels.fillRoundedRect(34, 82, GAME_WIDTH - 68, 334, 12);
    panels.lineStyle(2, 0x8e5265, 0.75);
    panels.strokeRoundedRect(34, 82, GAME_WIDTH - 68, 334, 12);
    const actorPenaltyLines = result.actors.map((actor) =>
      `${actor.name}: -${actor.xpLost} XP  (${actor.xpBefore} -> ${actor.xpAfter})`
    );
    const penaltyLines = [
      "APPLIED PENALTIES",
      `Gold: -${result.goldLost}  (${result.goldBefore} -> ${result.goldAfter})`,
      ...actorPenaltyLines,
    ];
    const recoveryLines = [
      "RECOVERY LOCATION",
      result.recoveryLocation.name,
      `Chunk ${result.recoveryLocation.chunkX},${result.recoveryLocation.chunkY}`
        + `  Tile ${result.recoveryLocation.x},${result.recoveryLocation.y}`,
      "",
      "Party recovery HP and MP restored.",
      "Battle effects have been cleared.",
    ];
    const penaltyDetails = this.scene.add.text(56, 108, penaltyLines.join("\n"), {
      fontSize: "14px",
      fontFamily: "monospace",
      color: "#f1e4e9",
      lineSpacing: 8,
      wordWrap: { width: 245, useAdvancedWrap: true },
    });
    const recoveryDetails = this.scene.add.text(334, 108, recoveryLines.join("\n"), {
      fontSize: "14px",
      fontFamily: "monospace",
      color: "#f1e4e9",
      lineSpacing: 8,
      wordWrap: { width: 245, useAdvancedWrap: true },
    });
    const button = this.scene.add.text(
      GAME_WIDTH / 2,
      455,
      "Continue from Recovery",
      {
        fontSize: "16px",
        fontFamily: "monospace",
        color: "#fff0e8",
        backgroundColor: "#6b3345",
        padding: { x: 22, y: 9 },
      },
    ).setOrigin(0.5).setInteractive({ useHandCursor: true });
    button.on("pointerdown", continueRecovery);
    const hint = this.scene.add.text(
      GAME_WIDTH / 2,
      GAME_HEIGHT - 22,
      "SPACE / ENTER to continue",
      {
        fontSize: "11px",
        fontFamily: "monospace",
        color: "#b88d9c",
      },
    ).setOrigin(0.5);
    this.content.add([
      title,
      panels,
      penaltyDetails,
      recoveryDetails,
      button,
      hint,
    ]);
  }

  showChoices(callbacks: CampaignEndingChoiceCallbacks): void {
    this.clearContent();
    this.content = this.scene.add.container(0, 0).setDepth(3);
    this.registerContentLayout("ending-choices");

    const title = this.scene.add.text(
      GAME_WIDTH / 2,
      105,
      "THE COVENANT IS RESTORED",
      {
        fontSize: "25px",
        fontFamily: "monospace",
        color: "#ffe38a",
        fontStyle: "bold",
      },
    ).setOrigin(0.5);
    const subtitle = this.scene.add.text(
      GAME_WIDTH / 2,
      154,
      "The completed world remains open.",
      {
        fontSize: "14px",
        fontFamily: "monospace",
        color: "#d7dcff",
      },
    ).setOrigin(0.5);
    this.content.add([title, subtitle]);

    const actions = [
      callbacks.continuePostGame,
      callbacks.replay,
      callbacks.returnToTitle,
    ];
    const labels = [
      "Continue Post-game",
      "Replay Epilogue",
      "Return to Title",
    ];
    this.choiceLabels = labels;
    this.choiceButtons = labels.map((label, index) => {
      const button = this.scene.add.text(
        GAME_WIDTH / 2,
        235 + index * 58,
        label,
        {
          fontSize: "15px",
          fontFamily: "monospace",
          color: "#d9ddff",
          backgroundColor: "#252b52",
          padding: { x: 22, y: 9 },
        },
      ).setOrigin(0.5).setInteractive({ useHandCursor: true });
      button.on("pointerover", () => callbacks.select(index));
      button.on("pointerdown", actions[index]);
      this.content!.add(button);
      return button;
    });

    const hint = this.scene.add.text(
      GAME_WIDTH / 2,
      GAME_HEIGHT - 34,
      "UP / DOWN to choose  |  SPACE / ENTER to confirm",
      {
        fontSize: "11px",
        fontFamily: "monospace",
        color: "#8f96ba",
      },
    ).setOrigin(0.5);
    this.content.add(hint);
    this.setChoiceSelection(0);
  }

  setChoiceSelection(index: number): void {
    if (this.choiceButtons.length === 0) return;
    this.selectedChoice = Math.min(
      Math.max(index, 0),
      this.choiceButtons.length - 1,
    );
    this.choiceButtons.forEach((button, buttonIndex) => {
      const selected = buttonIndex === this.selectedChoice;
      button.setText(`${selected ? "▶" : " "} ${this.choiceLabels[buttonIndex]}`);
      button.setColor(selected ? "#fff2a8" : "#d9ddff");
      button.setBackgroundColor(selected ? "#48528c" : "#252b52");
    });
  }

  destroy(): void {
    this.clearContent();
    this.sceneryBackground?.destroy();
    this.sceneryBackground = null;
    for (const tween of this.ambientTweens) tween.remove();
    this.ambientTweens = [];
  }

  private createBackdrop(theme: ResultTheme): void {
    const background = this.scene.add.graphics().setDepth(0);
    if (theme === "defeat") {
      background.fillStyle(0x09060b, 1);
      background.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      background.fillStyle(0x2a101b, 0.94);
      background.fillCircle(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 15, 220);
      background.lineStyle(2, 0x8e5265, 0.55);
      background.strokeCircle(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 15, 168);
      for (let index = 0; index < 30; index++) {
        const mote = this.scene.add.circle(
          (index * 97 + 31) % GAME_WIDTH,
          (index * 61 + 17) % GAME_HEIGHT,
          index % 5 === 0 ? 2 : 1,
          index % 3 === 0 ? 0xc46a73 : 0x72505f,
          0.55,
        ).setDepth(1);
        if (!isReducedMotionEnabled()) {
          this.ambientTweens.push(this.scene.tweens.add({
            targets: mote,
            y: mote.y + 36 + (index % 4) * 8,
            alpha: 0.15,
            duration: 2200 + (index % 6) * 350,
            delay: (index % 8) * 120,
            yoyo: true,
            repeat: -1,
          }));
        }
      }
      return;
    }
    this.sceneryBackground = background;
    this.drawScenery("stars");
  }

  private drawScenery(backdrop: CutsceneBackdrop): void {
    if (!this.sceneryBackground || backdrop === this.currentBackdrop) return;
    this.currentBackdrop = backdrop;
    const plan = buildCutsceneScenery(this.cutsceneId, backdrop);
    drawCutsceneScenery(this.sceneryBackground, plan, CUTSCENE_RESULT_DIM);
    this.sceneryReport = `${plan.landmark}/${backdrop} layers=5 shapes=${plan.primitives.length}`;
  }

  private renderNarration(heading: string | undefined, text: string): void {
    if (heading) {
      const headingText = this.scene.add.text(
        GAME_WIDTH / 2,
        132,
        heading.toUpperCase(),
        {
          fontSize: "24px",
          fontFamily: "monospace",
          color: "#ffe38a",
          fontStyle: "bold",
        },
      ).setOrigin(0.5);
      this.content!.add(headingText);
    }
    const body = this.scene.add.text(
      GAME_WIDTH / 2,
      238,
      text,
      {
        fontSize: "16px",
        fontFamily: "monospace",
        color: "#eef0ff",
        align: "center",
        lineSpacing: 8,
        wordWrap: { width: 500, useAdvancedWrap: true },
      },
    ).setOrigin(0.5);
    this.content!.add(body);
  }

  private renderDevotionSummary(heading: string, text: string): void {
    this.renderNarration(heading, text);
    const paragraphs = this.content!.list.filter(
      (object): object is Phaser.GameObjects.Text => object instanceof Phaser.GameObjects.Text,
    );
    paragraphs.forEach((paragraph, index) =>
      paragraph.setData("layoutId", index === 0 ? "ending-devotion-title" : "ending-devotion-body"));
    layoutTextStack(paragraphs, {
      x: 60, y: 80, width: GAME_WIDTH - 120, gap: 24, align: "center",
    });
  }

  private renderDialogue(step: CutsceneDialogueStep): void {
    if (!this.content || !this.player || !this.heroDescriptor) {
      throw new Error("[ending] Dialogue portraits require the current player.");
    }
    this.dialogue = new CutsceneDialogueRenderer(this.scene, this.player, this.heroDescriptor, this.content,
      () => {
        if (this.dialogue && this.heroSprite) this.heroSprite.setY(this.dialogue.panelTop - 12);
      });
    this.dialogue.present(step);
  }

  private renderSummary(
    heading: string,
    summary: CampaignEndingSummary,
    advance: () => void,
  ): void {
    this.summaryRenderer = new EndingSummaryRenderer(this.scene, this.content!, heading, summary, advance);
  }

  navigateSummary(direction: -1 | 1): boolean {
    if (!this.summaryRenderer) return false;
    this.summaryRenderer.navigate(direction);
    return true;
  }

  isSummaryOpen(): boolean {
    return this.summaryRenderer !== null;
  }

  /** Finish typing ending dialogue; true when the press was consumed. */
  completeDialogueReveal(): boolean {
    return this.dialogue?.completeReveal() ?? false;
  }

  confirmSummary(): boolean {
    if (!this.summaryRenderer) return false;
    this.summaryRenderer.confirm();
    return true;
  }

  private renderCredits(lines: readonly string[]): void {
    const title = this.scene.add.text(
      GAME_WIDTH / 2,
      84,
      "CREDITS",
      {
        fontSize: "25px",
        fontFamily: "monospace",
        color: "#ffe38a",
        fontStyle: "bold",
      },
    ).setOrigin(0.5);
    this.content!.add(title);

    lines.forEach((line, index) => {
      const text = this.scene.add.text(
        GAME_WIDTH / 2,
        155 + index * 48,
        line,
        {
          fontSize: index === 0 ? "20px" : "14px",
          fontFamily: "monospace",
          color: index === lines.length - 1 ? "#fff2a8" : "#dfe4ff",
          align: "center",
        },
      ).setOrigin(0.5);
      this.content!.add(text);
    });
  }

  private createHint(text: string): Phaser.GameObjects.Text {
    const hint = this.scene.add.text(
      GAME_WIDTH / 2,
      GAME_HEIGHT - 24,
      text,
      {
        fontSize: "11px",
        fontFamily: "monospace",
        color: "#b88d9c",
      },
    ).setOrigin(0.5);
    if (!isReducedMotionEnabled()) {
      this.hintTween = this.scene.tweens.add({
        targets: hint,
        alpha: 0.4,
        duration: 800,
        yoyo: true,
        repeat: -1,
      });
    }
    return hint;
  }

  private clearContent(): void {
    this.dialogue?.destroy();
    this.dialogue = null;
    this.summaryRenderer?.destroy();
    this.summaryRenderer = null;
    this.hintTween?.remove();
    this.hintTween = null;
    this.content?.destroy();
    this.heroTextureLease?.release();
    this.heroTextureLease = null;
    this.heroSprite = null;
    this.heroInspection = "";
    this.content = null;
    this.choiceButtons = [];
    this.choiceLabels = [];
  }

  private registerContentLayout(id: string): void {
    if (!this.content) return;
    registerLayoutGroup(this.scene, id, this.content, {
      x: 0,
      y: 0,
      width: GAME_WIDTH,
      height: GAME_HEIGHT,
    });
  }
}
