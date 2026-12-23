/**
 * Quest journal and queued quest-update notifications.
 */

import { formatControlPrompt } from "../systems/input";
import * as Phaser from "phaser";
import { getQuestJournalEntries } from "../systems/quests";
import {
  createDimGraphics,
  createOverlayContainer,
  createPanelGraphics,
} from "../utils/ui";
import {
  layoutTextStack,
  syncInteractiveHitArea,
} from "./layout";
import { paginateMeasuredItems } from "../systems/layout";
import type { PlayerState } from "../systems/player";
import type {
  QuestJournalEntry,
  QuestUpdate,
} from "../systems/quests";

type JournalTab = "active" | "completed";

export class QuestJournalManager {
  private readonly scene: Phaser.Scene;
  private readonly showMessage: (message: string, color?: string) => void;
  private overlay: Phaser.GameObjects.Container | null = null;
  private tab: JournalTab = "active";
  private selectedIndex = 0;
  private notificationQueue: QuestUpdate[] = [];
  private notificationRunning = false;

  constructor(
    scene: Phaser.Scene,
    showMessage: (message: string, color?: string) => void,
  ) {
    this.scene = scene;
    this.showMessage = showMessage;
  }

  isOpen(): boolean {
    return this.overlay !== null;
  }

  close(): void {
    this.overlay?.destroy();
    this.overlay = null;
  }

  toggle(player: PlayerState): void {
    if (this.overlay) {
      this.close();
      return;
    }
    this.open(player);
  }

  open(player: PlayerState): void {
    this.close();
    this.render(player);
  }

  refresh(player: PlayerState): void {
    if (this.overlay) this.render(player);
  }

  enqueueUpdates(updates: QuestUpdate[]): void {
    if (updates.length === 0) return;
    this.notificationQueue.push(...updates);
    this.showNextNotification();
  }

  private showNextNotification(): void {
    if (this.notificationRunning) return;
    const update = this.notificationQueue.shift();
    if (!update) return;

    this.notificationRunning = true;
    const color = update.type === "quest"
      ? "#ffd740"
      : update.type === "stage"
        ? "#b39ddb"
        : update.type === "item"
          ? "#80cbc4"
          : update.type === "warning"
            ? "#ffb74d"
            : "#ccff90";
    this.showMessage(update.message, color);
    this.scene.time.delayedCall(3400, () => {
      this.notificationRunning = false;
      this.showNextNotification();
    });
  }

