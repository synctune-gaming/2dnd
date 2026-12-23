import { createHash, createPublicKey, sign, verify, type KeyObject } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

export const PATCH_APP_ID = "dev.mbianchidev.2dnd";
export const PATCH_MANIFEST_NAME = "2dnd-patch.json";
export const PATCH_ENTRY_FILE = "game.html";
export const MAX_PATCH_MANIFEST_BYTES = 16 * 1024;
export const MAX_PATCH_BUNDLE_BYTES = 64 * 1024 * 1024;
const MAX_PATCH_CONTENT_BYTES = 192 * 1024 * 1024;
const MAX_PATCH_FILES = 2_000;
const RELEASE_VERSION = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const PATCH_FILE_PATH = /^(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/;

export interface PatchManifest {
  readonly app: string;
  readonly version: string;
  /** Lowest native shell contract that can run these files. */
  readonly shell: number;
  readonly size: number;
  readonly sha256: string;
}

export type PatchFiles = ReadonlyMap<string, Buffer>;

export function patchBundleName(version: string): string {
  return `2dnd-patch-${version}.json.gz`;
}

export function isPatchVersion(value: unknown): value is string {
  return typeof value === "string" && RELEASE_VERSION.test(value);
}

/** Only plain x.y.z releases are patched, so numeric order is the whole rule. */
export function comparePatchVersions(left: string, right: string): number {
  const parts = (version: string): number[] => {
    // An unreleased build such as 1.3.0-beta.1 sorts with its release.
    const match = RELEASE_VERSION.exec(version.split(/[-+]/)[0] ?? "");
    if (!match) throw new Error(`Invalid patch version: ${version}`);
    return match.slice(1).map(Number);
  };
  const [a, b] = [parts(left), parts(right)];
  for (let index = 0; index < 3; index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function parsePatchPublicKey(base64: string): KeyObject {
  const key = createPublicKey({ key: Buffer.from(base64, "base64"), format: "der", type: "spki" });
  if (key.asymmetricKeyType !== "ed25519") throw new Error("The patch key must be Ed25519");
  return key;
}

export function createPatchBundle(files: PatchFiles): Buffer {
  const entries = [...files].sort(([left], [right]) => left < right ? -1 : 1)
    .map(([path, bytes]) => [path, bytes.toString("base64")]);
  return gzipSync(JSON.stringify(entries), { level: 9 });
}

export function createSignedPatchManifest(
  version: string, shell: number, bundle: Buffer, privateKey: KeyObject,
): string {
  if (!isPatchVersion(version)) throw new Error(`Only x.y.z releases can be patched, not ${version}`);
  const manifest: PatchManifest = {
    app: PATCH_APP_ID, version, shell, size: bundle.length, sha256: sha256(bundle),
  };
  const payload = JSON.stringify(manifest);
  return `${JSON.stringify({
    payload, signature: sign(null, Buffer.from(payload), privateKey).toString("base64"),
  })}\n`;
}

/** Nothing in the manifest is read before its signature is checked. */
export function openPatchManifest(text: string, publicKey: KeyObject): PatchManifest {
  if (text.length > MAX_PATCH_MANIFEST_BYTES) throw new Error("The patch manifest is too large");
  const envelope = JSON.parse(text) as { payload?: unknown; signature?: unknown } | null;
  if (typeof envelope?.payload !== "string" || typeof envelope.signature !== "string") {
    throw new Error("The patch manifest is malformed");
  }
  if (!verify(null, Buffer.from(envelope.payload), publicKey, Buffer.from(envelope.signature, "base64"))) {
    throw new Error("The patch signature is not valid");
  }
  const manifest = JSON.parse(envelope.payload) as Partial<PatchManifest> | null;
  if (
    manifest?.app !== PATCH_APP_ID
    || !isPatchVersion(manifest.version)
    || !Number.isSafeInteger(manifest.shell) || manifest.shell! < 1
    || !Number.isSafeInteger(manifest.size) || manifest.size! < 1 || manifest.size! > MAX_PATCH_BUNDLE_BYTES
    || typeof manifest.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(manifest.sha256)
  ) {
    throw new Error("The signed patch manifest is not for this game");
  }
  return manifest as PatchManifest;
}

/** The signed digest covers the whole bundle, so it is checked before anything is unpacked. */
export function openPatchBundle(bundle: Buffer, manifest: PatchManifest): PatchFiles {
  if (bundle.length !== manifest.size || sha256(bundle) !== manifest.sha256) {
    throw new Error("The patch file does not match its signed manifest");
  }
  const entries = JSON.parse(
    gunzipSync(bundle, { maxOutputLength: MAX_PATCH_CONTENT_BYTES }).toString("utf8"),
  ) as unknown;
  if (!Array.isArray(entries) || entries.length > MAX_PATCH_FILES) throw new Error("The patch contents are malformed");
  const files = new Map<string, Buffer>();
  for (const entry of entries as unknown[]) {
    const [path, content] = Array.isArray(entry) ? entry as unknown[] : [];
    if (typeof path !== "string" || typeof content !== "string" || !PATCH_FILE_PATH.test(path) || files.has(path)) {
      throw new Error("The patch contains an invalid file");
    }
    files.set(path, Buffer.from(content, "base64"));
  }
  if (!files.has(PATCH_ENTRY_FILE)) throw new Error("The patch has no game entry file");
  return files;
}
