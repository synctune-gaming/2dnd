import { describe, expect, it, vi } from "vitest";
import { INSTRUMENTS, type InstrumentId } from "../src/data/instruments";
import { renderHall, renderTone, SAMPLE_RATE } from "../src/systems/instrumentSynthesis";

const IDS = Object.keys(INSTRUMENTS) as InstrumentId[];

/** Energy of one exact frequency, by correlation. */
function energyAt(samples: Float32Array, frequency: number): number {
  let real = 0;
  let imaginary = 0;
  const step = (Math.PI * 2 * frequency) / SAMPLE_RATE;
  for (let index = 0; index < samples.length; index++) {
    real += samples[index] * Math.cos(index * step);
    imaginary += samples[index] * Math.sin(index * step);
  }
  return Math.hypot(real, imaginary) / samples.length;
}

describe("synthesized instruments", () => {
  it.each(IDS)("%s stays within full scale and carries no constant offset", (id) => {
    const { left, right, loops } = renderTone(id, 220);
    expect(loops).toBe(INSTRUMENTS[id].kind === "sustained");
    for (const channel of [left, right]) {
      let peak = 0;
      let sum = 0;
      for (const value of channel) {
        peak = Math.max(peak, Math.abs(value));
        sum += value;
      }
      expect(peak).toBeGreaterThan(0.2);
      expect(peak).toBeLessThan(1.5);
      expect(Math.abs(sum / channel.length)).toBeLessThan(0.02);
    }
  });

  it("plays in tune", () => {
    for (const id of ["harp", "piano", "celesta", "marimba"] as const) {
      const { left } = renderTone(id, 440);
      expect(energyAt(left, 440), id).toBeGreaterThan(energyAt(left, 440 * 1.04) * 8);
      expect(energyAt(left, 440), id).toBeGreaterThan(energyAt(left, 440 / 1.04) * 8);
    }
  });

  it("loops held notes without a seam and lets struck ones fade to silence", () => {
    for (const id of IDS) {
      const { left, loops } = renderTone(id, 330);
      let largestStep = 0;
      for (let index = 1; index < left.length; index++) {
        largestStep = Math.max(largestStep, Math.abs(left[index] - left[index - 1]));
      }
      if (loops) expect(Math.abs(left[0] - left[left.length - 1]), id).toBeLessThanOrEqual(largestStep);
      else {
        expect(Math.abs(left[0]), id).toBeLessThan(0.001);
        expect(Math.abs(left[left.length - 1]), id).toBeLessThan(0.001);
      }
    }
  });

  it("repeats exactly and never touches gameplay randomness", () => {
    const random = vi.spyOn(Math, "random");
    try {
      expect(renderTone("strings", 196)).toEqual(renderTone("strings", 196));
      expect(renderTone("snare", 1)).toEqual(renderTone("snare", 1));
      expect(renderHall(8000, 1)).toEqual(renderHall(8000, 1));
      expect(random).not.toHaveBeenCalled();
    } finally {
      random.mockRestore();
    }
  });

  it("gives the hall a tail that dies away", () => {
    const [left] = renderHall(16000);
    const loudness = (from: number, to: number): number => {
      let energy = 0;
      for (let index = Math.floor(from * 16000); index < to * 16000; index++) energy += left[index] ** 2;
      return energy / (to - from);
    };
    expect(loudness(0.1, 0.4)).toBeGreaterThan(loudness(0.8, 1.2) * 4);
    expect(loudness(0.8, 1.2)).toBeGreaterThan(loudness(2.2, 2.7) * 4);
  });
});
