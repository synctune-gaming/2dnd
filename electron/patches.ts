import type { KeyObject } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PatchPhase, PatchStatus } from "./contracts.js";
import {
  MAX_PATCH_MANIFEST_BYTES,
  PATCH_MANIFEST_NAME,
  comparePatchVersions,
  isPatchVersion,
  openPatchBundle,
  openPatchManifest,
  patchBundleName,
  type PatchFiles,
} from "./patchFormat.js";

const STATE_NAME = "state.json";
/** A patch that never reaches the title screen twice in a row is dropped. */
const MAX_UNREADY_STARTS = 2;
const DEFAULT_STALL_MS = 30_000;

interface PatchState {
  /** Newest installed patch, used from the next start. */
  readonly active: string | null;
  /** Kept so a broken patch falls back to files that already know the player's saves. */
  readonly previous: string | null;
  readonly failed: readonly string[];
  readonly unreadyStarts: number;
}

const EMPTY_STATE: PatchState = { active: null, previous: null, failed: [], unreadyStarts: 0 };

export interface PatchManagerOptions {
  readonly directory: string;
  readonly bundledVersion: string;
  readonly shell: number;
  readonly publicKey: KeyObject;
  readonly releasesUrl: string;
  readonly fetch: (url: string, signal: AbortSignal) => Promise<Response>;
  readonly info: (message: string) => void;
  readonly error: (context: string, error: unknown) => void;
  readonly onStatus: (status: PatchStatus) => void;
  readonly stallMs?: number;
}

function readVersion(value: unknown): string | null {
  return isPatchVersion(value) ? value : null;
}

/**
 * Replaces only the game's own files. Patches are kept as the signed download, checked again on every
 * start and served from memory, so nothing is unpacked and the installed app is never modified.
 */
export class PatchManager {
  private state: PatchState = EMPTY_STATE;
  private running: { readonly version: string; readonly files: PatchFiles } | null = null;
  private ready = false;
  private checking: Promise<void> | null = null;
  private current: PatchStatus = { phase: "idle", version: null };

  constructor(private readonly options: PatchManagerOptions) {}

  get status(): PatchStatus {
    return this.current;
  }

  get runningVersion(): string {
    return this.running?.version ?? this.options.bundledVersion;
  }

  /** Null means the files shipped with the installer are in use. */
  get files(): PatchFiles | null {
    return this.running?.files ?? null;
  }

  /** Choose the newest healthy files. Called at startup, and again to switch to a downloaded patch. */
  start(): void {
    this.state = this.readState();
    this.useNewest();
  }

  private useNewest(): void {
    this.ready = false;
    if (this.state.active && this.state.unreadyStarts >= MAX_UNREADY_STARTS) {
      this.options.error(`Patch ${this.state.active} did not start`, "falling back");
      this.dropActive();
    }
    this.running = null;
    for (const version of [this.state.active, this.state.previous]) {
      if (!version || comparePatchVersions(version, this.options.bundledVersion) <= 0) continue;
      try {
        this.running = { version, files: this.readInstalled(version) };
        break;
      } catch (error) {
        this.options.error(`Installed patch ${version} cannot be used`, error);
      }
    }
    const version = this.running?.version ?? null;
    this.writeState({
      ...this.state,
      active: version,
      previous: version === this.state.previous ? null : this.state.previous,
      unreadyStarts: version ? this.state.unreadyStarts + 1 : 0,
    });
    this.removeUnused();
    this.setStatus("idle");
    this.options.info(version ? `Running patch ${version}` : "Running the installed game files");
  }

  /** The title screen appeared, so these files work. */
  markReady(): void {
    if (this.ready) return;
    this.ready = true;
    if (this.running && this.state.active === this.running.version) this.writeState({ ...this.state, unreadyStarts: 0 });
  }

  /** Returns true when a patch broke before the title screen and other files were chosen. */
  recoverFromFailure(): boolean {
    if (this.ready || !this.running) return false;
    this.options.error(`Patch ${this.running.version} failed before the title screen`, "falling back");
    this.dropActive();
    this.useNewest();
    return true;
  }

  check(): Promise<void> {
    if (this.current.phase === "ready") return Promise.resolve();
    this.checking ??= this.findPatch()
      .catch((error: unknown) => {
        this.options.error("Patch check failed", error);
        this.setStatus("error");
      })
      .finally(() => { this.checking = null; });
    return this.checking;
  }

