# Desktop application

[Documentation index](README.md) | [Getting started](getting-started.md) |
[Release](release.md)

2D&D can run in a secure Electron shell on macOS, Windows, and Linux. The Pages
root is a public showcase, while both the browser Play action and Electron shell
load the same `game.html` Phaser renderer. The v1.0.0 public release predates
tagged desktop publishing; pull requests still produce short-lived
unsigned artifacts for review.

## Install and open on macOS

Use the [official GitHub Releases page](https://github.com/synctune-gaming/2dnd/releases/latest)
to download the macOS **arm64** build for Apple silicon or **x64** for Intel.
Open the DMG or extract the ZIP, then drag `2D-and-D.app` into `/Applications`
before launching. The bundle name comes from `build.executableName` in
`package.json`; the display name is 2D&D.

The builds are unsigned and not notarized, so macOS may block the first launch.
Only proceed if you **trust the download** and have verified it came from the
official release page. Open Terminal and run:

```bash
xattr -dr com.apple.quarantine "/Applications/2D-and-D.app"
```

This removes quarantine recursively from that app bundle only; it does not
verify the app's safety. Reopen `2D-and-D.app` from Applications afterward.
Keep Gatekeeper enabled; do not disable it globally.

## Commands

```bash
npm run dev:desktop       # Vite renderer plus Electron shell
npm run build:desktop     # Type-check and build dist/ + dist-electron/
npm run test:desktop      # Production-like Electron Playwright smoke test
npm run package:desktop   # Unsigned artifacts for the current host
```

Run `npm run test:browser:install` once before desktop tests. The parity flow
uses Playwright Chromium to export a browser campaign and verifies the same
state/metadata through production Electron import controls.

Desktop development binds Vite to a dynamically allocated loopback port.
Production packages load `dist/game.html` from the relative Vite build at the
stable `app://2dnd` origin.

## Security boundary

`electron/main.ts` owns the native process and `electron/preload.cts` exposes
only narrow typed operations: read window/log state, toggle or observe
fullscreen, report bounded renderer failures, read and apply game patches, and
request application quit.

- `contextIsolation` and Chromium sandboxing are enabled.
- Renderer Node.js, worker Node.js, webviews, insecure content, permissions,
  unexpected navigation, popups, and production developer tools are disabled.
- Production renderer requests cannot reach HTTP, HTTPS, WebSocket, or other
  remote origins.
- External navigation is denied in-app. Only repository-owned HTTPS pages,
  `https://github.com/synctune-gaming/2dnd` and `https://2dnd.synctune.it/`,
  are eligible to open in the operating-system browser.
- The custom protocol resolves files only inside packaged `dist/` or a verified
  patch held in memory, with traversal rejection and a restrictive Content Security Policy.
- IPC handlers reject arguments and untrusted renderer senders.
- The renderer can request application quit but cannot terminate arbitrary
  processes or invoke generic native commands.

Do not expose filesystem, process, shell, command execution, arbitrary URL, or
generic IPC APIs through preload.

## Patches

The browser game is always current: a page load gets the latest deployment.
Steam updates its own copy. The downloaded desktop game patches itself:

1. At startup, and every four hours, the main process asks the latest GitHub
   release for `2dnd-patch.json`.
2. The manifest must carry a valid Ed25519 signature from the key in
   `electron/patchConfig.ts`, name this game, and be newer than what is running.
3. The bundle (about 1.5 MB, only the game's own files) downloads in the
   background. Its size and signed SHA-256 are checked before it is unpacked.
4. It runs from the next start, or at once with **Update Now** on the title
   screen's **What's New** page. Saves are untouched.

The app never modifies its installed files, so this works for unsigned macOS,
portable Windows and Linux builds. Patches live in `patches/` under the user data
folder and are verified again on every start. A patch that breaks before the title
screen is dropped for the previous good version and is not downloaded again. A
newer installer always wins over an older patch.

Patches cannot replace Electron, the main process or the preload. When a release
needs those, raise `PATCH_SHELL` in `electron/patchConfig.ts`; older installs then
ask the player to download the full version. Versions up to 1.2.0 have no patcher,
so their players must download once more.

Downloads use a separate session limited to this repository's releases and
GitHub's file hosts. They send no game data, but GitHub sees the player's IP
address like any other download. Patches stay off in development, in Steam builds
(`distribution: steam` in the packaged metadata) and while no key is set.

## Persistence

The desktop shell uses the same schema-v29 autosave, manual-slot, staging, and
backup `localStorage` documents as the web game. The stable `app://2dnd` origin
keeps them available across launches and upgrades:

| Platform | Electron user-data root |
| --- | --- |
| macOS | `~/Library/Application Support/2D&D` |
| Windows | `%APPDATA%\2D&D` |
| Linux | `$XDG_CONFIG_HOME/2D&D`, normally `~/.config/2D&D` |

Chromium stores the documents beneath that root. Browser and desktop origins
remain isolated; they do not silently copy or merge saves.
Slot import/export uses validated JSON through renderer browser APIs; preload
does not expose filesystem access.

Optional tavern/festival sessions use those same renderer-owned documents and
recovery rules. Electron activity tests exercise keyboard, emulated touch, and
standard-gamepad play, pending/result reload, and once-only rewards without
adding IPC or relaxing the production sandbox.

## Diagnostic logs

Electron writes lifecycle, startup, renderer/preload failure, blocked
navigation, process-crash, and quit diagnostics to:

| Platform | Active log |
| --- | --- |
| macOS | `~/Library/Application Support/2D&D/logs/2dnd.log` |
| Windows | `%APPDATA%\2D&D\logs\2dnd.log` |
| Linux | `$XDG_CONFIG_HOME/2D&D/logs/2dnd.log`, normally `~/.config/2D&D/logs/2dnd.log` |

The active log rotates at 1 MiB to `2dnd.previous.log`; only one previous file
is retained. Entries are timestamped, single-line, and written with
owner-restricted permissions where the operating system supports them. The
logger records diagnostics, not campaign save contents. Main-process messages
are also mirrored to the terminal during `npm run dev:desktop`.

## Exit behavior

The in-game Esc menu exposes **Save & Return to Title**. It completes the
existing autosave before the guarded scene transition to the title. Packaged
desktop builds then expose **Quit Desktop** on the title screen; `Q` is its
keyboard shortcut. Browser builds do not display an application-quit action.

## Packaging

`electron-builder` reads the `build` configuration in `package.json`.
`npm run generate:desktop-icons` creates repository-owned PNG, ICO, ICNS, and
Linux icons from procedural pixel art without external assets.
The generator is their authoritative source. PNG/ICO/ICNS outputs are ignored
build products, generated automatically by both packaging entries before the
source notice and signing. Compression bytes can vary by Node/zlib version
without changing the pixels; regenerating them must not dirty reviewed source.

Pinned `allowScripts` entries approve only Electron's requested `fsevents`
versions and the reviewed `electron-winstaller` setup script. `.npmrc` omits
the unused Squirrel peer from installation, while exact ASAR, URI, and
glob/minimatch/brace-expansion/tar/rimraf overrides pin reviewed transitive releases.

Scoped glob 15.0.20 and minimatch 11.0.31 overrides address
GHSA-3g3m-2fjr-6pw4, GHSA-g3hv-75wg-m249, GHSA-qxr8-q827-836c,
GHSA-cf2h-pxjq-68xw, GHSA-p9q2-3w37-w9wr, GHSA-c2rc-mfgr-7g6v,
GHSA-hp5p-9wvv-f553, GHSA-ph72-6qx5-m2gq and GHSA-w4g8-mp59-hhc3 without
downgrading the builder. The last two have no patched glob 14 release. Glob 15
drops the streaming API, which neither ASAR nor rimraf uses. A scoped tar 8.2.3
override replaces the vulnerable tar 7.5.22+ line (GHSA-25mm-r35j-6hgm) used
by the builder and node-gyp, since no patched 7.x release exists, and includes
the 8.x fixes for GHSA-q6pp-gp3x-fc7h and GHSA-4fq2-59rh-c7cw.
A rimraf 6.1.4 override under `temp` removes the lockfile's last glob 7 copy
(GHSA-c6wh-w8c3-cv3g), which has no patched 7.x release. It is reachable only
through the omitted Squirrel peer. `temp` keeps working for the synchronous
exit cleanup that `electron-winstaller` uses, but its asynchronous `cleanup()`
does not support rimraf 6; recheck this before enabling a Squirrel target.
Other legacy minimatch consumers retain their existing APIs. Keep the brace-expansion 5.1.6 pin
for the modern matcher and verify ASAR/archive behavior in the platform matrix.

The `@electron/get` 5.1.0 override shares Electron's native fetch-based
downloader with the builder on the selected Node.js toolchain, removing the
legacy `got` / `http-cache-semantics` chain affected by GHSA-ch52-4w7c-c8xp. Keep this override
until the builder adopts the fetch-based downloader directly; do not
disable the audit or downgrade the builder. Keep these policies version-pinned
and rerun `npm install-scripts ls`, `npm audit`, and the complete platform matrix
after dependency changes.

| Platform | Unsigned outputs |
| --- | --- |
| macOS | x64/arm64 DMG and ZIP |
| Windows | x64 NSIS installer and portable executable |
| Linux | x64 AppImage and tarball |

`.github/workflows/desktop.yml` builds and smoke-tests each platform before
uploading versioned review artifacts. `.github/workflows/release.yml` repeats
the release gate for a `v*` tag that matches `package.json`, builds every
platform, and attaches the unsigned packages to a generated GitHub release.
macOS and Windows builds remain unsigned until protected signing credentials
are configured; operating systems may warn before opening them. Apple Developer
ID/notarization and Authenticode credentials must stay in a protected release
environment, never in source or pull-request workflows.

Desktop packages now contain only the game entry, compiled shell and runtime:
the showcase/screenshots and source maps are excluded. AGPL,
Phaser/EventEmitter3 and Electron/Chromium notices accompany the package.

Steam review CI also creates inspected unpacked Windows x64, macOS universal
and native Linux x64 depot previews. These are not installers, signed releases
or a Steam/Deck certification. See [Steam preparation](steam.md) for launch
paths, licenses/source receipts, protected upload prerequisites and manual
client/hardware gates. Steam SDK, achievements and Cloud remain disabled;
preload, `app://2dnd` and renderer-owned local storage are unchanged.

The native packaging matrix also exercises offline same-version replacement
and reinstall from copied depot directories with an unchanged isolated
user-data profile. It verifies exact independent slot/preferences bytes and
staging recovery. This is not a Steam client installer or cross-version
rollback test; public update/reinstall claims still require the human checklist.

Desktop builds never show mobile movement/action rails, even when a migrated
preference says Touch On. Keyboard movement uses WASD; a focused name, slot label
or search field accepts normal typing without moving the hero or navigating the
game. Mobile visibility/handedness settings stay in browser/mobile presentation.
Direct canvas pointer/touch input and standard gamepads remain supported.

The shared renderer text-entry dialog includes a controller keyboard only while
using a gamepad. Face-position icons replace cardinal words: `◉←` edits the hero
name/deletes, `◉↓` types, Menu submits and `◉→` cancels; arrows select keys.
Physical typing or selecting the text field hides this keyboard without losing
the first character. The right-stick cursor can
also activate the native fullscreen button. No native Steam keyboard or
filesystem API is exposed.
