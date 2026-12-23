import { formatControlPrompt, inputPromptSource } from "../systems/input";
import * as Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../config";
import { paginateMeasuredItems } from "../systems/layout";
import { bindPointerRelease, createOverlayContainer } from "../utils/ui";
import { layoutTextStack, syncInteractiveHitArea } from "./layout";

export interface PanelChoice {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
  /** A disabled row still explains itself when chosen; the owner decides what happens. */
  readonly disabled?: boolean;
}

export interface ChoicePanelContent {
  /** Prefix for layout-audit IDs. */
  readonly layoutId: string;
  readonly kicker: string;
  readonly title: string;
  readonly prompt: string;
  readonly choices: readonly PanelChoice[];
  /** The last choice is always the safe one, and Escape takes it. */
  readonly escapeLabel: string;
}

function choiceColor(choice: PanelChoice, selected: boolean): string {
  if (choice.disabled) return selected ? "#cbd5e1" : "#94a3b8";
  return selected ? "#ffffff" : "#d1d5db";
}

/** Keyboard and pointer list used by every overworld decision overlay. */
export class ChoicePanel {
  private container: Phaser.GameObjects.Container | null = null;
  private content: ChoicePanelContent | null = null;
  private selectedIndex = 0;
  private unsubscribePrompts: (() => void) | null = null;
  private keys: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    w: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    enter: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
    escape: Phaser.Input.Keyboard.Key;
  } | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly onChoose: (choiceId: string) => void,
  ) {}

  isOpen(): boolean {
    return this.container !== null;
  }

  get selection(): number {
    return this.selectedIndex;
  }

  open(content: ChoicePanelContent): void {
    this.content = content;
    this.selectedIndex = 0;
    this.unsubscribePrompts ??= inputPromptSource.subscribe(() => this.render());
    this.render();
  }

  close(): void {
    this.unsubscribePrompts?.();
    this.unsubscribePrompts = null;
    this.destroyContainer();
    this.content = null;
  }

  update(): boolean {
    if (!this.container) return false;
    const keys = this.ensureKeys();
    if (
      Phaser.Input.Keyboard.JustDown(keys.up)
      || Phaser.Input.Keyboard.JustDown(keys.w)
    ) {
      this.moveSelection(-1);
    } else if (
      Phaser.Input.Keyboard.JustDown(keys.down)
      || Phaser.Input.Keyboard.JustDown(keys.s)
    ) {
      this.moveSelection(1);
    } else if (
      Phaser.Input.Keyboard.JustDown(keys.enter)
      || Phaser.Input.Keyboard.JustDown(keys.space)
    ) {
      this.chooseSelected();
    } else if (Phaser.Input.Keyboard.JustDown(keys.escape)) {
      const count = this.content?.choices.length ?? 0;
      if (count > 0) {
        this.selectedIndex = count - 1;
        this.chooseSelected();
      }
    }
    return true;
  }

  private ensureKeys(): NonNullable<ChoicePanel["keys"]> {
    if (this.keys) return this.keys;
    const keyboard = this.scene.input.keyboard;
    if (!keyboard) throw new Error("Choice panels require keyboard input.");
    this.keys = {
      up: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      down: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      w: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      s: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      enter: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER),
      space: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      escape: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
    };
    return this.keys;
  }

  private destroyContainer(): void {
    this.container?.destroy(true);
    this.container = null;
  }

  private moveSelection(delta: number): void {
    const count = this.content?.choices.length ?? 0;
    if (count === 0) return;
    this.selectedIndex = (this.selectedIndex + delta + count) % count;
    this.render();
  }

  private chooseSelected(): void {
    const choice = this.content?.choices[this.selectedIndex];
    if (choice) this.onChoose(choice.id);
  }

  private render(): void {
    this.destroyContainer();
    const content = this.content;
    if (!content) return;

    const panelWidth = 520;
    const panelHeight = 360;
    const panelX = (GAME_WIDTH - panelWidth) / 2;
    const panelY = (GAME_HEIGHT - panelHeight) / 2;
    const container = createOverlayContainer(
      this.scene,
      content.layoutId,
      98,
      {
        x: panelX,
        y: panelY,
        width: panelWidth,
        height: panelHeight,
      },
    );
    const backdrop = this.scene.add.rectangle(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      GAME_WIDTH,
      GAME_HEIGHT,
      0x000000,
      0.82,
    ).setInteractive();
    const panel = this.scene.add.rectangle(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      panelWidth,
      panelHeight,
      0x111827,
      0.99,
    ).setStrokeStyle(3, 0xf7c948);
    const family = this.scene.add.text(
      GAME_WIDTH / 2,
      panelY + 18,
      content.kicker,
      {
        fontSize: "12px",
        fontFamily: "monospace",
        color: "#f7c948",
      },
    ).setOrigin(0.5);
    const title = this.scene.add.text(
      GAME_WIDTH / 2,
      panelY + 44,
      content.title,
      {
        fontSize: "22px",
        fontFamily: "monospace",
        fontStyle: "bold",
        color: "#ffffff",
      },
    ).setOrigin(0.5);
    const prompt = this.scene.add.text(
      GAME_WIDTH / 2,
      panelY + 76,
      content.prompt,
      {
        fontSize: "13px",
        fontFamily: "monospace",
        color: "#e5e7eb",
        align: "center",
        wordWrap: { width: 430 },
      },
    ).setOrigin(0.5, 0);
    // Larger text pushes the lines down instead of printing them over each other.
    title.setY(Math.max(title.y, family.y + (family.displayHeight + title.displayHeight) / 2 + 2));
    prompt.setY(Math.max(prompt.y, title.y + title.displayHeight / 2 + 4));
    container.add([backdrop, panel, family, title, prompt]);

    const rows = content.choices.map((choice, index) => {
      const selected = index === this.selectedIndex;
      const row = this.scene.add.text(
        0,
        0,
        `${selected ? ">" : " "} ${choice.label}\n  ${choice.detail}`,
        {
          fontSize: "12px",
          fontFamily: "monospace",
          color: choiceColor(choice, selected),
          backgroundColor: selected ? "#374151" : "#1f2937",
          padding: { x: 10, y: 5 },
          fixedWidth: 416,
          wordWrap: { width: 396, useAdvancedWrap: true },
        },
      ).setInteractive({ useHandCursor: true });
      row.setData("layoutId", `${content.layoutId}-choice-${choice.id}`);
      row.on("pointerover", () => {
        if (this.selectedIndex === index) return;
        this.selectedIndex = index;
        rows.forEach((candidate, candidateIndex) => {
          if (!candidate.active) return;
          const definition = content.choices[candidateIndex];
          const focused = candidateIndex === this.selectedIndex;
          candidate.setText(
            `${focused ? ">" : " "} ${definition.label}\n  ${definition.detail}`,
          );
          candidate.setColor(choiceColor(definition, focused));
          candidate.setBackgroundColor(focused ? "#374151" : "#1f2937");
          syncInteractiveHitArea(candidate, 4);
        });
      });
      bindPointerRelease(row, () => {
        this.selectedIndex = index;
        this.chooseSelected();
      });
      return row;
    });
    const choiceStartY = Math.max(panelY + 118, prompt.y + prompt.displayHeight + 12);
    const footerY = panelY + panelHeight - 18;
    const pages = paginateMeasuredItems(
      rows.map((row) => row.displayHeight),
      Math.max(1, footerY - choiceStartY - 30),
      8,
    );
    const pageIndex = Math.max(
      0,
      pages.findIndex((page) => page.includes(this.selectedIndex)),
    );
    const visibleIndexes = new Set(pages[pageIndex] ?? []);
    const visibleRows = rows.filter((_row, index) => visibleIndexes.has(index));
    rows
      .filter((_row, index) => !visibleIndexes.has(index))
      .forEach((row) => row.destroy());
    container.add(visibleRows);
    layoutTextStack(visibleRows, {
      x: 112,
      y: choiceStartY,
      width: 416,
      gap: 8,
      hitAreaPadding: 4,
    });
    const pageLabel = pages.length > 1
      ? ` | Page ${pageIndex + 1}/${pages.length}`
      : "";
    const footer = this.scene.add.text(
      GAME_WIDTH / 2,
      footerY,
      formatControlPrompt(`Up/Down choose | Enter/Space confirm | Esc ${content.escapeLabel}${pageLabel}`),
      {
        fontSize: "10px",
        fontFamily: "monospace",
        color: "#cbd5e1",
        align: "center",
        wordWrap: { width: panelWidth - 40 },
      },
    ).setOrigin(0.5, 1);
    footer.setData("layoutId", `${content.layoutId}-footer`);
    container.add(footer);
    this.container = container;
  }
}
