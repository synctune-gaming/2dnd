# Release guide

[Documentation index](README.md) | [Testing](testing.md) |
[Getting started](getting-started.md)

## Current distribution

2D&D is released as a static showcase and browser game through GitHub Pages
from the `synctune-gaming/2dnd` repository:

<https://2dnd.synctune.it/>

The custom domain serves the build from the root `/` base path. The former
`https://mbianchidev.github.io/2dnd/` and `https://2dnd.mbianchi.dev/`
addresses no longer serve the game and are not redirected.

The root URL presents the showcase; **Play in browser** opens `game.html`. The
repository also builds an Electron desktop target for macOS, Windows, and Linux.
Pull requests produce unsigned review artifacts. Matching version tags publish
unsigned desktop packages to GitHub Releases after all release gates pass. The
v1.0.0 release predates that publishing workflow.

## GitHub Pages

`.github/workflows/deploy.yml` runs on pushes to `main`:

1. Check out the repository.
2. Use the Node.js version pinned in [`.nvmrc`](../.nvmrc).
3. Run `npm ci`.
4. Run full Vitest.
5. Read the active Pages URL and base path with `actions/configure-pages`.
6. Run `npm run build` with
   `VITE_BASE_PATH=${{ steps.pages.outputs.base_path }}/`.
7. Upload the multi-page `dist/` containing the showcase and game.
8. Deploy with GitHub Pages.

The workflow does not hardcode a project or root base. GitHub Pages metadata
supplies `/2dnd` for the project site and an empty base path for the custom
domain, so the Vite build receives `/2dnd/` or `/` respectively.
The `pages` concurrency group serializes runs without cancelling an active
build or publication when a newer commit arrives.

Outside Pages deployment, `vite.config.ts` keeps `/` for normal local
development. Playwright checks the `/2dnd/` showcase and opens
`/2dnd/game.html` for Phaser flows; `PLAYWRIGHT_BASE_PATH=/` reproduces the
custom-domain root. Electron builds use Vite's `desktop` mode,
keep the relative `./` base, and open `dist/game.html` directly regardless of
`VITE_BASE_PATH`.

### Custom domain

The Pages site uses the `2dnd.synctune.it` custom domain:

1. The Pages custom domain is set to `2dnd.synctune.it`.
2. DNS publishes `CNAME 2dnd -> synctune-gaming.github.io`.
3. `actions/configure-pages` reports an empty base path, so Vite builds with `/`.
4. GitHub Pages issued the certificate and **Enforce HTTPS** is enabled.

After changing the domain or DNS, rerun the Pages workflow and verify HTTPS,
root-relative asset paths, gameplay startup, and save behavior.

Browser `localStorage` is scoped to an origin. Campaign saves and preferences
created on `https://mbianchidev.github.io/2dnd/` do not transfer to
`https://2dnd.synctune.it/`; there is no redirect from the old origin.

## Desktop artifacts

`.github/workflows/desktop.yml` runs on pull requests and manual dispatch:

1. Install with the Node.js version in `.nvmrc` and run `npm audit`.
2. Generate procedural repository-owned icons.
3. Type-check and build the Electron main/preload process and relative Vite
   renderer.
4. Run the production-like Electron save/fullscreen/relaunch/quit/log smoke test.
5. Build unsigned macOS, Windows, or Linux artifacts.
6. Upload versioned review artifacts for 14 days without publishing them.

macOS public releases require Developer ID signing and notarization. Windows
public releases require Authenticode signing. Keep certificates and credentials
in protected release environments; never commit them or expose them to pull
requests. Linux artifacts remain unsigned unless a future release process adds
documented package signing.

## Tagged desktop releases

`.github/workflows/release.yml` runs only when a `v*` tag is pushed. It rejects
the release unless the tag is exactly `v<package.json version>` and its commit
is contained in `main`.

1. Run `npm ci`, `npm audit`, typecheck, full Vitest, and the production web
   build, after validating the tag.
2. Run the complete Chromium Playwright suite across five single-worker
   `--balanced-shard=N/5` jobs. Every shard must pass before packaging starts.
   Shard plans and results use distinct seven-day evidence artifacts, including
   on failure; a failed shard stops remaining browser work, never permits
   publication.
