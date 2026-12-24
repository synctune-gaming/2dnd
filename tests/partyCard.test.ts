import { describe, expect, it } from "vitest";
import {
  createPartyCardRows, getVitalRatio, isTileUnderRect, layoutPartyCard, PARTY_CARD_WIDTH,
} from "../src/systems/partyCard";

const viewport = { x: 0, y: 0, width: 640, height: 528 };

describe("exploration party card", () => {
  it("clamps vital ratios and rejects broken maxima", () => {
    expect(getVitalRatio(5, 10)).toBe(0.5);
    expect(getVitalRatio(15, 10)).toBe(1);
    expect(getVitalRatio(-3, 10)).toBe(0);
    expect(getVitalRatio(4, 0)).toBe(0);
    expect(getVitalRatio(Number.NaN, 10)).toBe(0);
  });

  it("labels members with short names, levels and health tone", () => {
    const rows = createPartyCardRows([
      { id: "hero", name: "Testerinaaa Longname", level: 4, hp: 20, maxHp: 20, mp: 3, maxMp: 8 },
      { id: "guardian", name: "Mock Shield", level: 3, hp: 4, maxHp: 30, mp: 0, maxMp: 0 },
      { id: "scout", name: "Mock Arrow", level: 3, hp: 0, maxHp: 18, mp: 0, maxMp: 0 },
    ]);
    expect(rows.map((row) => row.label)).toEqual(["Testerin. Lv 4", "Mock Lv 3", "Mock Lv 3"]);
    expect(rows.map((row) => row.tone)).toEqual(["healthy", "critical", "down"]);
    expect(rows[0]!.mpRatio).toBeCloseTo(3 / 8);
    expect(rows[1]!.mpRatio).toBeNull();
    expect(rows[1]!.vitals).toBe("4/30");
  });

  const size = (width: number, height = 12) => ({ width, height });
  const metrics = (rows: number, nameWidth = 60, height = 12) => ({
    rows: Array.from({ length: rows }, () => ({ name: size(nameWidth, height), hp: size(38, height) })),
    gold: size(40, height), time: size(40, height),
  });

  it("takes the top corner the minimap leaves free", () => {
    const right = { x: 512, y: 8, width: 120, height: 124 };
    const left = { x: 8, y: 8, width: 120, height: 124 };
    expect(layoutPartyCard(viewport, right, metrics(1)).bounds.x).toBe(8);
    expect(layoutPartyCard(viewport, null, metrics(1)).bounds.x).toBe(8);
    const moved = layoutPartyCard(viewport, left, metrics(4)).bounds;
    expect(moved.x).toBe(640 - PARTY_CARD_WIDTH - 8);
    expect(moved.x).toBeGreaterThan(left.x + left.width);
    expect(moved.height).toBeGreaterThan(layoutPartyCard(viewport, left, metrics(1)).bounds.height);
    expect(() => layoutPartyCard(viewport, left, metrics(0))).toThrow(RangeError);
  });

  it("grows with measured text so large text scales never collide", () => {
    const right = { x: 512, y: 8, width: 120, height: 124 };
    const small = layoutPartyCard(viewport, right, metrics(2));
    const large = layoutPartyCard(viewport, right, metrics(2, 105, 18));
    expect(large.bounds.width).toBeGreaterThanOrEqual(105 + 38 + 8 + 16);
    expect(large.bounds.width).toBeGreaterThan(small.bounds.width);
    expect(large.rows[1]!.textY).toBeGreaterThanOrEqual(large.rows[0]!.barY + 5);
    expect(large.rows[0]!.barY).toBeGreaterThanOrEqual(large.rows[0]!.textY + 18);
    expect(large.footerY).toBeGreaterThan(large.rows[1]!.barY + 5);
    expect(large.footerY + 18).toBeLessThanOrEqual(large.bounds.y + large.bounds.height);
    expect(large.bounds.x + large.bounds.width).toBeLessThan(right.x);
  });

  it("detects the hero tile under the card", () => {
    const card = { x: 8, y: 8, width: 150, height: 47 };
    expect(isTileUnderRect(0, 0, 32, card)).toBe(true);
    expect(isTileUnderRect(4, 1, 32, card)).toBe(true);
    expect(isTileUnderRect(5, 0, 32, card)).toBe(false);
    expect(isTileUnderRect(0, 2, 32, card)).toBe(false);
  });
});
