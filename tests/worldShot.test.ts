import { describe, expect, it } from "vitest";
import { MAP_HEIGHT, MAP_WIDTH } from "../src/data/mapTypes";
import { chooseDisplayDensity } from "../src/systems/displayDensity";
import { getGroundInView, getTilesInView, getWorldAim, WORLD_SHOTS, type PlaceKind } from "../src/systems/worldShot";

const KINDS = Object.keys(WORLD_SHOTS) as PlaceKind[];

describe("exploration shot", () => {
  it.each(KINDS)("stops the %s lens before the southern exit instead of showing the land outside", (kind) => {
    const shot = WORLD_SHOTS[kind];
    const aim = getWorldAim(shot, { x: MAP_WIDTH / 2, z: MAP_HEIGHT - 0.5 });
    expect(getGroundInView(shot, aim).near).toBeLessThanOrEqual(MAP_HEIGHT + 0.5);
  });

  it.each(KINDS)("lists the hero's tile and everything beside it as seen in a %s", (kind) => {
    for (const [x, y] of [[0, 0], [9, 7], [MAP_WIDTH - 1, MAP_HEIGHT - 1]] as const) {
      const seen = new Set(getTilesInView(kind, x, y).map((tile) => `${tile.x},${tile.y}`));
      expect(seen.has(`${x},${y}`)).toBe(true);
      expect([...seen].every((tile) => {
        const [column, row] = tile.split(",").map(Number) as [number, number];
        return column >= 0 && row >= 0 && column < MAP_WIDTH && row < MAP_HEIGHT;
      })).toBe(true);
    }
  });

  it("sees wider far away than nearby", () => {
    const view = getGroundInView(WORLD_SHOTS.world, { x: 10, z: 8 });
    expect(view.halfWidth(view.far)).toBeGreaterThan(view.halfWidth(view.near));
  });
});

describe("display density", () => {
  it("follows the real pixels shown and stays within its budget", () => {
    expect(chooseDisplayDensity(640, 1, 640)).toBe(1);
    expect(chooseDisplayDensity(700, 2, 640)).toBe(3);
    expect(chooseDisplayDensity(4000, 2, 640)).toBe(3);
    expect(chooseDisplayDensity(320, 1, 640)).toBe(1);
  });
});
