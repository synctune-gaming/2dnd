/** Pure camera framing for staged scenes and exploration dialogue. */
import { GAME_HEIGHT, GAME_WIDTH, TILE_SIZE } from "../config";
import type { CutsceneCameraCue, CutsceneStageSlot } from "../data/cutsceneTypes";
import { MAP_HEIGHT } from "../data/mapTypes";

export const STAGE_SLOT_X: Readonly<Record<CutsceneStageSlot, number>> = {
  farLeft: 70, left: 180, center: 320, right: 460, farRight: 570,
};

/** Position and scale of the staged world behind a fixed viewport. */
export interface StageShot {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

export interface CutsceneMove {
  /** Where a scene's opening shot travels in from. */
  readonly from?: StageShot;
  readonly settle: StageShot;
  readonly settleMs: number;
  /** Slow travel that keeps the shot alive while its line is read. Authored cues hold still instead. */
  readonly drift?: StageShot;
  readonly driftMs: number;
}

const HORIZON_Y = 170;
const SPEAKER_PULL = 0.45;
const SPEAKER_ZOOM = 1.1;
const DRIFT_ZOOM = 0.05;

function stage(focusX: number, scale: number): StageShot {
  return { x: GAME_WIDTH / 2 - focusX * scale, y: (1 - scale) * HORIZON_Y, scale };
}

/** Authored cues win; otherwise the camera leans toward whoever is speaking. */
export function planCutsceneMove(
  cue: CutsceneCameraCue | undefined, speakerSlot: CutsceneStageSlot | undefined, index: number,
): CutsceneMove {
  const center = STAGE_SLOT_X.center;
  const focusX = cue ? STAGE_SLOT_X[cue.focus]
    : speakerSlot ? center + (STAGE_SLOT_X[speakerSlot] - center) * SPEAKER_PULL : center;
  const scale = cue?.zoom ?? (speakerSlot && !cue ? SPEAKER_ZOOM : 1);
  const side = index % 2 === 0 ? 1 : -1;
  return {
    ...(index === 0 ? { from: stage(focusX - 90, scale + 0.14) } : {}),
    // Authored zooms were composed around the top of the stage, so keep that framing.
    settle: cue ? { x: center - focusX, y: 0, scale } : stage(focusX, scale),
    settleMs: cue?.durationMs ?? (index === 0 ? 900 : 420),
    ...(cue ? {} : { drift: stage(focusX + side * 12, scale + DRIFT_ZOOM) }),
    driftMs: 7000,
  };
}

/** Largest scale the move reaches, so actors can be kept clear of the text panel throughout. */
export function getMovePeakScale(move: CutsceneMove): number {
  return Math.max(move.settle.scale, move.drift?.scale ?? 0);
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface DialogueFrame {
  readonly scrollX: number;
  readonly scrollY: number;
  readonly zoom: number;
}

/** Screen height the talk box may cover; the map can scroll up by this much to stay visible. */
const TALK_BOX_CLEARANCE = 96;
const MAP_PIXEL_HEIGHT = MAP_HEIGHT * TILE_SIZE;

/** Frame hero and speaker together, then lean to one or the other as pages turn. */
export function frameDialogue(hero: Point, speaker: Point | undefined, shot: number): DialogueFrame {
  const zoom = shot % 2 === 0 ? 1.4 : 1.52;
  const lean = speaker === undefined ? 0 : shot === 0 ? 0.5 : shot % 2 === 1 ? 0.8 : 0.25;
  const target = speaker ?? hero;
  const x = hero.x + (target.x - hero.x) * lean;
  const y = hero.y + (target.y - hero.y) * lean + TALK_BOX_CLEARANCE / 2 / zoom;
  const halfWidth = GAME_WIDTH / 2 / zoom;
  const halfHeight = GAME_HEIGHT / 2 / zoom;
  const clamp = (value: number, minimum: number, maximum: number): number => Math.min(maximum, Math.max(minimum, value));
  return {
    zoom,
    scrollX: clamp(x, halfWidth, GAME_WIDTH - halfWidth) - GAME_WIDTH / 2,
    scrollY: clamp(y, halfHeight, MAP_PIXEL_HEIGHT + TALK_BOX_CLEARANCE / zoom - halfHeight) - GAME_HEIGHT / 2,
  };
}
