import { spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const REPOSITORY = "synctune-gaming/2dnd";
const SECRET = "PATCH_SIGNING_KEY";
const configPath = fileURLToPath(new URL("../electron/patchConfig.ts", import.meta.url));
const keyLine = /^export const PATCH_PUBLIC_KEY: string = "([^"]*)";$/m;

async function main() {
  const config = await readFile(configPath, "utf8");
  const current = keyLine.exec(config);
  if (!current) throw new Error("Cannot find PATCH_PUBLIC_KEY in electron/patchConfig.ts");
  if (current[1] && !process.argv.includes("--replace")) {
    throw new Error("A patch key already exists. Games installed with it cannot use patches signed by a new key; "
      + "those players must download the game again. Pass --replace to accept that.");
  }
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  // The private key goes straight to GitHub and is never written to disk or printed.
  const result = spawnSync("gh", ["secret", "set", SECRET, "--repo", REPOSITORY], {
    input: privateKey.export({ type: "pkcs8", format: "pem" }), encoding: "utf8",
  });
  if (result.error || result.status !== 0) {
    throw new Error(`GitHub did not accept the secret: ${result.error?.message ?? result.stderr.trim()}`);
  }
  const encoded = publicKey.export({ type: "spki", format: "der" }).toString("base64");
  await writeFile(configPath, config.replace(keyLine, `export const PATCH_PUBLIC_KEY: string = "${encoded}";`));
  process.stdout.write(`Saved the private key as the ${SECRET} secret and the public key in electron/patchConfig.ts. Commit that file.\n`);
}

main().catch((error) => {
  process.stderr.write(`[patch-key] ${error.message}\n`);
  process.exitCode = 1;
});
