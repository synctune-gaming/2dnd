import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  net,
  protocol,
  session,
  shell,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type WebContents,
} from "electron";
import { readFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { DESKTOP_CHANNELS } from "./channels.cjs";
import type {
  DesktopPlatform,
  DesktopState,
  PatchStatus,
} from "./contracts.js";
import { PATCH_PUBLIC_KEY, PATCH_RELEASES_URL, PATCH_SHELL } from "./patchConfig.js";
import { parsePatchPublicKey } from "./patchFormat.js";
import { PatchManager } from "./patches.js";
import {
  createContentSecurityPolicy,
  DESKTOP_APP_HOST,
  DESKTOP_APP_SCHEME,
  DESKTOP_APP_URL,
  hasNoIpcArguments,
  isAllowedDevelopmentUrl,
  isAllowedExternalUrl,
  isAllowedPatchUrl,
  getAssetContentType,
  isAllowedRendererNavigation,
  isAllowedRendererResource,
  resolveAppAssetPath,
} from "./security.js";
import { createDesktopWindowOptions } from "./windowOptions.js";
import {
  createDesktopLogger,
  type DesktopLogger,
} from "./logger.js";
import {
  isWindowFullscreen,
  setWindowFullscreen,
} from "./fullscreen.js";

const PRODUCT_NAME = "2D&D";
const REMOTE_REQUEST_FILTER = {
  urls: [
    "http://*/*",
    "https://*/*",
    "ws://*/*",
    "wss://*/*",
  ],
};
const MAX_RENDERER_ERROR_LENGTH = 4_096;
const PATCH_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1_000;

let mainWindow: BrowserWindow | null = null;
let desktopLogger: DesktopLogger | null = null;
let patches: PatchManager | null = null;
/** True until the new page commits, so late signals from the old page are not blamed on the new files. */
let switchingGame = false;
let gameSwitches = 0;
let unpatchedPhase: "off" | "store" = "off";

function formatError(error: unknown): string {
  if (error instanceof Error) return error.stack ?? error.message;
  return String(error);
}

function reportDesktopError(context: string, error: unknown): void {
  const message = `${context}: ${formatError(error)}`;
  desktopLogger?.error(message);
  process.stderr.write(`[desktop] ${message}\n`);
}

function reportDesktopInfo(message: string): void {
  desktopLogger?.info(message);
  process.stdout.write(`[desktop] ${message}\n`);
}

function configureDesktopLogger(): void {
  try {
    desktopLogger = createDesktopLogger(
      join(app.getPath("userData"), "logs"),
    );
  } catch (error) {
    reportDesktopError("Failed to initialize persistent logging", error);
  }
}

function readDevelopmentUrl(): string | undefined {
  const candidate = process.env["ELECTRON_RENDERER_URL"];
  if (!candidate) return undefined;
  if (!isAllowedDevelopmentUrl(candidate)) {
    throw new Error(
      "ELECTRON_RENDERER_URL must be a loopback HTTP URL with an explicit port",
    );
  }
  return candidate;
}

function configureTestUserData(): void {
  const candidate = process.env["ELECTRON_USER_DATA_DIR"];
  if (!candidate) return;
  if (process.env["ELECTRON_TEST_MODE"] !== "1" || !isAbsolute(candidate)) {
    throw new Error(
      "ELECTRON_USER_DATA_DIR is available only in test mode and must be absolute",
    );
  }
  app.setPath("userData", resolve(candidate));
}

interface PatchSource {
  readonly publicKey: string;
  readonly releasesUrl: string;
}

/** Tests serve their own releases from loopback; test mode never contacts the real ones. */
function readPatchSource(): PatchSource | null {
  if (process.env["ELECTRON_TEST_MODE"] !== "1") {
    return PATCH_PUBLIC_KEY ? { publicKey: PATCH_PUBLIC_KEY, releasesUrl: PATCH_RELEASES_URL } : null;
  }
  const releasesUrl = process.env["ELECTRON_PATCH_RELEASES_URL"];
  const publicKey = process.env["ELECTRON_PATCH_PUBLIC_KEY"];
  if (!releasesUrl || !publicKey) return null;
  if (!isAllowedDevelopmentUrl(releasesUrl)) throw new Error("ELECTRON_PATCH_RELEASES_URL must be a loopback URL");
  return { publicKey, releasesUrl };
}

function isStoreBuild(): boolean {
  const manifest = JSON.parse(readFileSync(join(app.getAppPath(), "package.json"), "utf8")) as { distribution?: unknown };
  return manifest.distribution === "steam";
}

function configurePatches(developmentUrl: string | undefined): void {
  try {
    if (isStoreBuild()) {
      unpatchedPhase = "store";
      return;
    }
    const source = developmentUrl ? null : readPatchSource();
    if (!source) return;
    // The game's own session blocks every remote request, so downloads get a separate one.
    const downloads = session.fromPartition("2dnd-patches");
    downloads.webRequest.onBeforeRequest((details, callback) => {
      callback({ cancel: !isAllowedPatchUrl(details.url, source.releasesUrl) });
    });
    const manager = new PatchManager({
      directory: join(app.getPath("userData"), "patches"),
      bundledVersion: app.getVersion(),
      shell: PATCH_SHELL,
      publicKey: parsePatchPublicKey(source.publicKey),
      releasesUrl: source.releasesUrl,
      fetch: (url, signal) => downloads.fetch(url, { signal, cache: "no-store", credentials: "omit" }),
      info: reportDesktopInfo,
      error: reportDesktopError,
      onStatus: sendPatchStatus,
    });
    manager.start();
    patches = manager;
  } catch (error) {
    reportDesktopError("Patches are unavailable", error);
  }
}

function getPatchStatus(): PatchStatus {
  return patches?.status ?? { phase: unpatchedPhase, version: null };
}

function sendPatchStatus(status: PatchStatus): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(DESKTOP_CHANNELS.patchStatusChanged, status);
  }
}

