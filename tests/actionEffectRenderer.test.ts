import type * as Phaser from "phaser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActionEffectRenderer, type ActionEffectRequest } from "../src/renderers/actionEffects";
import { gamePreferences } from "../src/systems/accessibility";
import { getActionEffectTiming, SPELL_EFFECTS } from "../src/systems/actionEffects";

vi.mock("phaser", () => ({ BlendModes: { NORMAL: 0, ADD: 1 } }));

interface TweenOptions { readonly duration: number; readonly targets: { elapsed: number }; readonly onUpdate: () => void; readonly onComplete: () => void }

/** Any display object: every call chains, and calls are counted by name. */
function createObject(): { readonly proxy: unknown; readonly calls: Map<string, number> } {
  const calls = new Map<string, number>();
  const proxy: unknown = new Proxy({}, {
    get: (_target, name) => () => { calls.set(String(name), (calls.get(String(name)) ?? 0) + 1); return proxy; },
  });
  return { proxy, calls };
}

function createScene() {
  const objects: ReturnType<typeof createObject>[] = [];
  const tweens: TweenOptions[] = [];
  const add = (): unknown => { const object = createObject(); objects.push(object); return object.proxy; };
  const scene = {
    cameras: { main: { width: 640, height: 528 } },
    add: { graphics: add, rectangle: add, text: add },
    tweens: { add: (options: TweenOptions) => { tweens.push(options); return { stop: vi.fn(), remove: vi.fn() }; } },
    time: { delayedCall: () => ({ remove: vi.fn() }) },
  };
  return { objects, tweens, scene: scene as unknown as Phaser.Scene };
}

function request(id: string): ActionEffectRequest {
  const effect = SPELL_EFFECTS[id]!;
  return {
    id, effect, timing: getActionEffectTiming(effect, 210), direction: 1, from: { x: 150, y: 330 }, feet: 370, title: id,
    targets: [{ x: 440, y: 320, floor: 360, reach: 40, hit: true }],
  };
}

let harness: ReturnType<typeof createScene>;
let renderer: ActionEffectRenderer;

beforeEach(() => {
  gamePreferences.setReducedMotion(false);
  gamePreferences.setHighContrast(false);
  harness = createScene();
  renderer = new ActionEffectRenderer(harness.scene);
});

afterEach(() => {
  renderer.destroy();
  gamePreferences.setReducedMotion(false);
  gamePreferences.setHighContrast(false);
});

const destroyed = (): boolean => harness.objects.every((object) => object.calls.get("destroy") === 1);

describe("action effect ownership", () => {
  it("dims the stage and names only strong moves", () => {
    renderer.show(request("fireBolt"));
    expect(harness.objects).toHaveLength(2);
    renderer.show(request("fireball"));
    expect(harness.objects).toHaveLength(6);
  });

  it("draws every phase, then releases everything it made", () => {
    renderer.show(request("meteorSwarm"));
    const tween = harness.tweens[0]!;
    for (const part of [0.1, 0.4, 0.7, 1]) { tween.targets.elapsed = tween.duration * part; tween.onUpdate(); }
    expect(renderer.debugState).toBe("meteorSwarm");
    tween.onComplete();
    expect(renderer.activeCount).toBe(0);
    expect(destroyed()).toBe(true);
  });

  it("keeps at most four effects and clears on scene shutdown", () => {
    for (let i = 0; i < 7; i++) renderer.show(request("fireBolt"));
    expect(renderer.activeCount).toBe(4);
    renderer.destroy();
    renderer.show(request("fireBolt"));
    expect(renderer.activeCount).toBe(0);
    expect(destroyed()).toBe(true);
  });

  it("stops at once for reduced motion and never dims in high contrast", () => {
    gamePreferences.setHighContrast(true);
    renderer.show(request("fireball"));
    expect(harness.objects).toHaveLength(3);
    gamePreferences.setReducedMotion(true);
    expect(renderer.activeCount).toBe(0);
    renderer.show(request("fireball"));
    expect(harness.objects).toHaveLength(3);
  });
});
