import { expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { generateKeyPairSync } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { createPatchBundle, createSignedPatchManifest, patchBundleName } from "../electron/patchFormat";
import { APP_ROOT, closeDesktop, launchDesktop } from "./helpers/desktop";

const dist = join(APP_ROOT, "dist");

async function gameFiles(title: string, script = ""): Promise<Map<string, Buffer>> {
  const files = new Map<string, Buffer>();
  for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.endsWith(".map")) continue;
    const path = join(entry.parentPath, entry.name);
    files.set(relative(dist, path).split(sep).join("/"), await readFile(path));
  }
  const html = files.get("game.html")!.toString();
  if (script) files.set("assets/broken.js", Buffer.from(script));
  files.set("game.html", Buffer.from(html
    .replace(/<title>.*?<\/title>/s, `<title>${title}</title>`)
    .replace(/<script type="module"[^>]*src="[^"]+"/, (tag) => script ? '<script type="module" src="./assets/broken.js"' : tag)));
  return files;
}

const title = async (page: Page): Promise<void> => {
  await expect(page.locator("#debug-state")).toContainText("BOOT | Screen: title");
};
const status = (page: Page) => page.evaluate(() => window.desktop?.getPatchStatus());

test("the desktop game patches itself, keeps the patch and survives a broken one", async () => {
  const userData = await mkdtemp(join(tmpdir(), "2dnd-patching-"));
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const published = new Map<string, Buffer>();
  const server = createServer((request, response) => {
    const body = published.get(request.url ?? "");
    response.writeHead(body ? 200 : 404).end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const publish = async (version: string, script?: string): Promise<void> => {
    const bundle = createPatchBundle(await gameFiles(`Patched ${version}`, script));
    published.set("/releases/latest/download/2dnd-patch.json", Buffer.from(createSignedPatchManifest(version, 1, bundle, privateKey)));
    published.set(`/releases/download/v${version}/${patchBundleName(version)}`, bundle);
  };
  process.env["ELECTRON_PATCH_RELEASES_URL"] = `http://127.0.0.1:${(server.address() as AddressInfo).port}/releases`;
  process.env["ELECTRON_PATCH_PUBLIC_KEY"] = publicKey.export({ type: "spki", format: "der" }).toString("base64");
  let desktop: ElectronApplication | undefined;
  try {
    await publish("99.0.0");
    desktop = await launchDesktop(userData);
    let page = await desktop.firstWindow();
    await title(page);
    if (process.env["ELECTRON_TEST_EXECUTABLE"]?.includes("steam-build")) {
      expect(await status(page)).toEqual({ phase: "store", version: null });
      return;
    }
    await expect.poll(() => status(page)).toEqual({ phase: "ready", version: "99.0.0" });
    await page.evaluate(() => {
      localStorage.setItem("patch-marker", "kept");
      window.desktop?.applyPatch();
    });
    await expect(page).toHaveTitle("Patched 99.0.0");
    await title(page);
    expect(await page.evaluate(() => localStorage.getItem("patch-marker"))).toBe("kept");
    // Patched files must keep the same content policy as the installed ones.
    expect(await page.evaluate(() => fetch("game.html").then((response) => response.headers.get("content-security-policy"))))
      .toContain("script-src 'self'");
    await closeDesktop(desktop);

    await publish("99.0.1", 'throw new Error("mock broken patch");');
    desktop = await launchDesktop(userData);
    page = await desktop.firstWindow();
    await expect(page).toHaveTitle("Patched 99.0.0");
    await title(page);
    await expect.poll(() => status(page)).toEqual({ phase: "ready", version: "99.0.1" });
    await closeDesktop(desktop);

    desktop = await launchDesktop(userData);
    page = await desktop.firstWindow();
    await expect(page).toHaveTitle("Patched 99.0.0");
    await title(page);
    await expect.poll(() => status(page)).toEqual({ phase: "current", version: null });
  } finally {
    if (desktop) await closeDesktop(desktop);
    delete process.env["ELECTRON_PATCH_RELEASES_URL"];
    delete process.env["ELECTRON_PATCH_PUBLIC_KEY"];
    await new Promise((resolve) => server.close(resolve));
    await rm(userData, { recursive: true, force: true });
  }
});
