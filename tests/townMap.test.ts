import { describe, expect, it } from "vitest";
import { CITIES, getCity, getCityChunk, getCityChunkCount } from "../src/data/cities";
import { MAP_HEIGHT, MAP_WIDTH, Terrain } from "../src/data/mapTypes";
import { CITY_THEME_LOOKS } from "../src/systems/cityThemes";
import { WORLD_ART_COLORS } from "../src/systems/terrainArt";
import { createTownMapPlan, getTownDistricts } from "../src/systems/townMap";

describe("town map", () => {
  it("draws every street with all of its shops, buildings and a way out", () => {
    for (const city of CITIES) {
      for (const district of getTownDistricts(city)) {
        const chunk = getCityChunk(city, district)!;
        const plan = createTownMapPlan(city, district, 9, 9);
        expect(plan).toMatchObject({ district, name: chunk.name, room: undefined, hero: { x: 9, y: 9 } });
        expect(plan.ground.length * plan.ground[0]!.length).toBe(MAP_WIDTH * MAP_HEIGHT);
        expect(plan.roofs).toHaveLength(chunk.buildings?.length ?? 0);
        expect(plan.places.length).toBeGreaterThanOrEqual(chunk.shops.length);
        expect(plan.exits.length).toBeGreaterThan(0);
        for (const shop of chunk.shops) expect(plan.description).toContain(shop.name);
      }
    }
  });

  it("shows the street outside when the hero is in any room", () => {
    for (const city of CITIES) {
      const streets = getTownDistricts(city);
      for (let index = 0; index < getCityChunkCount(city); index++) {
        const room = getCityChunk(city, index)!;
        if (!room.interior) continue;
        const plan = createTownMapPlan(city, index, 9, 9);
        expect(streets).toContain(plan.district);
        expect(plan.room).toBe(room.name);
        expect(city.connections.some((door) => door.toChunkIndex === plan.district && door.toX === plan.hero.x && door.toY === plan.hero.y)).toBe(true);
      }
    }
  });

  it("colors streets like the town itself", () => {
    const ground = (id: string): number => createTownMapPlan(getCity(id)!, 0, 9, 9).ground[13]![3]!;
    expect(ground("colossea_city")).toBe(CITY_THEME_LOOKS.arena.groundColor);
    expect(ground("willowdale_city")).toBe(WORLD_ART_COLORS[Terrain.Grass]);
  });

  it("marks homes and libraries at their front doors", () => {
    const city = getCity("willowdale_city")!;
    const { places } = createTownMapPlan(city, 1, 9, 9);
    expect(places.map(({ emblem }) => emblem)).toEqual(expect.arrayContaining(["general", "magic", "home", "library"]));
    const library = city.chunks![0]!.buildings!.find(({ kind }) => kind === "library")!;
    expect(places.find(({ emblem }) => emblem === "library")).toMatchObject(library.door!);
  });
});
