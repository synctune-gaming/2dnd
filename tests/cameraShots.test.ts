import { describe, expect, it } from "vitest";
import { GAME_HEIGHT, GAME_WIDTH } from "../src/config";
import { frameDialogue, getMovePeakScale, planCutsceneMove, STAGE_SLOT_X, type StageShot } from "../src/systems/cameraShots";
import { CUTSCENES } from "../src/data/cutscenes";
import type { CutsceneStageSlot } from "../src/data/cutsceneTypes";

const screenX = (shot: StageShot, x: number): number => shot.x + x * shot.scale;

describe("cutscene camera", () => {
  it("leans toward the speaker while keeping both sides of the stage in frame", () => {
    for (const slot of ["left", "right"] as const) {
      const { settle } = planCutsceneMove(undefined, slot, 1);
      expect(Math.abs(screenX(settle, STAGE_SLOT_X[slot]) - GAME_WIDTH / 2)).toBeLessThan(Math.abs(STAGE_SLOT_X[slot] - GAME_WIDTH / 2));
      for (const other of ["left", "right"] as const) {
        expect(screenX(settle, STAGE_SLOT_X[other])).toBeGreaterThan(20);
        expect(screenX(settle, STAGE_SLOT_X[other])).toBeLessThan(GAME_WIDTH - 20);
      }
    }
  });

  it("keeps the framing an authored cue was composed with", () => {
    const { settle, settleMs } = planCutsceneMove({ focus: "right", zoom: 1.2, durationMs: 450 }, "left", 3);
    expect(settle).toEqual({ x: STAGE_SLOT_X.center - STAGE_SLOT_X.right, y: 0, scale: 1.2 });
    expect(settleMs).toBe(450);
  });

  it("travels in on the first shot only and never shows past the painted scenery", () => {
    const slots: (CutsceneStageSlot | undefined)[] = [undefined, "farLeft", "left", "center", "right", "farRight"];
    const zooms = Object.values(CUTSCENES).flatMap(({ steps }) => steps.map(({ presentation }) => presentation?.camera?.zoom ?? 1));
    for (const slot of slots) for (const index of [0, 1, 2]) {
      for (const cue of [undefined, ...zooms.map((zoom) => ({ focus: slot ?? "center", zoom }) as const)]) {
        const move = planCutsceneMove(cue, slot, index);
        expect(move.from !== undefined).toBe(index === 0);
        expect(move.drift === undefined).toBe(cue !== undefined);
        expect(getMovePeakScale(move)).toBeGreaterThanOrEqual(move.settle.scale);
        for (const shot of [move.settle, ...(move.drift ? [move.drift] : []), ...(move.from ? [move.from] : [])]) {
          expect(screenX(shot, -GAME_WIDTH / 2)).toBeLessThanOrEqual(0);
          expect(screenX(shot, GAME_WIDTH * 1.5)).toBeGreaterThanOrEqual(GAME_WIDTH);
          expect(shot.y).toBeLessThanOrEqual(0);
          expect(shot.y + (GAME_HEIGHT + 64) * shot.scale).toBeGreaterThanOrEqual(GAME_HEIGHT);
        }
      }
    }
  });
});

describe("dialogue camera", () => {
  const project = (frame: ReturnType<typeof frameDialogue>, point: { x: number; y: number }): { x: number; y: number } => ({
    x: (point.x - frame.scrollX - GAME_WIDTH / 2) * frame.zoom + GAME_WIDTH / 2,
    y: (point.y - frame.scrollY - GAME_HEIGHT / 2) * frame.zoom + GAME_HEIGHT / 2,
  });

  it("keeps hero and speaker on screen above the talk box from every map corner", () => {
    for (const x of [16, 320, 624]) for (const y of [16, 240, 464]) for (const shot of [0, 1, 2, 3]) {
      const hero = { x, y };
      const speaker = { x: x === 624 ? x - 32 : x + 32, y };
      const frame = frameDialogue(hero, speaker, shot);
      for (const point of [hero, speaker].map((subject) => project(frame, subject))) {
        expect(point.x).toBeGreaterThan(0);
        expect(point.x).toBeLessThan(GAME_WIDTH);
        expect(point.y).toBeGreaterThan(0);
        expect(point.y).toBeLessThan(GAME_HEIGHT - 80);
      }
      const corner = project(frame, { x: 0, y: 0 });
      expect(corner.x).toBeLessThanOrEqual(0.001);
      expect(corner.y).toBeLessThanOrEqual(0.001);
    }
  });

  it("changes sides when a page turns", () => {
    const hero = { x: 300, y: 240 };
    const speaker = { x: 332, y: 240 };
    expect(frameDialogue(hero, speaker, 1).scrollX).toBeGreaterThan(frameDialogue(hero, speaker, 2).scrollX);
    expect(frameDialogue(hero, undefined, 0).scrollX).toBe(frameDialogue(hero, undefined, 2).scrollX);
  });
});
