import { createPrivateKey } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { PATCH_PUBLIC_KEY, PATCH_SHELL } from "../electron/patchConfig.ts";
import {
  PATCH_MANIFEST_NAME, createPatchBundle, createSignedPatchManifest, isPatchVersion,
  openPatchBundle, openPatchManifest, parsePatchPublicKey, patchBundleName,
} from "../electron/patchFormat.ts";
import { PATCH_NOTES } from "../src/data/patchNotes.ts";

const root = fileURLToPath(new URL("../", import.meta.url));

/** The same files electron-builder packages from dist/. */
async function readGameFiles(directory) {
  const files = new Map();
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.endsWith(".map")) continue;
    const path = join(entry.parentPath, entry.name);
    const name = relative(directory, path).split(sep).join("/");
    if (!name.startsWith("screenshots/")) files.set(name, await readFile(path));
  }
  return files;
}

async function main() {
  const { values } = parseArgs({ options: { output: { type: "string" } } });
  if (!values.output) throw new Error("Usage: node hacks/build-patch.mjs --output DIRECTORY");
  const { version } = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  if (!PATCH_PUBLIC_KEY) {
    process.stdout.write("::warning::No patch key is set, so this release cannot patch installed games. See docs/release.md.\n");
    return;
  }
  if (!isPatchVersion(version)) {
    process.stdout.write(`${version} is a prerelease; players only get patches for full releases.\n`);
    return;
  }
  if (PATCH_NOTES.version !== version) {
    throw new Error(`src/data/patchNotes.ts describes ${PATCH_NOTES.version}, not ${version}`);
  }
  const signingKey = process.env.PATCH_SIGNING_KEY;
  if (!signingKey) throw new Error("PATCH_SIGNING_KEY is missing, but the game expects signed patches");
  const bundle = createPatchBundle(await readGameFiles(join(root, "dist")));
  const manifest = createSignedPatchManifest(version, PATCH_SHELL, bundle, createPrivateKey(signingKey));
  // Check with the key players have, so a wrong secret fails here and not on their machines.
  openPatchBundle(bundle, openPatchManifest(manifest, parsePatchPublicKey(PATCH_PUBLIC_KEY)));
  const output = resolve(values.output);
  await mkdir(output, { recursive: true });
  await writeFile(join(output, patchBundleName(version)), bundle);
  await writeFile(join(output, PATCH_MANIFEST_NAME), manifest);
  process.stdout.write(`Built patch ${version} (${(bundle.length / 1e6).toFixed(1)} MB).\n`);
}

main().catch((error) => {
  process.stderr.write(`[patch] ${error.message}\n`);
  process.exitCode = 1;
});