function loadGame(window: BrowserWindow): void {
  switchingGame = true;
  gameSwitches += 1;
  window.loadURL(DESKTOP_APP_URL)
    .catch((error: unknown) => reportDesktopError("Failed to load the game", error))
    .finally(() => { switchingGame = false; });
}

/** A patch that breaks before the title screen is replaced at once, not left as a blank window. */
function recoverFromBrokenPatch(): void {
  if (!switchingGame && patches?.recoverFromFailure() && mainWindow && !mainWindow.isDestroyed()) loadGame(mainWindow);
}

function handleRendererSignal(channel: string, act: (window: BrowserWindow) => void): void {
  ipcMain.on(channel, (event: IpcMainEvent, ...args: unknown[]): void => {
    try {
      if (!hasNoIpcArguments(args)) throw new Error(`${channel} does not accept arguments`);
      act(assertTrustedSender(event));
    } catch (error) {
      reportDesktopError(`Rejected ${channel}`, error);
    }
  });
}

function getDesktopPlatform(): DesktopPlatform {
  if (process.platform === "darwin") return "macos";
  if (process.platform === "win32") return "windows";
  if (process.platform === "linux") return "linux";
  return "other";
}

function assertTrustedSender(
  event: IpcMainEvent | IpcMainInvokeEvent,
): BrowserWindow {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window || window !== mainWindow) {
    throw new Error("Rejected desktop IPC from an untrusted renderer");
  }
  return window;
}