  private render(player: PlayerState): void {
    this.overlay?.destroy();
    const entries = getQuestJournalEntries(player);
    const filtered = entries.filter((entry) =>
      this.tab === "active"
        ? entry.status === "active"
        : entry.status === "completed"
    );
    if (this.selectedIndex >= filtered.length) {
      this.selectedIndex = Math.max(0, filtered.length - 1);
    }

    const w = this.scene.cameras.main.width;
    const h = this.scene.cameras.main.height;
    const panelW = Math.min(500, w - 40);
    const panelH = Math.min(330, h - 40);
    const px = (w - panelW) / 2;
    const py = (h - panelH) / 2;
    const listW = 155;
    const container = createOverlayContainer(
      this.scene,
      "quest-journal",
      90,
      { x: px, y: py, width: panelW, height: panelH },
    );

    const dim = createDimGraphics(this.scene, w, h, 0.72);
    dim.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, w, h),
      Phaser.Geom.Rectangle.Contains,
    );
    dim.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (
        pointer.x < px
        || pointer.x > px + panelW
        || pointer.y < py
        || pointer.y > py + panelH
      ) {
        this.close();
      }
    });
    container.add(dim);
    container.add(createPanelGraphics(this.scene, px, py, panelW, panelH));

    container.add(this.scene.add.text(
      px + panelW / 2,
      py + 12,
      "Quest Journal",
      {
        fontSize: "16px",
        fontFamily: "monospace",
        color: "#ffd740",
      },
    ).setOrigin(0.5, 0));

    container.add(this.createTab(
      px + 18,
      py + 42,
      "Active",
      this.tab === "active",
      () => {
        this.tab = "active";
        this.selectedIndex = 0;
        this.render(player);
      },
    ));
    container.add(this.createTab(
      px + 88,
      py + 42,
      "Completed",
      this.tab === "completed",
      () => {
        this.tab = "completed";
        this.selectedIndex = 0;
        this.render(player);
      },
    ));

    const divider = this.scene.add.graphics();
    divider.lineStyle(1, 0x5c5470, 1);
    divider.lineBetween(px + listW, py + 70, px + listW, py + panelH - 28);
    container.add(divider);

    this.renderQuestList(container, player, filtered, px, py, listW, panelH);
    this.renderQuestDetails(
      container,
      filtered[this.selectedIndex],
      px,
      py,
      panelW,
      panelH,
      listW,
    );

    container.add(this.scene.add.text(
      px + panelW / 2,
      py + panelH - 10,
      formatControlPrompt("Q or Esc to close"),
      {
        fontSize: "10px",
        fontFamily: "monospace",
        color: "#777788",
      },
    ).setOrigin(0.5, 1));
    this.overlay = container;
  }

  private createTab(
    x: number,
    y: number,
    label: string,
    selected: boolean,
    onSelect: () => void,
  ): Phaser.GameObjects.Text {
    const tab = this.scene.add.text(x, y, `${selected ? "●" : "○"} ${label}`, {
      fontSize: "11px",
      fontFamily: "monospace",
      color: selected ? "#ffffff" : "#888899",
      backgroundColor: selected ? "#4a3f6b" : "#242238",
      padding: { x: 8, y: 4 },
    }).setInteractive({ useHandCursor: true });
    tab.setData("layoutId", `quest-tab-${label.toLowerCase()}`);
    syncInteractiveHitArea(tab, 6);
    tab.on("pointerdown", onSelect);
    return tab;
  }

  private renderQuestList(
    container: Phaser.GameObjects.Container,
    player: PlayerState,
    entries: QuestJournalEntry[],
    px: number,
    py: number,
    listW: number,
    panelH: number,
  ): void {
    if (entries.length === 0) {
      container.add(this.scene.add.text(
        px + 16,
        py + 84,
        this.tab === "active" ? "No active quests." : "No completed quests.",
        {
          fontSize: "10px",
          fontFamily: "monospace",
          color: "#888899",
          wordWrap: { width: listW - 28 },
        },
      ));
      return;
    }

    const labels = entries.map((entry, index) => {
      const selected = index === this.selectedIndex;
      const label = this.scene.add.text(
        0,
        0,
        `${selected ? "▶" : " "} ${
          entry.type === "main" ? "[Main]" : "[Side]"
        }\n${entry.name}`,
        {
          fontSize: "10px",
          fontFamily: "monospace",
          color: selected ? "#ffd740" : "#c9c6d8",
          backgroundColor: selected ? "#302a46" : undefined,
          padding: { x: 5, y: 4 },
          wordWrap: { width: listW - 24 },
        },
      ).setInteractive({ useHandCursor: true });
      label.setData("layoutId", `quest-row-${entry.id}`);
      label.on("pointerdown", () => {
        this.selectedIndex = index;
        this.render(player);
      });
      return label;
    });
    const availableHeight = Math.max(1, panelH - 122);
    const pages = paginateMeasuredItems(
      labels.map((label) => label.displayHeight),
      availableHeight,
      6,
    );
    const pageIndex = Math.max(
      0,
      pages.findIndex((page) => page.includes(this.selectedIndex)),
    );
    const visibleIndexes = new Set(pages[pageIndex] ?? []);
    const visibleLabels = labels.filter((_label, index) => visibleIndexes.has(index));
    labels
      .filter((_label, index) => !visibleIndexes.has(index))
      .forEach((label) => label.destroy());
    container.add(visibleLabels);
    layoutTextStack(visibleLabels, {
      x: px + 12,
      y: py + 78,
      width: listW - 24,
      gap: 6,
      hitAreaPadding: 6,
    });
    if (pages.length > 1) {
      container.add(this.scene.add.text(
        px + listW / 2,
        py + panelH - 34,
        `Page ${pageIndex + 1}/${pages.length}`,
        {
          fontSize: "9px",
          fontFamily: "monospace",
          color: "#888899",
        },
      ).setOrigin(0.5, 1));
    }
  }

  private renderQuestDetails(
    container: Phaser.GameObjects.Container,
    entry: QuestJournalEntry | undefined,
    px: number,
    py: number,
    panelW: number,
    panelH: number,
    listW: number,
  ): void {
    if (!entry) return;
    const detailX = px + listW + 16;
    const detailW = panelW - listW - 30;

    container.add(this.scene.add.text(detailX, py + 76, entry.name, {
      fontSize: "13px",
      fontFamily: "monospace",
      color: "#ffffff",
      wordWrap: { width: detailW },
    }));
    container.add(this.scene.add.text(detailX, py + 100, entry.stageTitle, {
      fontSize: "11px",
      fontFamily: "monospace",
      color: "#b39ddb",
      wordWrap: { width: detailW },
    }));
    const summary = this.scene.add.text(detailX, py + 122, entry.summary, {
      fontSize: "10px",
      fontFamily: "monospace",
      color: "#b9b6c8",
      wordWrap: { width: detailW },
    });
    container.add(summary);

    let objectiveY = Math.min(py + 168, summary.y + summary.height + 12);
    for (const objective of entry.objectives) {
      if (objectiveY > py + panelH - 54) break;
      const count = objective.required > 1
        ? ` ${objective.current}/${objective.required}`
        : "";
      const objectiveText = this.scene.add.text(
        detailX,
        objectiveY,
        `${objective.complete ? "[x]" : "[ ]"} ${objective.description}${count}`,
        {
          fontSize: "10px",
          fontFamily: "monospace",
          color: objective.complete
            ? "#80cbc4"
            : objective.optional
              ? "#ffcc80"
              : "#eeeeee",
          wordWrap: { width: detailW },
        },
      );
      container.add(objectiveText);
      objectiveY += objectiveText.height + 8;
    }
  }
}
