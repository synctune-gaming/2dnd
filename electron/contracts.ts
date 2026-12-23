export type DesktopPlatform = "linux" | "macos" | "windows" | "other";

export interface DesktopState {
  readonly appVersion: string;
  readonly isFullscreen: boolean;
  readonly logPath: string;
  readonly platform: DesktopPlatform;
}

/**
 * off: this build has no patch key. store: the store that installed the game updates it.
 * installer: the next version needs a full download.
 */
export type PatchPhase =
  | "off" | "store" | "idle" | "checking" | "current" | "downloading" | "ready" | "installer" | "error";

export interface PatchStatus {
  readonly phase: PatchPhase;
  /** The version being offered, when there is one. */
  readonly version: string | null;
}

export interface DesktopApi {
  getState(): Promise<DesktopState>;
  toggleFullscreen(): Promise<boolean>;
  getPatchStatus(): Promise<PatchStatus>;
  checkForPatch(): void;
  /** Reload into the downloaded patch. Only safe where no progress can be lost. */
  applyPatch(): void;
  /** The title screen works, so the files in use are healthy. */
  reportReady(): void;
  onPatchStatusChanged(listener: (status: PatchStatus) => void): () => void;
  quitApp(): void;
  reportError(message: string): void;
  onFullscreenChanged(listener: (isFullscreen: boolean) => void): () => void;
}
