import { formatControlPrompt } from "../systems/input";
import * as Phaser from "phaser";
import type { CityData } from "../data/map";
import {
  getNpcTemplate,
  getNpcDialogue,
  getShopkeeperDialogue,
  ANIMAL_DIALOGUES,
} from "../data/npcs";
import type { NpcInstance } from "../data/npcs";
import { audioEngine } from "../systems/audio";
import { getAccessibilityPreferences, getMotionDuration, isReducedMotionEnabled } from "../systems/accessibility";
import { getTimePeriod, TimePeriod } from "../systems/daynight";
import type { PlayerState } from "../systems/player";
import { getNpcSocialReaction } from "../systems/reputation";
import { layoutVerticalStack } from "../systems/layout";
import { getReadingTimeMs } from "../systems/typewriter";
import { UI_COLORS, UI_FONT_BODY, UI_FONT_DISPLAY } from "../systems/uiTheme";
import { getScaledBounds, subscribeOverlayReflow } from "./layout";
import type { DialogueCamera } from "./dialogueCamera";
import { TypewriterText } from "./typewriterText";
import { createOverlayContainer, createStatusAnnouncer, setOverlayViewport } from "../utils/ui";

type TalkAccent = "villager" | "visitor" | "quest" | "animal";

interface TalkBoxOptions {
  readonly speaker: string;
  readonly text: string;
  readonly accent: TalkAccent;
  /** Existing scene texture for a framed speaker portrait. */
  readonly portraitKey?: string;
  readonly footer?: string;
  readonly blipPitch?: number;
}

interface TalkBox {
  readonly container: Phaser.GameObjects.Container;
  readonly body: Phaser.GameObjects.Text;
  readonly footer: Phaser.GameObjects.Text | null;
  readonly announcer: HTMLDivElement;
  readonly reflow: () => void;
  typewriter: TypewriterText | null;
  closeTimer: Phaser.Time.TimerEvent | null;
  cueTween: Phaser.Tweens.Tween | null;
  fadeTween: Phaser.Tweens.Tween | null;
}

interface QuestSequence {
  readonly speaker: string;
  readonly pages: readonly string[];
  pageIndex: number;
  readonly onComplete: () => void;
}

const ACCENTS: Readonly<Record<TalkAccent, { border: number; name: string }>> = {
  villager: { border: 0xc4ad7c, name: "#efd594" },
  visitor: { border: 0x6fc7d2, name: "#9fe3ec" },
  quest: { border: 0xb59ad8, name: "#dccbf3" },
  animal: { border: 0xa7b98a, name: "#d8e6b9" },
};
const PORTRAIT_SIZE = 44;

/**
 * Manages exploration speech: city NPCs, animals, visitors and manual quest
 * pages share one measured box with a nameplate, optional portrait and a
 * typewriter reveal. Ambient lines close on their own after a reading pause.
 */
export class DialogueSystem {
  private box: TalkBox | null = null;
  private questSequence: QuestSequence | null = null;

  constructor(private readonly scene: Phaser.Scene, private readonly camera?: DialogueCamera) {}

  /** Show a line from a special overworld visitor or story NPC. */
  showSpecialDialogue(speakerName: string, line: string, portraitKey?: string): void {
    this.openTalkBox({ speaker: speakerName, text: line, accent: "visitor", portraitKey }, true);
  }

  /** Show a line for a city NPC, including shopkeepers. */
  showNpcDialogue(
    player: PlayerState,
    npcDef: NpcInstance,
    npcIndex: number,
    city: CityData,
    timeStep: number,
    portraitKey?: string,
  ): void {
    const tpl = getNpcTemplate(npcDef.templateId);
    if (!tpl) return;
    const isNight = getTimePeriod(timeStep) === TimePeriod.Night;
    const shop = npcDef.shopIndex !== undefined ? city.shops[npcDef.shopIndex] : undefined;
    const speaker = shop ? shop.name : tpl.label;
    const line = shop
      ? getShopkeeperDialogue(shop.type, npcIndex)
      : getNpcDialogue(city.id, npcIndex, tpl.ageGroup, npcDef.templateId, isNight);
    this.openTalkBox({
      speaker, text: `${getNpcSocialReaction(player, city.id)}${line}`, accent: "villager", portraitKey,
    }, true);
  }

  /** Show a brief line for a city animal. */
  showAnimalDialogue(spriteName: string): void {
    const pool = ANIMAL_DIALOGUES[spriteName];
    if (!pool) return;
    const line = pool[Math.floor(Math.random() * pool.length)]!;
    const rawName = spriteName.replace("sprite_", "");
    this.openTalkBox({
      speaker: rawName.charAt(0).toUpperCase() + rawName.slice(1), text: line, accent: "animal", blipPitch: -5,
    }, true);
  }

