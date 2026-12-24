import { describe, expect, it, vi } from "vitest";
vi.mock("phaser", () => ({}));
import { getLiteInterval } from "../src/renderers/depth/depthWorld";

describe("world pictures without a graphics card", () => {
  it("waits longer when a picture is slow, within bounds", () => {
    expect(getLiteInterval(0)).toBe(80);
    expect(getLiteInterval(16)).toBe(80);
    expect(getLiteInterval(60)).toBe(180);
    expect(getLiteInterval(5_000)).toBe(400);
  });
});
