import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import manifest from "../package.json";
import { PATCH_NOTES } from "../src/data/patchNotes";
import type { PatchStatus } from "../electron/contracts";
import {
  comparePatchVersions, createPatchBundle, createSignedPatchManifest, openPatchBundle, openPatchManifest, patchBundleName,
} from "../electron/patchFormat";
import { PatchManager } from "../electron/patches";
import { isAllowedPatchUrl } from "../electron/security";

const RELEASES = "https://example.test/releases";
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const stranger = generateKeyPairSync("ed25519").privateKey;
const gameFiles = (label: string) => new Map([["game.html", Buffer.from(label)], ["assets/game-mock.js", Buffer.from("export {};")]]);

let directory: string;
let releases: Map<string, Buffer | string>;
let requests: string[];
let statuses: PatchStatus[];

function publish(version: string, { shell = 1, key = privateKey } = {}): void {
  const bundle = createPatchBundle(gameFiles(`game ${version}`));
  releases.set(`${RELEASES}/latest/download/2dnd-patch.json`, createSignedPatchManifest(version, shell, bundle, key));
  releases.set(`${RELEASES}/download/v${version}/${patchBundleName(version)}`, bundle);
}

function createManager(options: { bundledVersion?: string; fetch?: (url: string) => Promise<Response>; stallMs?: number } = {}): PatchManager {
  const manager = new PatchManager({
    directory, bundledVersion: "1.3.0", shell: 1, publicKey, releasesUrl: RELEASES,
    info: () => {}, error: () => {}, onStatus: (status) => statuses.push(status),
    fetch: async (url) => {
      requests.push(url);
      const body = releases.get(url);
      return body === undefined ? new Response(null, { status: 404 }) : new Response(new Uint8Array(Buffer.from(body)));
    },
    ...options,
  });
  manager.start();
  return manager;
}

const running = (manager: PatchManager): string => manager.files?.get("game.html")?.toString() ?? "installed";

async function install(version: string): Promise<PatchManager> {
  publish(version);
  const manager = createManager();
  manager.markReady();
  await manager.check();
  expect(manager.status).toEqual({ phase: "ready", version });
  return manager;
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "2dnd-patches-"));
  releases = new Map();
  requests = [];
  statuses = [];
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