  /** Show manual quest dialogue and commit its interaction after the final page. */
  showQuestDialogue(
    speakerName: string,
    pages: string[],
    onComplete: () => void,
    portraitKey?: string,
  ): void {
    if (pages.length === 0) {
      throw new Error("[dialogue] Quest dialogue requires at least one page");
    }
    this.openTalkBox({
      speaker: speakerName, text: pages[0]!, accent: "quest", portraitKey,
      footer: this.questPageLabel(0, pages.length),
    }, false);
    this.questSequence = { speaker: speakerName, pages: [...pages], pageIndex: 0, onComplete };
  }

  /**
   * Advance on the action button: finish a line that is still being typed,
   * otherwise turn the quest page. Returns true when the press was consumed.
   */
  advanceDialogue(): boolean {
    const box = this.box;
    if (box?.typewriter?.complete()) return true;
    const sequence = this.questSequence;
    if (!sequence || !box) return false;
    if (sequence.pageIndex < sequence.pages.length - 1) {
      sequence.pageIndex++;
      const page = sequence.pages[sequence.pageIndex]!;
      box.body.setText(page);
      box.footer?.setText(this.questPageLabel(sequence.pageIndex, sequence.pages.length));
      box.reflow();
      this.announce(box, sequence.speaker, page);
      this.camera?.advance();
      this.startReveal(box, page, false);
      return true;
    }
    const onComplete = sequence.onComplete;
    this.dismissDialogue();
    onComplete();
    return true;
  }

  /** Ambient lines can be walked away from; quest pages need an explicit choice. */
  isAmbientDialogueOpen(): boolean {
    return this.box !== null && this.questSequence === null;
  }

  dismissDialogue(): void {
    const box = this.box;
    this.box = null;
    this.questSequence = null;
    if (!box) return;
    this.camera?.release();
    box.typewriter?.destroy();
    box.closeTimer?.remove(false);
    for (const tween of [box.cueTween, box.fadeTween]) {
      tween?.stop();
      tween?.remove();
    }
    box.announcer.remove();
    box.container.destroy(true);
  }

  isDialogueOpen(): boolean {
    return this.box !== null;
  }

  private questPageLabel(pageIndex: number, pageCount: number): string {
    const action = pageIndex >= pageCount - 1 ? "Finish" : "Next";
    return formatControlPrompt(`[SPACE] ${action}  ${pageIndex + 1}/${pageCount}`);
  }

