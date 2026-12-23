import { formatControlPrompt } from "../systems/input";
import * as Phaser from "phaser";
import { getPlayerClass } from "../systems/classes";
import {
  deleteSave,
  type SaveActionResult,
} from "../systems/save";
import {
  copySaveSlot,
  exportSaveSlot,
  formatSavePlaytime,
  importSaveSlot,
  listSaveSlots,
  renameSaveSlot,
  SAVE_SLOT_KEY_DEBOUNCE_MS,
  type SaveSlotId,
  type SaveSlotInfo,
} from "../systems/saveSlots";
import { createStatusAnnouncer } from "../utils/ui";
import { restoreLayoutFocus } from "../systems/layout";
import { renderSaveSlotPanel } from "../renderers/saveSlotPanel";
import { subscribeOverlayReflow } from "./layout";
import { openMobileTextInput } from "./input";

export type SaveSlotOverlayMode = "load" | "save";

interface SaveSlotManagerCallbacks {
  newGamePlus?(slotId: SaveSlotId): void;
  load(slotId: SaveSlotId): void;
  save(slotId: SaveSlotId, overwrite: boolean): SaveActionResult;
  onStateChange?(): void;
}

type SaveSlotAction =
  | "newGamePlus"
  | "load"
  | "save"
  | "rename"
  | "copy"
  | "delete"
  | "export"
  | "import"
  | "confirm"
  | "cancel"
  | "close";

interface PendingConfirmation {
  kind: "save" | "copy" | "delete" | "import" | "newGame";
  sourceSlotId?: SaveSlotId;
  targetSlotId: SaveSlotId;
}

const ACTION_LABELS: Readonly<Record<SaveSlotAction, string>> = {
  newGamePlus: "New Game+",
  load: "Load",
  save: "Save",
  rename: "Rename",
  copy: "Copy",
  delete: "Delete",
  export: "Export",
  import: "Import",
  confirm: "Confirm",
  cancel: "Cancel",
  close: "Close",
};

function formatSavedAt(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getMonth() + 1}/${date.getDate()} `
    + `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function slotStatusText(slot: SaveSlotInfo): string {
  const metadata = slot.metadata;
  if (metadata) {
    const label = metadata.classCount > 1
      ? `${getPlayerClass(metadata.classId).label} +${metadata.classCount - 1}`
      : metadata.className;
    const name = metadata.classCount > 1 && metadata.characterName.length > 24
      ? `${metadata.characterName.slice(0, 21)}...` : metadata.characterName;
    return `${name} Lv.${metadata.level} ${label}${metadata.cycle > 0 ? ` | NG+ ${metadata.cycle}` : ""}\n`
      + `Rules: ${metadata.difficultyName}${metadata.difficultyChangeCount > 0 ? " (changed)" : ""}\n`
      + `${metadata.location} | ${metadata.campaignStatus} | `
      + `${formatSavePlaytime(metadata.playtimeSeconds)} | `
      + `${formatSavedAt(metadata.savedAt)}`;
  }
  if (slot.state === "corrupt") {
    return `Recovery needed\n${slot.diagnostic ?? "Campaign data is corrupt."}`;
  }
  if (slot.state === "unavailable") {
    return `Storage unavailable\n${slot.diagnostic ?? "Campaign storage cannot be read."}`;
  }
  return "Empty\nNo campaign stored";
}

function actionColor(action: SaveSlotAction): string {
  if (action === "delete") return "#ff8a80";
  if (action === "confirm") return "#88ff88";
  if (action === "cancel" || action === "close") return "#b0bec5";
  return "#9fe8ff";
}

