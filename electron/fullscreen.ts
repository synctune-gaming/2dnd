import type { BrowserWindow } from "electron";

type FullscreenWindow = Pick<
  BrowserWindow,
  | "isFullScreen"
  | "isSimpleFullScreen"
  | "setFullScreen"
  | "setSimpleFullScreen"
  | "focus"
> & { readonly webContents: Pick<BrowserWindow["webContents"], "focus"> };

export function isWindowFullscreen(
  window: FullscreenWindow,
  platform: NodeJS.Platform = process.platform,
): boolean {
  return window.isFullScreen()
    || (platform === "darwin" && window.isSimpleFullScreen());
}

export function setWindowFullscreen(
  window: FullscreenWindow,
  fullscreen: boolean,
  platform: NodeJS.Platform = process.platform,
): void {
  if (platform !== "darwin") {
    window.setFullScreen(fullscreen);
    return;
  }
  if (fullscreen) {
    window.setSimpleFullScreen(true);
  } else {
    if (window.isFullScreen()) window.setFullScreen(false);
    if (window.isSimpleFullScreen()) window.setSimpleFullScreen(false);
  }
  // Simple fullscreen swaps the title bar style, and macOS then takes the keyboard away from the page.
  window.focus();
  window.webContents.focus();
}