  private openTalkBox(options: TalkBoxOptions, ambient: boolean): void {
    this.dismissDialogue();
    const width = this.scene.cameras.main.width;
    const height = this.scene.cameras.main.height;
    const id = options.accent === "quest" ? "quest-dialogue" : "npc-dialogue";
    const container = createOverlayContainer(this.scene, id, 50, { x: 0, y: 0, width, height })
      .setScrollFactor(0);
    const accent = ACCENTS[options.accent];
    const panel = this.scene.add.graphics();
    const nameplate = this.scene.add.graphics();
    const speaker = this.scene.add.text(0, 0, options.speaker, {
      fontSize: "12px", fontFamily: UI_FONT_DISPLAY, fontStyle: "bold", color: accent.name,
    }).setData("layoutId", "dialogue-speaker");
    const body = this.scene.add.text(0, 0, options.text, {
      fontSize: "12px", fontFamily: UI_FONT_BODY, color: "#f4f1e8", lineSpacing: 3,
    }).setData("layoutId", "dialogue-body");
    const footer = options.footer === undefined ? null : this.scene.add.text(0, 0, options.footer, {
      fontSize: "9px", fontFamily: UI_FONT_BODY, color: "#c9b8e4",
    }).setOrigin(1, 0).setData("layoutId", "dialogue-page");
    const cue = this.scene.add.text(0, 0, "▼", {
      fontSize: "9px", fontFamily: UI_FONT_BODY, color: accent.name,
    }).setOrigin(1, 1).setVisible(false).setData("layoutAuditIgnore", true);
    const portraitFrame = options.portraitKey ? this.scene.add.graphics() : null;
    const portrait = options.portraitKey && this.scene.textures.exists(options.portraitKey)
      ? this.scene.add.image(0, 0, options.portraitKey).setOrigin(0.5, 1) : null;
    container.add([panel, nameplate, ...(portraitFrame ? [portraitFrame] : []), ...(portrait ? [portrait] : []),
      speaker, body, ...(footer ? [footer] : []), cue]);
    const announcer = createStatusAnnouncer("dialogue-status");

    const reflow = (): void => {
      box.typewriter?.complete();
      const contrast = getAccessibilityPreferences().highContrast;
      const panelX = 10;
      const panelWidth = width - 20;
      const inset = portrait ? PORTRAIT_SIZE + 14 : 0;
      const textX = panelX + 12 + inset;
      const textWidth = panelWidth - 24 - inset;
      body.setWordWrapWidth(textWidth, true);
      const stack = layoutVerticalStack([body, ...(footer ? [footer] : [])].map((text, index) => ({
        id: String(index), width: text.displayWidth, height: text.displayHeight,
      })), { x: textX, width: textWidth, gap: 6 });
      const panelHeight = Math.max(stack.height + 22, portrait ? PORTRAIT_SIZE + 16 : 0, 40);
      const top = height - panelHeight - 4;
      const bodyBounds = getScaledBounds(body);
      body.setPosition(body.x + textX - bodyBounds.x, body.y + top + 12 - bodyBounds.y);
      if (footer) {
        const footerBounds = getScaledBounds(footer);
        footer.setPosition(footer.x + (panelX + panelWidth - 12) - (footerBounds.x + footerBounds.width),
          footer.y + top + 12 + stack.items[1]!.y - footerBounds.y);
      }
      panel.clear().fillStyle(contrast ? 0x000000 : UI_COLORS.panel, 0.96)
        .fillRoundedRect(panelX, top, panelWidth, panelHeight, 5)
        .lineStyle(2, contrast ? 0xffffff : accent.border).strokeRoundedRect(panelX, top, panelWidth, panelHeight, 5);
      const nameBounds = getScaledBounds(speaker);
      const plateX = panelX + 10;
      const plateY = top - nameBounds.height - 4;
      speaker.setPosition(speaker.x + plateX + 8 - nameBounds.x, speaker.y + plateY + 2 - nameBounds.y);
      nameplate.clear().fillStyle(contrast ? 0x000000 : UI_COLORS.raised, 1)
        .fillRoundedRect(plateX, plateY, nameBounds.width + 16, nameBounds.height + 8, { tl: 4, tr: 4, bl: 0, br: 0 })
        .lineStyle(1, contrast ? 0xffffff : accent.border)
        .strokeRoundedRect(plateX, plateY, nameBounds.width + 16, nameBounds.height + 8, { tl: 4, tr: 4, bl: 0, br: 0 });
      if (portrait && portraitFrame) {
        const frameX = panelX + 10;
        const frameY = top + (panelHeight - PORTRAIT_SIZE) / 2;
        portraitFrame.clear().fillStyle(0x20363b, 1).fillRect(frameX, frameY, PORTRAIT_SIZE, PORTRAIT_SIZE)
          .lineStyle(1, contrast ? 0xffffff : accent.border).strokeRect(frameX, frameY, PORTRAIT_SIZE, PORTRAIT_SIZE);
        const scale = (PORTRAIT_SIZE - 6) / Math.max(portrait.width, portrait.height);
        portrait.setScale(scale).setPosition(frameX + PORTRAIT_SIZE / 2, frameY + PORTRAIT_SIZE - 3);
      }
      cue.setPosition(panelX + panelWidth - 8, top + panelHeight - 4);
      setOverlayViewport(this.scene, id, { x: 0, y: Math.max(0, plateY), width, height: height - Math.max(0, plateY) });
    };
    const box: TalkBox = {
      container, body, footer, announcer, reflow, typewriter: null, closeTimer: null, cueTween: null, fadeTween: null,
    };
    this.box = box;
    this.camera?.open();
    const unsubscribe = subscribeOverlayReflow(this.scene, () => {
      if (this.box === box) box.reflow();
    });
    container.once(Phaser.GameObjects.Events.DESTROY, unsubscribe);
    reflow();
    this.announce(box, options.speaker, options.text);
    if (audioEngine.initialized) audioEngine.playDialogueBlips(options.text, options.blipPitch ?? 0);
    this.startReveal(box, options.text, ambient, cue);
  }

  private startReveal(box: TalkBox, text: string, ambient: boolean, cue?: Phaser.GameObjects.Text): void {
    box.typewriter?.destroy();
    box.closeTimer?.remove(false);
    box.closeTimer = null;
    const indicator = cue ?? box.container.list.find((object): object is Phaser.GameObjects.Text =>
      object instanceof Phaser.GameObjects.Text && object.text === "▼");
    indicator?.setVisible(false);
    box.cueTween?.stop();
    box.cueTween = null;
    box.typewriter = new TypewriterText(this.scene, box.body, () => {
      if (this.box !== box) return;
      box.typewriter = null;
      if (indicator && !isReducedMotionEnabled()) {
        indicator.setVisible(true).setAlpha(1);
        box.cueTween = this.scene.tweens.add({
          targets: indicator, alpha: 0.25, duration: 420, yoyo: true, repeat: -1, ease: "Sine.InOut",
        });
      } else indicator?.setVisible(true);
      if (ambient) this.scheduleClose(box, text);
    });
  }

  private scheduleClose(box: TalkBox, text: string): void {
    box.closeTimer = this.scene.time.delayedCall(getReadingTimeMs(text), () => {
      if (this.box !== box) return;
      box.closeTimer = null;
      box.fadeTween = this.scene.tweens.add({
        targets: box.container, alpha: 0, duration: getMotionDuration(400),
        onComplete: () => {
          if (this.box === box) this.dismissDialogue();
        },
      });
    });
  }

  private announce(box: TalkBox, speaker: string, text: string): void {
    box.announcer.textContent = `${speaker}: ${text}`;
  }
}