export class SaveSlotManager {
  private container: Phaser.GameObjects.Container | null = null;
  private mode: SaveSlotOverlayMode = "load";
  private slots: SaveSlotInfo[] = [];
  private selectedSlotIndex = 0;
  private selectedActionIndex = 0;
  private actions: SaveSlotAction[] = [];
  private pendingConfirmation: PendingConfirmation | null = null;
  private copySourceSlotId: SaveSlotId | null = null;
  private status = "";
  private statusColor = "#b0bec5";
  private liveRegion: HTMLDivElement | null = null;
  private importInput: HTMLInputElement | null = null;
  private startNewGame: (() => void) | null = null;
  private lastHandledKey = "";
  private lastHandledAt = Number.NEGATIVE_INFINITY;
  private unsubscribeReflow: (() => void) | null = null;
  private pendingActivation: {
    eventName: "keyup-ENTER" | "keyup-SPACE";
    handler: () => void;
  } | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly callbacks: SaveSlotManagerCallbacks,
  ) {}

  open(mode: SaveSlotOverlayMode): void {
    this.close();
    this.mode = mode;
    this.slots = listSaveSlots(this.callbacks.newGamePlus !== undefined);
    this.selectedSlotIndex = mode === "save"
      ? Math.max(0, this.slots.findIndex((slot) => slot.slotId === "manual-1"))
      : Math.max(0, this.slots.findIndex((slot) => slot.state === "valid"));
    this.selectedActionIndex = 0;
    this.pendingConfirmation = null;
    this.copySourceSlotId = null;
    this.status = "";
    this.lastHandledKey = "";
    this.lastHandledAt = Number.NEGATIVE_INFINITY;
    this.createLiveRegion();
    this.scene.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.unsubscribeReflow = subscribeOverlayReflow(this.scene, () => this.render());
    this.render();
  }

  confirmNewGame(start: () => void): void {
    const autosave = listSaveSlots().find((slot) => slot.slotId === "autosave");
    if (!autosave || autosave.state === "empty") {
      start();
      return;
    }
    this.open("load");
    this.selectedSlotIndex = 0;
    this.startNewGame = start;
    this.pendingConfirmation = {
      kind: "newGame",
      targetSlotId: "autosave",
    };
    this.selectedActionIndex = 0;
    this.status = "Starting a new campaign will replace Autosave. Manual slots stay safe.";
    this.statusColor = "#ffcc80";
    this.render();
  }

  close(): void {
    this.unsubscribeReflow?.();
    this.unsubscribeReflow = null;
    this.scene.input.keyboard?.off("keydown", this.handleKeyDown, this);
    if (this.pendingActivation) {
      this.scene.input.keyboard?.off(
        this.pendingActivation.eventName,
        this.pendingActivation.handler,
      );
      this.pendingActivation = null;
    }
    this.container?.destroy();
    this.container = null;
    this.pendingConfirmation = null;
    this.copySourceSlotId = null;
    this.startNewGame = null;
    this.importInput?.remove();
    this.importInput = null;
    this.liveRegion?.remove();
    this.liveRegion = null;
    this.callbacks.onStateChange?.();
  }

  destroy(): void {
    this.close();
  }

  isOpen(): boolean {
    return this.container !== null;
  }

  getDebugState(): string {
    if (!this.container) return "";
    const slotId = this.slots[this.selectedSlotIndex]?.slotId ?? "-";
    const action = this.actions[this.selectedActionIndex] ?? "-";
    const phase = this.pendingConfirmation
      ? `confirm-${this.pendingConfirmation.kind}`
      : this.copySourceSlotId ? "copy-target" : "browse";
    return ` [SAVE_SLOTS:${this.mode}] [SAVE_SLOT:${slotId}]`
      + ` [SAVE_ACTION:${action}] [SAVE_PHASE:${phase}]`;
  }

  private render(): void {
    this.container?.destroy();
    this.slots = listSaveSlots(this.callbacks.newGamePlus !== undefined);
    this.selectedSlotIndex = Math.min(
      Math.max(this.selectedSlotIndex, 0),
      this.slots.length - 1,
    );
    const selectedSlot = this.slots[this.selectedSlotIndex]!;
    const previousAction = this.actions[this.selectedActionIndex];
    this.actions = this.getActions(selectedSlot);
    this.selectedActionIndex = restoreLayoutFocus(
      this.actions.map((action) => ({
        id: action,
        visible: true,
        enabled: true,
      })),
      previousAction,
      this.selectedActionIndex,
    ).index;
    const confirmation = this.pendingConfirmation?.kind === "newGame";
    this.container = renderSaveSlotPanel(this.scene, {
      confirmation,
      title: confirmation ? "Start New Campaign?"
        : this.mode === "save" ? "Save Campaign" : "Load & Manage Campaigns",
      instruction: confirmation
        ? "Starting a new campaign replaces Autosave.\nYour three manual save slots remain safe."
        : this.copySourceSlotId ? "Choose a manual destination, then Confirm."
          : formatControlPrompt("Up/Down: slot  Left/Right: action  Enter/Space: select  Esc: back"),
      rows: this.slots.map((slot, index) => {
        const selected = index === this.selectedSlotIndex;
        const symbol = slot.state === "valid" ? "●" : slot.state === "empty" ? "○" : "!";
        const source = slot.slotId === this.copySourceSlotId ? " [SOURCE]" : "";
        return {
          id: slot.slotId,
          selected,
          text: `${selected ? "▶" : " "} ${symbol} ${slot.displayName}${source}\n  ${slotStatusText(slot)}`,
          color: selected ? "#ffffff" : slot.state === "corrupt" ? "#ff8a80" : "#cfd8dc",
        };
      }),
      selectedRow: this.selectedSlotIndex,
      actions: this.actions.map((action, index) => ({
        id: action,
        label: ACTION_LABELS[action],
        selected: index === this.selectedActionIndex,
        color: index === this.selectedActionIndex ? "#ffffff" : actionColor(action),
        activate: () => {
          this.selectedActionIndex = index;
          this.activateSelectedAction();
        },
      })),
      status: confirmation ? "" : this.status || this.selectedDescription(selectedSlot),
      statusColor: this.status ? this.statusColor : "#90a4ae",
      hint: confirmation ? "A / Enter confirms  •  B / Esc cancels"
        : "Autosave is updated automatically. Manual slots remain independent.",
      onBack: () => this.cancelOrClose(),
      onSelectRow: (index) => {
        this.selectedSlotIndex = index;
        this.selectedActionIndex = 0;
        this.render();
      },
    });
    this.announceSelection();
    this.callbacks.onStateChange?.();
  }

  private getActions(slot: SaveSlotInfo): SaveSlotAction[] {
    if (this.pendingConfirmation) return ["confirm", "cancel"];
    if (this.copySourceSlotId) return ["confirm", "cancel"];

    const actions: SaveSlotAction[] = [];
    if (this.callbacks.newGamePlus && slot.state === "valid"
      && (slot.metadata?.campaignStatus === "Complete" || slot.metadata?.campaignStatus === "Post-game")) {
      actions.push("newGamePlus");
    }
    if (this.mode === "load" && slot.state === "valid") actions.push("load");
    if (this.mode === "save" && slot.kind === "manual") actions.push("save");
    if (slot.kind === "manual" && slot.state === "valid") actions.push("rename");
    if (slot.state === "valid") actions.push("copy", "export");
    if (
      slot.state !== "empty"
      && (this.mode === "load" || slot.kind === "manual")
    ) {
      actions.push("delete");
    }
    if (this.mode === "load" || slot.kind === "manual") actions.push("import");
    actions.push("close");
    return actions;
  }

  private selectedDescription(slot: SaveSlotInfo): string {
    if (this.pendingConfirmation) {
      if (this.pendingConfirmation.kind === "newGame") {
        return "Confirm replacing Autosave with a new campaign.";
      }
      return `${ACTION_LABELS[this.pendingConfirmation.kind]} will replace or remove stored data.`;
    }
    if (this.copySourceSlotId) {
      return slot.slotId === this.copySourceSlotId
        ? "Choose a different manual slot."
        : `Copy into ${slot.displayName}. Existing data requires confirmation.`;
    }
    if (slot.diagnostic) return slot.diagnostic;
    const metadata = slot.metadata;
    return metadata
      ? `${metadata.difficultyName}: ${metadata.difficultyChallengeProfile
        ? "natural preset challenge eligible" : "general achievements available"}. `
        + `${metadata.difficultyChangeCount} rule changes. Schema ${metadata.schemaVersion}.`
      : `${slot.displayName}: ${slot.state}.`;
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.container) return;
    const handledAt = event.timeStamp || performance.now();
    if (
      event.repeat
      || (
        event.key === this.lastHandledKey
        && handledAt - this.lastHandledAt < SAVE_SLOT_KEY_DEBOUNCE_MS
      )
    ) {
      return;
    }
    this.lastHandledKey = event.key;
    this.lastHandledAt = handledAt;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.cancelOrClose();
      return;
    }
    if (
      event.key === "ArrowUp"
      || event.key === "w"
      || event.key === "W"
    ) {
      event.preventDefault();
      this.moveSlot(-1);
      return;
    }
    if (
      event.key === "ArrowDown"
      || event.key === "s"
      || event.key === "S"
    ) {
      event.preventDefault();
      this.moveSlot(1);
      return;
    }
    if (
      event.key === "ArrowLeft"
      || event.key === "a"
      || event.key === "A"
    ) {
      event.preventDefault();
      this.moveAction(-1);
      return;
    }
    if (
      event.key === "ArrowRight"
      || event.key === "d"
      || event.key === "D"
    ) {
      event.preventDefault();
      this.moveAction(1);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      this.selectedSlotIndex = event.key === "Home" ? 0 : this.slots.length - 1;
      this.selectedActionIndex = 0;
      this.render();
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.scheduleSelectedAction(event.key === " " ? "keyup-SPACE" : "keyup-ENTER");
  };

  private scheduleSelectedAction(
    eventName: "keyup-ENTER" | "keyup-SPACE",
  ): void {
    if (this.pendingActivation) return;
    const handler = (): void => {
      this.pendingActivation = null;
      if (this.container) this.activateSelectedAction();
    };
    this.pendingActivation = { eventName, handler };
    this.scene.input.keyboard?.once(eventName, handler);
  }

  private moveSlot(direction: -1 | 1): void {
    if (this.pendingConfirmation?.kind === "newGame") {
      this.moveAction(direction);
      return;
    }
    const selectable = this.copySourceSlotId
      ? this.slots
        .map((slot, index) => ({ slot, index }))
        .filter(({ slot }) =>
          slot.kind === "manual" && slot.slotId !== this.copySourceSlotId
        )
      : this.slots.map((slot, index) => ({ slot, index }));
    if (selectable.length === 0) return;
    const current = selectable.findIndex(
      ({ index }) => index === this.selectedSlotIndex,
    );
    const next = (Math.max(current, 0) + direction + selectable.length)
      % selectable.length;
    this.selectedSlotIndex = selectable[next]!.index;
    this.selectedActionIndex = 0;
    this.status = "";
    this.render();
  }

  private moveAction(direction: -1 | 1): void {
    if (this.actions.length === 0) return;
    this.selectedActionIndex = (
      this.selectedActionIndex + direction + this.actions.length
    ) % this.actions.length;
    this.render();
  }

  private activateSelectedAction(): void {
    const action = this.actions[this.selectedActionIndex];
    const slot = this.slots[this.selectedSlotIndex];
    if (!action || !slot) return;

    if (action === "close") {
      this.close();
      return;
    }
    if (action === "cancel") {
      this.cancelPendingAction();
      return;
    }
    if (action === "confirm") {
      this.confirmPendingAction(slot);
      return;
    }
    if (action === "newGamePlus" && this.callbacks.newGamePlus) {
      this.close();
      this.callbacks.newGamePlus(slot.slotId);
      return;
    }
    if (action === "load") {
      this.close();
      this.callbacks.load(slot.slotId);
      return;
    }
    if (action === "save") {
      if (slot.state === "empty") {
        this.applyResult(this.callbacks.save(slot.slotId, false));
      } else {
        this.requestConfirmation({ kind: "save", targetSlotId: slot.slotId });
      }
      return;
    }
    if (action === "rename") {
      openMobileTextInput(
        "Save slot name",
        slot.displayName,
        24,
        (name) => this.applyResult(renameSaveSlot(slot.slotId, name)),
      );
      return;
    }
    if (action === "copy") {
      this.copySourceSlotId = slot.slotId;
      const target = this.slots.findIndex((candidate) =>
        candidate.kind === "manual" && candidate.slotId !== slot.slotId
      );
      this.selectedSlotIndex = Math.max(0, target);
      this.selectedActionIndex = 0;
      this.status = "";
      this.render();
      return;
    }
    if (action === "delete") {
      this.requestConfirmation({ kind: "delete", targetSlotId: slot.slotId });
      return;
    }
    if (action === "export") {
      this.exportSlot(slot.slotId);
      return;
    }
    if (action === "import") {
      if (slot.state === "empty") {
        this.openImportPicker(slot.slotId, false);
      } else {
        this.requestConfirmation({ kind: "import", targetSlotId: slot.slotId });
      }
    }
  }

  private confirmPendingAction(selectedSlot: SaveSlotInfo): void {
    if (this.copySourceSlotId && !this.pendingConfirmation) {
      if (
        selectedSlot.kind !== "manual"
        || selectedSlot.slotId === this.copySourceSlotId
      ) {
        this.setStatus("Choose a different manual destination.", false);
        return;
      }
      if (selectedSlot.state === "empty") {
        const sourceSlotId = this.copySourceSlotId;
        this.copySourceSlotId = null;
        this.applyResult(copySaveSlot(sourceSlotId, selectedSlot.slotId));
      } else {
        this.requestConfirmation({
          kind: "copy",
          sourceSlotId: this.copySourceSlotId,
          targetSlotId: selectedSlot.slotId,
        });
      }
      return;
    }

    const pending = this.pendingConfirmation;
    if (!pending) return;
    this.pendingConfirmation = null;
    if (pending.kind === "newGame") {
      const start = this.startNewGame;
      this.close();
      start?.();
    } else if (pending.kind === "save") {
      this.applyResult(this.callbacks.save(pending.targetSlotId, true));
    } else if (pending.kind === "delete") {
      this.applyResult(deleteSave(pending.targetSlotId));
    } else if (pending.kind === "import") {
      this.openImportPicker(pending.targetSlotId, true);
    } else if (pending.sourceSlotId) {
      this.copySourceSlotId = null;
      this.applyResult(copySaveSlot(
        pending.sourceSlotId,
        pending.targetSlotId,
        true,
      ));
    }
  }

  private requestConfirmation(confirmation: PendingConfirmation): void {
    this.pendingConfirmation = confirmation;
    this.selectedActionIndex = 0;
    this.status = `Confirm ${confirmation.kind} for `
      + `${slotDisplay(confirmation.targetSlotId, this.slots)}?`;
    this.statusColor = "#ffcc80";
    this.render();
  }

  private cancelPendingAction(): void {
    const wasNewGame = this.pendingConfirmation?.kind === "newGame";
    this.pendingConfirmation = null;
    this.copySourceSlotId = null;
    this.startNewGame = null;
    if (wasNewGame) {
      this.close();
      return;
    }
    this.selectedActionIndex = 0;
    this.status = "Action cancelled.";
    this.statusColor = "#b0bec5";
    this.render();
  }

  private cancelOrClose(): void {
    if (this.pendingConfirmation || this.copySourceSlotId) {
      this.cancelPendingAction();
    } else {
      this.close();
    }
  }

  private applyResult(result: SaveActionResult): void {
    this.setStatus(
      result.ok
        ? result.warning ? `${result.message} ${result.warning}` : result.message
        : result.message,
      result.ok,
    );
  }

  private setStatus(message: string, success: boolean): void {
    this.status = message;
    this.statusColor = success ? "#88ff88" : "#ff8a80";
    this.selectedActionIndex = 0;
    this.render();
  }

  private exportSlot(slotId: SaveSlotId): void {
    const result = exportSaveSlot(slotId);
    if (!result.ok) {
      this.setStatus(result.message, false);
      return;
    }
    try {
      const url = URL.createObjectURL(new Blob([result.json], {
        type: "application/json",
      }));
      const link = document.createElement("a");
      link.href = url;
      link.download = result.fileName;
      link.click();
      URL.revokeObjectURL(url);
      this.setStatus(`Exported ${result.fileName}.`, true);
    } catch (error: unknown) {
      this.setStatus(`Export failed: ${String(error)}`, false);
    }
  }

  private openImportPicker(slotId: SaveSlotId, overwrite: boolean): void {
    this.importInput?.remove();
    const input = document.createElement("input");
    input.id = "save-slot-import-input";
    input.type = "file";
    input.accept = ".json,application/json";
    input.setAttribute("aria-label", `Import campaign into ${slotId}`);
    input.style.position = "fixed";
    input.style.left = "-10000px";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        this.applyResult(importSaveSlot(slotId, await file.text(), overwrite));
      } catch (error: unknown) {
        this.setStatus(`Import failed: ${String(error)}`, false);
      } finally {
        input.remove();
        if (this.importInput === input) this.importInput = null;
      }
    }, { once: true });
    document.body.append(input);
    this.importInput = input;
    input.click();
  }

  private createLiveRegion(): void {
    this.liveRegion = createStatusAnnouncer("save-slot-live-region");
  }

  private announceSelection(): void {
    const slot = this.slots[this.selectedSlotIndex];
    const action = this.actions[this.selectedActionIndex];
    if (!this.liveRegion || !slot) return;
    this.liveRegion.textContent = [
      this.mode === "save" ? "Save campaigns" : "Load campaigns",
      slot.displayName,
      slotStatusText(slot).replace(/\n/g, ". "),
      action ? ACTION_LABELS[action] : "",
      this.status,
    ].filter(Boolean).join(". ");
  }
}

function slotDisplay(slotId: SaveSlotId, slots: readonly SaveSlotInfo[]): string {
  return slots.find((slot) => slot.slotId === slotId)?.displayName ?? slotId;
}
