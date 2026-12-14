import { describe, expect, it } from "vitest";
import {
  createPartyCardRows, getPartyCardBounds, getVitalRatio, isTileUnderRect, PARTY_CARD_WIDTH,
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

  it("takes the top corner the minimap leaves free", () => {
    const right = { x: 512, y: 8, width: 120, height: 124 };
    const left = { x: 8, y: 8, width: 120, height: 124 };
    expect(getPartyCardBounds(viewport, right, 1).x).toBe(8);
    const moved = getPartyCardBounds(viewport, left, 4);
    expect(moved.x).toBe(640 - PARTY_CARD_WIDTH - 8);
    expect(moved.x).toBeGreaterThan(left.x + left.width);
    expect(moved.height).toBeGreaterThan(getPartyCardBounds(viewport, left, 1).height);
    expect(() => getPartyCardBounds(viewport, left, 0)).toThrow(RangeError);
  });

  it("detects the hero tile under the card", () => {
    const card = { x: 8, y: 8, width: 150, height: 47 };
    expect(isTileUnderRect(0, 0, 32, card)).toBe(true);
    expect(isTileUnderRect(4, 1, 32, card)).toBe(true);
    expect(isTileUnderRect(5, 0, 32, card)).toBe(false);
    expect(isTileUnderRect(0, 2, 32, card)).toBe(false);
  });
});