3. Generate the procedural desktop icons.
4. Build and smoke-test the secure Electron shell on macOS, Windows, and Linux.
5. Package the configured DMG/ZIP, NSIS/portable EXE, and AppImage/tarball
   outputs.
6. Build and sign the game patch for installed desktop copies.
7. Download the matrix and patch artifacts into one release job.
8. Create the matching GitHub release with generated notes and attach every
   desktop package and the patch. A rerun repairs an existing release with `--clobber`.

Sharding reduces the browser critical path, not the test inventory. It adds
four Linux job setups and dependency/browser installs per release. The existing
tag validation, non-cancelling release concurrency, platform matrix and final
publication gate remain unchanged. Do not push a tag or dispatch a deployment
or Steam upload merely to measure workflow performance.

The workflow publishes unsigned packages. Signing and notarization remain a
separate protected release concern; the landing page warns players that their
operating system may challenge these builds. Keep the README, showcase download
help, and [macOS installation instructions](desktop.md#install-and-open-on-macos)
aligned with the packaged `2D-and-D.app` bundle name. The app-scoped quarantine
workaround is only for trusted downloads verified as coming from the official
release page, after copying the app into Applications; never recommend disabling
Gatekeeper globally.

### Game patches

Set the signing key up once, before the first release that should be patchable:

```bash
node hacks/generate-patch-key.mjs
```

It stores the private key as the `PATCH_SIGNING_KEY` repository secret, without
printing it or writing it to disk, and puts the public key in
`electron/patchConfig.ts`. Commit that file. Until then releases still work, but
the game does not look for patches and CI prints a warning. Anyone who can use
the secret can ship code to players, so limit who can change workflows. GitHub
never shows it again; if it is lost, `--replace` makes a new key, and players
must download the game once more.

Before each release:

- Replace the entry in `src/data/patchNotes.ts` with the new version's notes. The
  release command stops if its version differs from the one being released.
- Raise `PATCH_SHELL` in `electron/patchConfig.ts` if the game files need changes
  in `electron/` or a newer Electron.

To withdraw a bad patch, release a higher version. Installed copies never go back
to an older one.

### Release command

After merging the release changes, use a clean `main` checkout that exactly
matches `origin/main`, then run:

```bash
./scripts/release.sh
# Prepare a specific higher version, including minor/major releases:
./scripts/release.sh v1.2.0
./scripts/release.sh --help
```

The shell entry point delegates to `hacks/release.mjs`. It requires Node.js 24+,
Git, configured Git author identity, and authenticated GitHub CLI access to read
Actions and push main/tags. The maintainer must have permission to push the version
commit directly to main; the command never bypasses branch protection.
A dirty/ahead/behind/non-main checkout, mismatched package/lock metadata, existing
target tag/release, or disabled release workflow rejects before the bump.

Without a version argument, the command runs
`npm version patch --no-git-tag-version`. An explicit higher SemVer version
selects that exact version instead, so minor and major releases do not need a
separate manual version commit. Both paths update `package.json`,
`package-lock.json`, and the current-release references in `README.md` and
`AGENTS.md`, stage only those four owned files, and commit with `--no-gpg-sign`.
Unexpected file/index or commit changes stop before a branch push. The command
pushes that exact version commit normally to `origin/main` and verifies the
remote identity before creating an unsigned annotated `v<version>` tag at that
commit.
It then pushes the tag and waits for the new `release.yml` push run bound to that
exact tag and commit. Previous runs and unrelated workflows cannot provide a
passing result. It never merges a PR or opens local desktop windows.

A confirmed failed/cancelled/timed-out release run deletes this invocation's
unchanged remote and local tags and exits nonzero with the workflow URL.
Ownership changes or failed remote deletion are reported as **rollback
incomplete**; the local receipt is retained for investigation. It never
force-pushes or deletes another tag/branch. Monitoring/network uncertainty
retains both tags because CI may still publish; inspect the reported run
instead of treating a failed watcher as failed CI. A GitHub release or uploaded
assets are not deleted automatically.

The version commit and any prepared local version files are **not rolled back**.
An npm, commit, or main-push failure leaves them available for inspection and
never tags an unconfirmed version commit. Reconcile local/remote main before
retrying. After failed CI removes the tags, pass the **current committed version**
explicitly to retry without another npm bump, commit, or main push:

```bash
# If the failed release already bumped main to 1.2.3:
./scripts/release.sh v1.2.3
```

An explicit version must be valid SemVer and greater than the committed version,
or exactly match the current version for a tag-only retry. No argument always
selects a new patch release.

## Steam preparation

PR desktop CI produces public placeholder depot previews without credentials
or partner IDs. `Steam depot preparation` is a main-only manual workflow;
`preview` is the default. Actual upload needs an explicit confirmation, a
protected environment and a dedicated preauthenticated runner provisioned by
a human. It never sets a branch live or publicly releases a game.

Follow [Steam preparation](steam.md) for the canonical unpacked platform
layout, corresponding-source notices, default controller emulation recipe,
disabled Cloud/SDK/achievement declarations, store metadata draft and distinct
upload/store/signing/device/public-release approvals. Mock configuration and
desktop-equivalent tests do not close the real Steam-client or hardware gates.

## Release checklist

1. Confirm all claimed features are merged into current `main`; do not use open
   issue or pull-request behavior in release notes.
2. Check that package/lock versions agree. The release command prepares the
   next patch by default; pass the exact higher version for a major/minor release.
3. Synchronize `README.md`, `docs/`, `AGENTS.md`,
   `.github/copilot-instructions.md`, and relevant skills.
4. Verify Phaser, TypeScript, Vite, Vitest, Playwright, happy-dom, and save-schema
   versions against source and manifests.
5. Run `npm ci`.
6. Run `npm audit` and resolve vulnerabilities.
7. Run `npm run typecheck`.
8. Run full `npm test`.
9. Run full `npm run test:browser`.
10. Run full `npm run test:desktop`.
11. Run `npm run build` and `npm run build:desktop`.
12. Run `npm run package:desktop` on the current host.
13. Run `git diff --check` and verify Markdown links/anchors.
14. Open a pull request and wait for browser, desktop, and both CodeQL analyses.
15. Resolve every failure and review comment before merge.
16. After merge, verify the Pages workflow, showcase, Play action, and deployed
    `game.html`.
17. For a desktop release, run `./scripts/release.sh` from clean, up-to-date
    `main` to bump/commit/push its patch version, tag, and watch the complete
    release. Pass a specific higher version for a minor/major release, or the
    current version explicitly to retry without another version update.
18. Wait for the release workflow and verify every expected desktop package is
    attached to the generated GitHub release.
19. When signing credentials exist, sign/notarize in the protected release
    environment and verify installation before presenting those builds as
    trusted by the operating system.

## Release gates

Pull requests to `main` use `.github/workflows/pr.yml`:

- Node.js from `.nvmrc` and reproducible `npm ci`
- strict TypeScript
- full Vitest
- Playwright Chromium installation
- full Playwright suite
- production build

Pull requests that change only the landing pages (`index.html`, `privacy.html`,
`src/landing.css`, `public/screenshots/`) or Markdown skip these checks, the
desktop artifacts and CodeQL. `.github/workflows/website.yml` type-checks and
builds landing page changes instead.

`.github/workflows/codeql.yml` analyzes GitHub Actions and
JavaScript/TypeScript on other PRs and on every main-push and weekly event.
Only superseded runs of the same PR may be cancelled; main-push and scheduled
scans have unique concurrency groups and retain both language analyses.
The release is not ready while any required PR, browser,
desktop, build, audit, deployment, packaging, signing, or CodeQL check is
unresolved.

## Documentation audit

Before release, verify:

- the active Pages URL and its matching dynamic base path
- badge workflow names and links
- relative Markdown links and heading anchors
- current controls and feature-discovery behavior
- local-storage keys and schema number
- scene names and ownership paths
- supported browser wording
- license metadata
- absence of temporary scripts or generated test artifacts