describe("game patches", () => {
  it("downloads a newer patch in the background and runs it from the next start", async () => {
    const manager = await install("1.3.1");
    expect(statuses.map(({ phase }) => phase)).toEqual(["idle", "checking", "downloading", "ready"]);
    expect(running(manager)).toBe("installed");
    const next = createManager();
    expect(running(next)).toBe("game 1.3.1");
    next.markReady();
    await next.check();
    expect(next.status.phase).toBe("current");
  });

  it("switches at once when the player asks for it", async () => {
    const manager = await install("1.3.1");
    manager.start();
    expect(running(manager)).toBe("game 1.3.1");
  });

  it.each(["1.3.0", "1.2.9"])("never installs %s over 1.3.0", async (version) => {
    publish(version);
    const manager = createManager();
    await manager.check();
    expect(manager.status.phase).toBe("current");
    expect(requests).toHaveLength(1);
  });

  it("treats a release without a patch as up to date, and a server error as an error", async () => {
    const manager = createManager();
    await manager.check();
    expect(manager.status.phase).toBe("current");
    const broken = createManager({ fetch: async () => new Response(null, { status: 503 }) });
    await broken.check();
    expect(broken.status.phase).toBe("error");
  });

  it("asks for a full download when the patch needs a newer app", async () => {
    publish("2.0.0", { shell: 2 });
    const manager = createManager();
    await manager.check();
    expect(manager.status).toEqual({ phase: "installer", version: "2.0.0" });
    expect(requests).toHaveLength(1);
  });

  it("rejects a patch signed by someone else before downloading it", async () => {
    publish("1.3.1", { key: stranger });
    const manager = createManager();
    await manager.check();
    expect(manager.status.phase).toBe("error");
    expect(requests).toHaveLength(1);
    expect(running(createManager())).toBe("installed");
  });

  it("rejects changed or oversized downloads and leaves the game alone", async () => {
    publish("1.3.1");
    const url = `${RELEASES}/download/v1.3.1/${patchBundleName("1.3.1")}`;
    const original = releases.get(url) as Buffer;
    const changed = Buffer.from(original);
    changed[changed.length - 1]! ^= 1;
    for (const body of [changed, original.subarray(1), Buffer.concat([original, Buffer.from("x")])]) {
      releases.set(url, body);
      const manager = createManager();
      await manager.check();
      expect(manager.status.phase).toBe("error");
      expect(running(createManager())).toBe("installed");
    }
  });

  it("checks installed patches again and falls back when one was changed on disk", async () => {
    await install("1.3.1");
    writeFileSync(join(directory, patchBundleName("1.3.1")), "tampered");
    expect(running(createManager())).toBe("installed");
  });

  it("goes back to the previous patch when a new one breaks, and does not fetch it again", async () => {
    await install("1.3.1");
    const older = createManager();
    older.markReady();
    publish("1.3.2");
    await older.check();
    const broken = createManager();
    expect(running(broken)).toBe("game 1.3.2");
    expect(broken.recoverFromFailure()).toBe(true);
    expect(running(broken)).toBe("game 1.3.1");
    broken.markReady();
    expect(broken.recoverFromFailure()).toBe(false);
    await broken.check();
    expect(broken.status.phase).toBe("current");
    expect(running(createManager())).toBe("game 1.3.1");
  });

  it("drops a patch that never reaches the title screen twice in a row", async () => {
    await install("1.3.1");
    expect(running(createManager())).toBe("game 1.3.1");
    expect(running(createManager())).toBe("game 1.3.1");
    expect(running(createManager())).toBe("installed");
  });

  it("prefers a newer installer and removes the old patch", async () => {
    await install("1.3.1");
    expect(running(createManager({ bundledVersion: "1.4.0" }))).toBe("installed");
    expect(readdirSync(directory)).toEqual(["state.json"]);
  });

  it("recovers from a damaged state file", async () => {
    await install("1.3.1");
    writeFileSync(join(directory, "state.json"), "{");
    expect(running(createManager())).toBe("installed");
    expect(JSON.parse(readFileSync(join(directory, "state.json"), "utf8"))).toMatchObject({ active: null, failed: [] });
  });

  it("gives up on a silent connection but not on a slow one", async () => {
    const silent = createManager({ stallMs: 20, fetch: () => new Promise(() => {}) });
    await silent.check();
    expect(silent.status.phase).toBe("error");

    publish("1.3.1");
    const slow = createManager({
      stallMs: 200,
      fetch: async (url) => {
        const bytes = Buffer.from(releases.get(url)!);
        const step = Math.ceil(bytes.length / 6);
        let offset = 0;
        return new Response(new ReadableStream({
          async pull(controller) {
            await new Promise((resolve) => setTimeout(resolve, 45));
            if (offset >= bytes.length) return controller.close();
            controller.enqueue(new Uint8Array(bytes.subarray(offset, offset += step)));
          },
        }));
      },
    });
    await slow.check();
    expect(slow.status.phase).toBe("ready");
  });

  it("runs one check at a time", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 404 }));
    const manager = createManager({ fetch });
    await Promise.all([manager.check(), manager.check()]);
    expect(fetch).toHaveBeenCalledOnce();
  });
});

describe("patch format", () => {
  it("orders versions by number", () => {
    expect(comparePatchVersions("1.10.0", "1.9.9")).toBe(1);
    expect(comparePatchVersions("1.3.0", "1.3.0")).toBe(0);
    expect(comparePatchVersions("1.3.0-beta.1", "1.3.1")).toBe(-1);
  });

  it("refuses a signed manifest for another app", () => {
    const payload = JSON.stringify({ app: "example.other", version: "9.0.0", shell: 1, size: 1, sha256: "0".repeat(64) });
    const text = JSON.stringify({ payload, signature: sign(null, Buffer.from(payload), privateKey).toString("base64") });
    expect(() => openPatchManifest(text, publicKey)).toThrow("not for this game");
  });

  it.each(["../game.html", "/etc/passwd", "a/../../b", "C:\\game.html"])("refuses the file path %s", (path) => {
    const bundle = createPatchBundle(new Map([...gameFiles("game"), [path, Buffer.from("x")]]));
    const signed = openPatchManifest(createSignedPatchManifest("1.3.1", 1, bundle, privateKey), publicKey);
    expect(() => openPatchBundle(bundle, signed)).toThrow("invalid file");
  });

  it("limits where downloads may go", () => {
    expect(isAllowedPatchUrl(`${RELEASES}/latest/download/2dnd-patch.json`, RELEASES)).toBe(true);
    expect(isAllowedPatchUrl("https://release-assets.githubusercontent.com/file", RELEASES)).toBe(true);
    for (const url of ["https://example.test/other", "http://release-assets.githubusercontent.com/file", "https://githubusercontent.com.evil.test/x", "file:///etc/passwd"]) {
      expect(isAllowedPatchUrl(url, RELEASES)).toBe(false);
    }
  });

  it("has notes that are never older than the game", () => {
    expect(comparePatchVersions(PATCH_NOTES.version, manifest.version)).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES.changes.every(({ items }) => items.length > 0)).toBe(true);
  });
});