  private async findPatch(): Promise<void> {
    this.setStatus("checking");
    const { releasesUrl, publicKey, shell } = this.options;
    const text = (await this.download(
      `${releasesUrl}/latest/download/${PATCH_MANIFEST_NAME}`, MAX_PATCH_MANIFEST_BYTES,
    ))?.toString("utf8");
    // A release without a manifest predates patches; there is nothing newer to install.
    if (text === undefined) return this.setStatus("current");
    const manifest = openPatchManifest(text, publicKey);
    const { version } = manifest;
    if (comparePatchVersions(version, this.runningVersion) <= 0 || this.state.failed.includes(version)) {
      return this.setStatus("current");
    }
    if (manifest.shell > shell) return this.setStatus("installer", version);
    this.setStatus("downloading", version);
    const bundle = await this.download(`${releasesUrl}/download/v${version}/${patchBundleName(version)}`, manifest.size);
    if (!bundle) throw new Error(`Patch ${version} has no download`);
    openPatchBundle(bundle, manifest);
    this.writeFile(patchBundleName(version), bundle);
    this.writeFile(this.manifestName(version), text);
    this.writeState({
      ...this.state, active: version, previous: this.running?.version ?? null, unreadyStarts: 0,
    });
    this.options.info(`Patch ${version} is ready`);
    this.setStatus("ready", version);
  }

  /** Undefined means the file does not exist. A silent connection fails; a slow one does not. */
  private async download(url: string, maximumBytes: number): Promise<Buffer | undefined> {
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const stalled = new Error("The download stopped responding");
    const wait = async <T>(work: Promise<T>): Promise<T> => {
      try {
        return await Promise.race([work, new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(stalled), this.options.stallMs ?? DEFAULT_STALL_MS);
        })]);
      } finally {
        clearTimeout(timer);
      }
    };
    try {
      const response = await wait(this.options.fetch(url, controller.signal));
      if (response.status === 404) return undefined;
      if (!response.ok || !response.body) throw new Error(`Unexpected response ${response.status}`);
      const chunks: Uint8Array[] = [];
      let received = 0;
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await wait(reader.read());
        if (done) return Buffer.concat(chunks);
        received += value.byteLength;
        if (received > maximumBytes) throw new Error("The download is larger than expected");
        chunks.push(value);
      }
    } finally {
      controller.abort();
    }
  }

  private setStatus(phase: PatchPhase, version: string | null = null): void {
    this.current = { phase, version };
    this.options.onStatus(this.current);
  }

  private manifestName(version: string): string {
    return `2dnd-patch-${version}.manifest.json`;
  }

  private readInstalled(version: string): PatchFiles {
    const read = (name: string): Buffer => readFileSync(join(this.options.directory, name));
    const manifest = openPatchManifest(read(this.manifestName(version)).toString("utf8"), this.options.publicKey);
    if (manifest.version !== version || manifest.shell > this.options.shell) {
      throw new Error("The installed patch does not fit this app");
    }
    return openPatchBundle(read(patchBundleName(version)), manifest);
  }

  private dropActive(): void {
    const { active, previous, failed } = this.state;
    if (!active) return;
    this.writeState({ active: previous, previous: null, failed: [...failed, active].slice(-20), unreadyStarts: 0 });
  }

  private readState(): PatchState {
    let text: string;
    try {
      text = readFileSync(join(this.options.directory, STATE_NAME), "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") this.options.error("Cannot read the patch state", error);
      return EMPTY_STATE;
    }
    try {
      const value = JSON.parse(text) as Partial<Record<keyof PatchState, unknown>>;
      return {
        active: readVersion(value.active),
        previous: readVersion(value.previous),
        failed: Array.isArray(value.failed) ? value.failed.filter(isPatchVersion) : [],
        unreadyStarts: Number.isSafeInteger(value.unreadyStarts) ? value.unreadyStarts as number : 0,
      };
    } catch (error) {
      this.options.error("The patch state is damaged and was reset", error);
      return EMPTY_STATE;
    }
  }

  private writeState(state: PatchState): void {
    this.state = state;
    try {
      this.writeFile(STATE_NAME, JSON.stringify(state));
    } catch (error) {
      this.options.error("Cannot save the patch state", error);
    }
  }

  /** Rename last, so a crash never leaves a half-written file under its real name. */
  private writeFile(name: string, content: string | Buffer): void {
    mkdirSync(this.options.directory, { recursive: true });
    const path = join(this.options.directory, name);
    const partial = `${path}.partial`;
    writeFileSync(partial, content, { mode: 0o600 });
    renameSync(partial, path);
  }

  private removeUnused(): void {
    const kept = new Set([STATE_NAME, ...[this.state.active, this.state.previous].flatMap((version) =>
      version ? [patchBundleName(version), this.manifestName(version)] : [])]);
    try {
      for (const name of readdirSync(this.options.directory)) {
        if (name.startsWith("2dnd-patch-") && !kept.has(name)) rmSync(join(this.options.directory, name), { force: true });
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") this.options.error("Cannot remove old patches", error);
    }
  }
}
