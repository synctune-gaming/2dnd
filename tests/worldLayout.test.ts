import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { getTerrainAt, LATE_LANDMARKS, WORLD_CHUNKS } from "../src/data/map";

describe("generated overworld", () => {
  it("keeps roads and scenery where existing saves expect them", () => {
    const world = WORLD_CHUNKS.map((row, chunkY) => row.map((chunk, chunkX) => chunk.mapData.map((tiles, y) =>
      tiles.map((terrain, x) => LATE_LANDMARKS.some((landmark) =>
        landmark.chunkX === chunkX && landmark.chunkY === chunkY && landmark.x === x && landmark.y === y) ? -1 : terrain))));
    // Update this only for a deliberate world change, with a plan for heroes saved on moved tiles.
    expect(createHash("sha256").update(JSON.stringify(world)).digest("hex").slice(0, 16)).toBe("761b5771ca5d17c1");
  });

  it("stamps every late entrance", () => {
    for (const { chunkX, chunkY, x, y, terrain } of LATE_LANDMARKS) {
      expect(getTerrainAt(chunkX, chunkY, x, y)).toBe(terrain);
    }
  });
});
