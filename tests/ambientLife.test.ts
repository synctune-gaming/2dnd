import { describe, expect, it, vi } from "vitest";
import { Terrain } from "../src/data/mapTypes";
import { MAX_AMBIENT_AGENTS, planAmbientLife, type AmbientLifeInput } from "../src/systems/ambientLife";
import { TimePeriod } from "../src/systems/daynight";
import { WeatherType } from "../src/systems/weather";

function grid(fill: (x: number, y: number) => Terrain): Terrain[][] {
  return Array.from({ length: 15 }, (_, y) => Array.from({ length: 20 }, (_, x) => fill(x, y)));
}

const mixed = grid((x, y) => y < 5 ? Terrain.Grass : y < 8 ? Terrain.Forest : y < 10 ? Terrain.Water
  : y < 12 ? Terrain.Tundra : x < 10 ? Terrain.Volcanic : Terrain.Sand);

function plan(overrides: Partial<AmbientLifeInput> = {}): ReturnType<typeof planAmbientLife> {
  return planAmbientLife({
    map: mixed, explored: () => true, period: TimePeriod.Day, weather: WeatherType.Clear,
    seed: 42, reducedMotion: false, ...overrides,
  });
}

describe("ambient life planning", () => {
  it("is deterministic, bounded and independent of gameplay RNG", () => {
    const random = vi.spyOn(Math, "random").mockImplementation(() => { throw new Error("Shared RNG used."); });
    try {
      const day = plan();
      expect(day).toEqual(plan());
      expect(day.length).toBeGreaterThan(0);
      expect(day.length).toBeLessThanOrEqual(MAX_AMBIENT_AGENTS);
      expect(new Set(day.map(({ id }) => id)).size).toBe(day.length);
    } finally { random.mockRestore(); }
  });

  it("matches creatures to time of day and biome", () => {
    const day = plan().map(({ kind }) => kind);
    expect(day).toContain("butterfly");
    expect(day).not.toContain("firefly");
    const night = plan({ period: TimePeriod.Night }).map(({ kind }) => kind);
    expect(night).toContain("firefly");
    expect(night).not.toContain("butterfly");
    expect(night).toContain("ember");
    for (const agent of plan()) {
      const terrain = mixed[agent.y]![agent.x]!;
      if (agent.kind === "butterfly") expect(terrain).toBe(Terrain.Grass);
      if (agent.kind === "glint") expect(terrain).toBe(Terrain.Water);
      if (agent.kind === "snowMote") expect(terrain).toBe(Terrain.Tundra);
      if (agent.kind === "ember") expect(terrain).toBe(Terrain.Volcanic);
    }
  });

  it("never places life on unexplored tiles and stays quiet when motion is reduced or indoors", () => {
    const explored = (x: number, y: number): boolean => x < 4 && y < 4;
    for (const agent of plan({ explored })) expect(explored(agent.x, agent.y)).toBe(true);
    expect(plan({ reducedMotion: true })).toEqual([]);
    expect(plan({ period: TimePeriod.Dungeon })).toEqual([]);
    expect(plan({ explored: () => false })).toEqual([]);
  });

  it("lets weather take over the sky", () => {
    const rain = plan({ weather: WeatherType.Rain }).map(({ kind }) => kind);
    expect(rain).not.toContain("butterfly");
    expect(rain).not.toContain("glint");
    expect(plan({ weather: WeatherType.Snow }).map(({ kind }) => kind)).not.toContain("snowMote");
  });
});
