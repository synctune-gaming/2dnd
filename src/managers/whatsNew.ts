import * as Phaser from "phaser";
import type { PatchStatus } from "../../electron/contracts";
import { debugLog } from "../config";
import { PATCH_NOTES } from "../data/patchNotes";
import { formatControlPrompt, inputPromptSource } from "../systems/input";
import { paginateMeasuredItems } from "../systems/layout";
import { UI_CSS, UI_FONT_DISPLAY } from "../systems/uiTheme";
import {
  bindPointerRelease, calcPanelLayout, createDimGraphics, createOverlayContainer, createPanelGraphics,
} from "../utils/ui";
import { subscribeOverlayReflow, syncInteractiveHitArea } from "./layout";

const RELEASES_URL = "https://github.com/synctune-gaming/2dnd/releases/latest";
const PADDING = 20;

interface PatchMessage {
  readonly text: string;
  readonly action?: { readonly label: string; readonly run: () => void };
}

export function getWhatsNewLabel(status: PatchStatus | null): string {
  return status?.phase === "ready" ? `Patch ${status.version} Ready` : "What's New";
}

/** Null status means the browser game. */
export function describePatchStatus(status: PatchStatus | null): PatchMessage {
  const check = { label: "Check Again", run: () => window.desktop?.checkForPatch() };
  switch (status?.phase) {
    case undefined: return { text: "The browser game is always the latest version. Refresh the page to update." };
    case "store": return { text: "Steam keeps this game up to date." };
    case "off": return { text: "This build does not update itself. New versions are on the releases page." };
    case "idle": case "checking": return { text: "Looking for a new patch..." };
    case "current": return { text: "You have the latest patch.", action: check };
    case "downloading": return { text: `Downloading patch ${status!.version}. You can keep playing.` };
    case "ready": return {
      text: `Patch ${status!.version} is ready. It also starts by itself next time you open the game.`,
      action: { label: "Update Now", run: () => window.desktop?.applyPatch() },
    };
    case "installer": return {
      text: `Version ${status!.version} needs a new download. Your saves are kept.`,
      action: { label: "Open Downloads", run: () => { window.open(RELEASES_URL, "_blank", "noopener"); } },
    };
    case "error": return { text: "Could not get the latest patch. Check your connection.", action: check };
  }
}

/** The latest patch notes, plus where the desktop game stands with updates. */
export class WhatsNewManager {
  private container: Phaser.GameObjects.Container | null = null;
  private page = 0;
  private pageCount = 1;
  private action: PatchMessage["action"];
  private boundAt = 0;
  private currentStatus: PatchStatus | null = window.desktop ? { phase: "idle", version: null } : null;
  private readonly disposers: (() => void)[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly options: { onStateChange(): void; onStatusChange(status: PatchStatus): void },
  ) {
    const { desktop } = window;
    if (desktop) {
      let live = true;
      const update = (status: PatchStatus): void => {
        this.currentStatus = status;
        this.options.onStatusChange(status);
        if (this.container) this.render();
      };
      this.disposers.push(desktop.onPatchStatusChanged(update), () => { live = false; });
      desktop.getPatchStatus()
        .then((status) => { if (live) update(status); })
        .catch((error: unknown) => debugLog("[patches] Cannot read the patch status", error));
    }
    this.disposers.push(
      inputPromptSource.subscribe(() => { if (this.container) this.render(); }),
      subscribeOverlayReflow(scene, () => { if (this.container) this.render(); }),
    );
  }

  get status(): PatchStatus | null {
    return this.currentStatus;
  }

  isOpen(): boolean {
    return this.container !== null;
  }

  open(): void {
    if (this.container) return;
    this.page = 0;
    this.boundAt = performance.now();
    this.render();
    this.scene.input.keyboard?.on("keydown", this.handleKeyDown);
    this.options.onStateChange();
  }

  close(): void {
    if (!this.container) return;
    this.scene.input.keyboard?.off("keydown", this.handleKeyDown);
    this.container.destroy();
    this.container = null;
    this.options.onStateChange();
  }

