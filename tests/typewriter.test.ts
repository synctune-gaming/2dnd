import { describe, expect, it } from "vitest";
import { getReadingTimeMs, getRevealedLength, getTypewriterSchedule, TYPEWRITER_CHAR_MS } from "../src/systems/typewriter";

describe("typewriter pacing", () => {
  it("reveals characters in order and pauses after sentences and clauses", () => {
    const text = "Hold on. Wait, listen.";
    const schedule = getTypewriterSchedule(text);
    expect(schedule).toHaveLength(text.length);
    for (let index = 1; index < schedule.length; index++) expect(schedule[index]!).toBeGreaterThan(schedule[index - 1]!);
    const afterPeriod = schedule[text.indexOf("W")]! - schedule[text.indexOf(".")]!;
    const afterComma = schedule[text.indexOf("listen")]! - schedule[text.indexOf(",")]!;
    const plain = schedule[2]! - schedule[1]!;
    expect(afterPeriod).toBeGreaterThan(afterComma);
    expect(afterComma).toBeGreaterThan(plain);
    expect(plain).toBe(TYPEWRITER_CHAR_MS);
  });

  it("does not pause inside ellipses or decimal-like runs", () => {
    const schedule = getTypewriterSchedule("Well...");
    expect(schedule[6]! - schedule[5]!).toBe(TYPEWRITER_CHAR_MS);
  });

  it("maps elapsed time to a visible prefix length", () => {
    const schedule = getTypewriterSchedule("abc");
    expect(getRevealedLength(schedule, 0)).toBe(0);
    expect(getRevealedLength(schedule, schedule[0]!)).toBe(1);
    expect(getRevealedLength(schedule, schedule[2]! - 1)).toBe(2);
    expect(getRevealedLength(schedule, 1e9)).toBe(3);
    expect(getRevealedLength(schedule, Number.NaN)).toBe(0);
    expect(() => getTypewriterSchedule("x", -1)).toThrow(RangeError);
  });

  it("keeps short barks readable and caps long speeches", () => {
    expect(getReadingTimeMs("Moo!")).toBe(2600);
    expect(getReadingTimeMs("word ".repeat(12))).toBe(1400 + 12 * 260);
    expect(getReadingTimeMs("word ".repeat(200))).toBe(9000);
  });
});
