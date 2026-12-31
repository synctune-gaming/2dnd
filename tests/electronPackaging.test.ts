import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import manifest from "../package.json";

describe("Electron packaging configuration", () => {
  it("keeps installer artifacts distinct and the packaged app dependency-free", async () => {
    expect(manifest.main).toBe("dist-electron/main.js");
    expect(manifest.desktopName).toBe("2D-and-D.desktop");
    expect(manifest.build.appId).toBe("dev.mbianchidev.2dnd");
    expect(manifest.build.executableName).toBe("2D-and-D");
    expect(manifest.build.extraFiles).toEqual(expect.arrayContaining([
      { from: "LICENSE", to: "LICENSE.2dnd.txt" },
      { from: "node_modules/phaser/LICENSE.md", to: "LICENSE.phaser.txt" },
      { from: "node_modules/eventemitter3/LICENSE", to: "LICENSE.eventemitter3.txt" },
      { from: "node_modules/electron/dist/LICENSE", to: "LICENSE.electron.txt" },
      { from: "node_modules/electron/dist/LICENSES.chromium.html", to: "LICENSES.chromium.html" },
      { from: "build/SOURCE.2dnd.txt", to: "SOURCE.2dnd.txt" },
    ]));
    expect(manifest.build.linux.syncDesktopName).toBe(true);
    expect(manifest.build.nsis.artifactName).toContain("-setup.");
    expect(manifest.build.portable.artifactName).toContain("-portable.");
    expect(manifest.build.nsis.artifactName).not.toBe(
      manifest.build.portable.artifactName,
    );
    expect("dependencies" in manifest).toBe(false);
    expect(manifest.devDependencies.phaser).toBe("^4.3.0");
    expect(manifest.devDependencies["electron-builder"]).toBe("26.18.0");
    expect(manifest.overrides).toEqual({
      "@electron/asar": "4.2.1",
      "@electron/get": "5.1.0",
      "fast-uri": "3.1.9",
      plist: "6.0.1",
      "glob@>=9.0.0 <15.0.14": "15.0.20",
      "semver@>=7.0.0 <7.8.6": "7.8.6",
      "semver@<5.7.3": "5.7.3",
      "minimatch@>=7.0.0 <11.0.7": {
        ".": "11.0.31",
        "brace-expansion": "5.1.6",
      },
      "tar@>=7.5.22 <8.0.0": "8.2.3",
      temp: {
        rimraf: "6.1.4",
      },
    });
    expect(manifest.allowScripts).toEqual({
      "electron-winstaller@5.4.0": true,
      "fsevents@2.3.3": true,
      "fsevents@2.3.2": true,
    });
    await expect(readFile(".npmrc", "utf8")).resolves.toBe("omit=peer\n");
  });
});