  destroy(): void {
    this.close();
    this.disposers.splice(0).forEach((dispose) => dispose());
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.timeStamp <= this.boundAt || event.repeat) return;
    if (event.key === "Escape") this.close();
    else if (event.key === "Enter" || event.key === " ") this.action?.run();
    else if (event.key === "ArrowLeft") this.turnPage(-1);
    else if (event.key === "ArrowRight") this.turnPage(1);
    else return;
    event.preventDefault();
  };

  private turnPage(step: number): void {
    const next = Phaser.Math.Clamp(this.page + step, 0, this.pageCount - 1);
    if (next === this.page) return;
    this.page = next;
    this.render();
  }

  private render(): void {
    this.container?.destroy();
    const { scene } = this;
    const { w, h, px, py, panelW, panelH } = calcPanelLayout(scene, 560, 470);
    const container = createOverlayContainer(scene, "whats-new", 90, { x: px, y: py, width: panelW, height: panelH });
    this.container = container;
    const left = px + PADDING;
    const width = panelW - PADDING * 2;
    const text = (id: string, y: number, value: string, size: number, color: string): Phaser.GameObjects.Text => {
      const object = scene.add.text(left, y, value, {
        fontSize: `${size}px`, fontFamily: "monospace", color, wordWrap: { width, useAdvancedWrap: true },
      }).setData("layoutId", `whats-new-${id}`);
      container.add(object);
      return object;
    };
    const button = (id: string, label: string, run: () => void): Phaser.GameObjects.Text => {
      const object = text(id, 0, label, 12, "#ffffff").setBackgroundColor("#30423f").setPadding(8, 5)
        .setInteractive({ useHandCursor: true });
      syncInteractiveHitArea(object);
      bindPointerRelease(object, run);
      return object;
    };

    const dim = createDimGraphics(scene, w, h, 0.75);
    dim.setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), Phaser.Geom.Rectangle.Contains);
    const panel = createPanelGraphics(scene, px, py, panelW, panelH);
    container.add([dim, panel]);

    const heading = text("heading", py + 14, `What's New in ${PATCH_NOTES.version}`, 18, UI_CSS.gold)
      .setFontFamily(UI_FONT_DISPLAY);
    const title = text("title", heading.y + heading.displayHeight + 2, PATCH_NOTES.title, 12, UI_CSS.muted);

    const message = describePatchStatus(this.currentStatus);
    this.action = message.action;
    const close = button("close", "Close", () => this.close());
    const footerY = py + panelH - PADDING / 2 - close.displayHeight;
    close.setPosition(px + panelW - PADDING - close.displayWidth, footerY);
    if (message.action) button("action", message.action.label, message.action.run).setPosition(left, footerY);

    const status = text("status", 0, message.text, 11, "#9fe8ff");
    const bodyTop = title.y + title.displayHeight + 12;
    const blocks = PATCH_NOTES.changes.map(({ heading: name, items }, index) => {
      const top = text(`section-${index}`, 0, name, 13, UI_CSS.gold);
      const body = text(`items-${index}`, 0, items.map((item) => `- ${item}`).join("\n"), 12, UI_CSS.text).setLineSpacing(3);
      return { objects: [top, body], height: top.displayHeight + 3 + body.displayHeight };
    });
    const hintText = (pages: number): string => formatControlPrompt(
      `${pages > 1 ? `Left/Right page ${this.page + 1}/${pages}  |  ` : ""}`
      + `${message.action ? `Enter ${message.action.label.toLowerCase()}  |  ` : ""}Esc close`,
    );
    const hint = text("hint", 0, hintText(9), 10, UI_CSS.muted);
    hint.setY(footerY - 8 - hint.displayHeight);
    status.setY(hint.y - 6 - status.displayHeight);
    const pages = paginateMeasuredItems(blocks.map(({ height }) => height), status.y - 10 - bodyTop, 10);
    this.pageCount = Math.max(1, pages.length);
    this.page = Math.min(this.page, this.pageCount - 1);
    hint.setText(hintText(this.pageCount));
    let y = bodyTop;
    blocks.forEach(({ objects: [top, body], height }, index) => {
      if (!pages[this.page]?.includes(index)) {
        top!.destroy();
        body!.destroy();
        return;
      }
      top!.setY(y);
      body!.setY(y + top!.displayHeight + 3);
      y += height + 10;
    });
    if (this.pageCount > 1) {
      const previous = button("previous", "<", () => this.turnPage(-1));
      const next = button("next", ">", () => this.turnPage(1));
      next.setPosition(close.x - 8 - next.displayWidth, footerY);
      previous.setPosition(next.x - 6 - previous.displayWidth, footerY);
    }
  }
}
