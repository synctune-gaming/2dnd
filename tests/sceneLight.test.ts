import { describe, expect, it } from "vitest";
import { TimePeriod } from "../src/systems/daynight";
import { getSceneLight } from "../src/systems/sceneLight";
import { WeatherType } from "../src/systems/weather";

const brightness = (color: number): number => (color >> 16 & 255) + (color >> 8 & 255) + (color & 255);

describe("scene light", () => {
  it("lights lamps as the sun goes down", () => {
    const [day, dusk, night] = [TimePeriod.Day, TimePeriod.Dusk, TimePeriod.Night].map((period) => getSceneLight(period, WeatherType.Clear));
    expect(day!.lamps).toBe(0);
    expect(dusk!.lamps).toBeGreaterThan(day!.lamps);
    expect(night!.lamps).toBeGreaterThan(dusk!.lamps);
    expect(brightness(night!.haze)).toBeLessThan(brightness(day!.haze));
  });

  it("dims the sun in bad weather but keeps night fog dark", () => {
    const clear = getSceneLight(TimePeriod.Day, WeatherType.Clear);
    const storm = getSceneLight(TimePeriod.Day, WeatherType.Storm);
    expect(storm.sunIntensity).toBeLessThan(clear.sunIntensity);
    expect(storm.shaftAlpha).toBeLessThan(clear.shaftAlpha);
    expect(brightness(getSceneLight(TimePeriod.Night, WeatherType.Fog).haze)).toBeLessThan(brightness(getSceneLight(TimePeriod.Day, WeatherType.Fog).haze) / 1.5);
  });

  it("keeps weather out of dungeons and lets a place tint the haze", () => {
    const dungeon = getSceneLight(TimePeriod.Dungeon, WeatherType.Clear);
    expect(getSceneLight(TimePeriod.Dungeon, WeatherType.Storm)).toEqual(dungeon);
    expect(getSceneLight(TimePeriod.Dungeon, WeatherType.Clear, 0xff0000).haze).not.toBe(dungeon.haze);
  });
});