function registerIpcHandlers(): void {
  ipcMain.handle(
    DESKTOP_CHANNELS.getState,
    (event: IpcMainInvokeEvent, ...args: unknown[]): DesktopState => {
      if (!hasNoIpcArguments(args)) {
        throw new Error("desktop:get-state does not accept arguments");
      }
      const window = assertTrustedSender(event);
      return {
        appVersion: app.getVersion(),
        isFullscreen: isWindowFullscreen(window),
        logPath: desktopLogger?.filePath ?? "",
        platform: getDesktopPlatform(),
      };
    },
  );
  ipcMain.handle(
    DESKTOP_CHANNELS.toggleFullscreen,
    (event: IpcMainInvokeEvent, ...args: unknown[]): boolean => {
      if (!hasNoIpcArguments(args)) {
        throw new Error("desktop:toggle-fullscreen does not accept arguments");
      }
      const window = assertTrustedSender(event);
      const nextFullscreen = !isWindowFullscreen(window);
      setWindowFullscreen(window, nextFullscreen);
      sendFullscreenState(window);
      return nextFullscreen;
    },
  );
  ipcMain.handle(
    DESKTOP_CHANNELS.getPatchStatus,
    (event: IpcMainInvokeEvent, ...args: unknown[]): PatchStatus => {
      if (!hasNoIpcArguments(args)) {
        throw new Error("desktop:get-patch-status does not accept arguments");
      }
      assertTrustedSender(event);
      return getPatchStatus();
    },
  );
  handleRendererSignal(DESKTOP_CHANNELS.checkForPatch, () => { void patches?.check(); });
  handleRendererSignal(DESKTOP_CHANNELS.applyPatch, (window) => {
    if (patches?.status.phase !== "ready") throw new Error("No patch is ready");
    patches.start();
    loadGame(window);
  });
  handleRendererSignal(DESKTOP_CHANNELS.reportReady, () => {
    if (!switchingGame) patches?.markReady();
  });
  handleRendererSignal(DESKTOP_CHANNELS.quitApp, () => {
    reportDesktopInfo("Quit requested by renderer");
    app.quit();
  });
  ipcMain.on(
    DESKTOP_CHANNELS.reportError,
    (event: IpcMainEvent, ...args: unknown[]): void => {
      try {
        assertTrustedSender(event);
        if (
          args.length !== 1
          || typeof args[0] !== "string"
          || args[0].length === 0
          || args[0].length > MAX_RENDERER_ERROR_LENGTH
        ) {
          throw new Error("desktop:report-error requires one bounded string");
        }
        reportDesktopError("Renderer error", args[0]);
        recoverFromBrokenPatch();
      } catch (error) {
        reportDesktopError("Rejected renderer error report", error);
      }
    },
  );
}

function sendFullscreenState(window: BrowserWindow): void {
  if (!window.isDestroyed()) {
    window.webContents.send(
      DESKTOP_CHANNELS.fullscreenChanged,
      isWindowFullscreen(window),
    );
  }
}

async function openAllowedExternalUrl(value: string): Promise<void> {
  if (!isAllowedExternalUrl(value)) {
    reportDesktopError("Blocked external URL", value);
    return;
  }
  try {
    await shell.openExternal(value);
  } catch (error) {
    reportDesktopError("Failed to open external URL", error);
  }
}

function secureWebContents(
  contents: WebContents,
  rendererUrl: string,
  isDevelopment: boolean,
): void {
  contents.setWindowOpenHandler(({ url }) => {
    void openAllowedExternalUrl(url);
    return { action: "deny" };
  });
  contents.on("will-navigate", (event, url) => {
    if (isAllowedRendererNavigation(url, rendererUrl)) return;
    event.preventDefault();
    void openAllowedExternalUrl(url);
  });
  contents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });
  contents.on("before-input-event", (event, input) => {
    if (
      !isDevelopment
      && input.type === "keyDown"
      && (
        input.key === "F12"
        || (
          input.control
          && input.shift
          && input.key.toLocaleLowerCase() === "i"
        )
      )
    ) {
      event.preventDefault();
    }
  });
}

function configureDefaultSession(
  developmentUrl: string | undefined,
): void {
  const defaultSession = session.defaultSession;
  defaultSession.setPermissionCheckHandler(() => false);
  defaultSession.setPermissionRequestHandler(
    (_webContents, _permission, callback) => callback(false),
  );
  defaultSession.webRequest.onBeforeRequest(
    REMOTE_REQUEST_FILTER,
    (details, callback) => {
      callback({
        cancel: !isAllowedRendererResource(details.url, developmentUrl),
      });
    },
  );
  defaultSession.webRequest.onHeadersReceived((details, callback) => {
    if (!details.url.startsWith(`${DESKTOP_APP_SCHEME}://`)) {
      callback({ responseHeaders: details.responseHeaders });
      return;
    }
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [createContentSecurityPolicy()],
      },
    });
  });
}

async function registerAppProtocol(): Promise<void> {
  const rendererRoot = join(app.getAppPath(), "dist");
  await protocol.handle(DESKTOP_APP_SCHEME, async (request) => {
    const assetPath = resolveAppAssetPath(request.url, rendererRoot);
    if (!assetPath || request.method !== "GET") {
      return new Response("Not found", { status: 404 });
    }
    const patched = patches?.files;
    if (patched) {
      const path = relative(rendererRoot, assetPath).split(sep).join("/");
      const content = patched.get(path);
      if (!content) return new Response("Not found", { status: 404 });
      return new Response(new Uint8Array(content), { headers: { "Content-Type": getAssetContentType(path) } });
    }
    try {
      return await net.fetch(pathToFileURL(assetPath).toString());
    } catch (error) {
      reportDesktopError(`Failed to load ${request.url}`, error);
      return new Response("Not found", { status: 404 });
    }
  });
}

