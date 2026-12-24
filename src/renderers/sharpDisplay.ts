import * as Phaser from "phaser";
import { debugLog, GAME_HEIGHT, GAME_WIDTH } from "../config";
import { chooseDisplayDensity, getDisplayDensity, setDisplayDensity } from "../systems/displayDensity";
import { getRendererQuality } from "./depth/depthWorld";

type Box = [number, number, number, number];
interface CanvasContext {
  readonly useCanvas: boolean;
  readonly renderer: Phaser.Renderer.WebGL.WebGLRenderer;
  readonly state: { readonly viewport: Box; readonly scissor: { readonly box: Box; readonly enable: boolean } };
  beginDraw(): void;
}

const scaled = (box: Box, by: number): Box => [box[0] * by, box[1] * by, box[2] * by, box[3] * by];

/**
 * Draws the game at the sharpness of the real screen.
 *
 * Every scene keeps its 640 x 528 coordinates: only what lands on the canvas is
 * spread over more pixels, so text and panels are crisp and layouts do not move.
 */
export function installSharpDisplay(game: Phaser.Game): () => void {
  const renderer = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  if (!renderer.gl || getRendererQuality(renderer) === "lite") return () => undefined;
  const contexts = Object.getPrototypeOf(renderer.baseDrawingContext) as CanvasContext;
  const beginDraw = contexts.beginDraw;
  contexts.beginDraw = function (this: CanvasContext): void {
    const by = getDisplayDensity();
    if (!this.useCanvas || by === 1) {
      beginDraw.call(this);
      return;
    }
    const { state } = this;
    // Phaser types a viewport as a list of arrays, though it is one box.
    const sharp: unknown = {
      ...state, viewport: scaled(state.viewport, by),
      scissor: { enable: state.scissor.enable, box: scaled(state.scissor.box, by) },
    };
    this.renderer.glWrapper.update(sharp as Phaser.Types.Renderer.WebGL.WebGLGlobalParameters);
  };
  const canvasToTexture = renderer.canvasToTexture;
  // Phaser resets a text's filter on every change; only text asks for no repeat.
  renderer.canvasToTexture = (canvas, target, noRepeat, flipY) => {
    if (!noRepeat || !target || getDisplayDensity() === 1) return canvasToTexture.call(renderer, canvas, target, noRepeat, flipY);
    const { gl } = renderer;
    target.update(canvas, canvas.width, canvas.height, flipY ?? true, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.LINEAR, gl.LINEAR, target.format);
    return target;
  };
  const fit = (): void => {
    const next = chooseDisplayDensity(game.scale.displaySize.width, window.devicePixelRatio, GAME_WIDTH);
    if (next === getDisplayDensity() && game.canvas.width === GAME_WIDTH * next) return;
    setDisplayDensity(next);
    game.canvas.width = GAME_WIDTH * next;
    game.canvas.height = GAME_HEIGHT * next;
    game.canvas.style.imageRendering = next > 1 ? "auto" : "pixelated";
    debugLog("[display] density", next);
  };
  game.scale.on(Phaser.Scale.Events.RESIZE, fit);
  fit();
  return () => {
    game.scale.off(Phaser.Scale.Events.RESIZE, fit);
    contexts.beginDraw = beginDraw;
    renderer.canvasToTexture = canvasToTexture;
    setDisplayDensity(1);
  };
}