async function createMainWindow(
  developmentUrl: string | undefined,
): Promise<void> {
  const isDevelopment = developmentUrl !== undefined;
  const preloadPath = join(import.meta.dirname, "preload.cjs");
  const window = new BrowserWindow(
    createDesktopWindowOptions(preloadPath, isDevelopment),
  );
  mainWindow = window;
  const rendererUrl = developmentUrl ?? DESKTOP_APP_URL;
  reportDesktopInfo(`Creating renderer window for ${rendererUrl}`);
  secureWebContents(window.webContents, rendererUrl, isDevelopment);

  window.on("enter-full-screen", () => sendFullscreenState(window));
  window.on("leave-full-screen", () => sendFullscreenState(window));
  window.on("unresponsive", () => {
    reportDesktopError("Renderer became unresponsive", rendererUrl);
  });
  window.on("closed", () => {
    reportDesktopInfo("Renderer window closed");
    if (mainWindow === window) mainWindow = null;
  });
  window.webContents.on("preload-error", (_event, preloadPath, error) => {
    reportDesktopError(`Preload failed (${preloadPath})`, error);
  });
  // A broken patch cannot report its own errors, so the shell watches for them.
  window.webContents.on("console-message", ({ level, message }) => {
    if (level === "error" && message.startsWith("Uncaught")) recoverFromBrokenPatch();
  });
  window.webContents.on("did-navigate", () => { switchingGame = false; });
  window.webContents.on(
    "render-process-gone",
    (_event, details) => {
      reportDesktopError(`Renderer process exited (${details.reason})`, `exitCode=${details.exitCode}`);
      recoverFromBrokenPatch();
    },
  );
  window.webContents.on(
    "did-fail-load",
    (_event, errorCode, errorDescription, validatedUrl) => {
      reportDesktopError(
        `Failed to load renderer ${validatedUrl}`,
        `${errorCode}: ${errorDescription}`,
      );
    },
  );
  window.once("ready-to-show", () => {
    reportDesktopInfo("Renderer ready");
    window.show();
  });
  const switchesBefore = gameSwitches;
  await window.loadURL(rendererUrl).catch((error: unknown) => {
    // Falling back from a broken patch interrupts this first load on purpose.
    if (gameSwitches === switchesBefore) throw error;
  });
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: DESKTOP_APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: false,
      stream: true,
    },
  },
]);

app.setName(PRODUCT_NAME);
configureTestUserData();
configureDesktopLogger();
reportDesktopInfo(
  `Application starting version=${app.getVersion()} platform=${process.platform} arch=${process.arch}`,
);

process.on("uncaughtException", (error) => {
  reportDesktopError("Uncaught main-process error", error);
});
process.on("unhandledRejection", (error) => {
  reportDesktopError("Unhandled main-process rejection", error);
});
app.on("child-process-gone", (_event, details) => {
  reportDesktopError(
    `Child process exited (${details.type}/${details.reason})`,
    `exitCode=${details.exitCode}`,
  );
});

app.whenReady()
  .then(async () => {
    const developmentUrl = readDevelopmentUrl();
    Menu.setApplicationMenu(null);
    configureDefaultSession(developmentUrl);
    registerIpcHandlers();
    configurePatches(developmentUrl);
    await registerAppProtocol();
    await createMainWindow(developmentUrl);
    if (patches) {
      void patches.check();
      setInterval(() => { void patches?.check(); }, PATCH_CHECK_INTERVAL_MS);
    }
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        void createMainWindow(developmentUrl).catch((error: unknown) => {
          reportDesktopError("Failed to recreate window", error);
        });
      }
    });
  })
  .catch((error: unknown) => {
    reportDesktopError("Desktop startup failed", error);
    app.exit(1);
  });

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
app.on("before-quit", () => {
  reportDesktopInfo("Application will quit");
});
