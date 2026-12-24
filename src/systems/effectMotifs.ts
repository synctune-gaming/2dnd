import { artNoise, mixPixelColors, type PixelPoint } from "./pixelArt";

/** The few strokes a battle effect may use, so its geometry can be tested without a renderer. */
export interface EffectBrush {
  /** Soft additive light. */
  glow(x: number, y: number, radius: number, color: number, alpha: number): void;
  /** Additive line of light. */
  ray(x1: number, y1: number, x2: number, y2: number, width: number, color: number, alpha: number): void;
  ring(x: number, y: number, radiusX: number, radiusY: number, width: number, color: number, alpha: number): void;
  square(x: number, y: number, size: number, color: number, alpha: number): void;
  shape(points: readonly PixelPoint[], color: number, alpha: number): void;
}

export interface EffectPalette { readonly main: number; readonly light: number; readonly dark: number }

export interface EffectContext {
  readonly from: PixelPoint;
  readonly to: PixelPoint;
  /** Ground line under the target, and how big the target is. */
  readonly floor: number;
  readonly reach: number;
  readonly palette: EffectPalette;
  readonly count: number;
  readonly power: 1 | 2 | 3 | 4;
  readonly seed: number;
  readonly direction: -1 | 1;
}

type Motif = (brush: EffectBrush, c: EffectContext, t: number) => void;

const TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (t: number): number => Math.max(0, Math.min(1, t));
const out = (t: number): number => 1 - (1 - t) ** 3;
const fade = (t: number, from = 0.6): number => t < from ? 1 : Math.max(0, 1 - (t - from) / (1 - from));
const chance = (c: EffectContext, i: number, k: number): number => (artNoise(i, k, c.seed) % 1000) / 1000;
/** Each of several pieces runs its own later slice of the whole. */
const stagger = (t: number, i: number, count: number, overlap = 0.6): number =>
  clamp((t - (count > 1 ? i / (count - 1) : 0) * (1 - overlap)) / overlap);

function flight(c: EffectContext, t: number, arc: number, side = 0): PixelPoint {
  const dx = c.to.x - c.from.x, dy = c.to.y - c.from.y, length = Math.hypot(dx, dy) || 1;
  const swing = Math.sin(t * Math.PI);
  return { x: mix(c.from.x, c.to.x, t) - dy / length * side * swing, y: mix(c.from.y, c.to.y, t) - arc * swing + dx / length * side * swing };
}

function star(b: EffectBrush, x: number, y: number, radius: number, points: number, turn: number, color: number, alpha: number): void {
  b.shape(Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? radius * 0.36 : radius, a = turn + i * Math.PI / points;
    return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
  }), color, alpha);
}

function bolt(b: EffectBrush, a: PixelPoint, z: PixelPoint, c: EffectContext, salt: number, width: number, alpha: number): void {
  let last = a;
  const steps = 7;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, wild = i === steps ? 0 : 1;
    const next = { x: mix(a.x, z.x, t) + (chance(c, i, salt) - 0.5) * 34 * wild, y: mix(a.y, z.y, t) + (chance(c, i, salt + 9) - 0.5) * 26 * wild };
    b.ray(last.x, last.y, next.x, next.y, width * 3, c.palette.main, alpha * 0.35);
    b.ray(last.x, last.y, next.x, next.y, width, c.palette.light, alpha);
    last = next;
  }
}

function crescent(b: EffectBrush, x: number, y: number, radius: number, angle: number, sweep: number, width: number, color: number, alpha: number): void {
  const points: PixelPoint[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = angle + sweep * (i / 10 - 0.5);
    points.push({ x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius * 0.8 });
  }
  for (let i = 10; i >= 0; i--) {
    const a = angle + sweep * (i / 10 - 0.5), r = radius - width * Math.sin(i / 10 * Math.PI);
    points.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.8 });
  }
  b.shape(points, color, alpha);
}

/** How an action gets from the actor to its target. Progress one is the moment of contact. */
export const TRAVELS = {
  none: () => undefined,
  bolt: (b, c, t) => {
    const size = 5 + c.power * 3;
    for (let i = 9; i >= 0; i--) {
      const at = flight(c, clamp(t - i * 0.028), 14);
      b.glow(at.x, at.y, size * (1.5 - i * 0.1), c.palette.main, 0.5 - i * 0.045);
      b.square(at.x + (chance(c, i, 2) - 0.5) * size, at.y + (chance(c, i, 3) - 0.5) * size, 2 + (i % 3), i < 4 ? c.palette.light : c.palette.main, 0.9 - i * 0.08);
    }
    const head = flight(c, t, 14);
    b.glow(head.x, head.y, size, c.palette.light, 0.95);
  },
  darts: (b, c, t) => {
    for (let i = 0; i < c.count; i++) {
      const own = stagger(t, i, c.count), spread = (i - (c.count - 1) / 2) * 16;
      if (own <= 0 || own >= 1) continue;
      const at = flight(c, own, 6, spread), tail = flight(c, Math.max(0, own - 0.11), 6, spread);
      b.ray(tail.x, tail.y, at.x, at.y, 7, c.palette.main, 0.4);
      b.ray(tail.x, tail.y, at.x, at.y, 2, c.palette.light, 1);
      star(b, at.x, at.y, 5, 4, own * 6, c.palette.light, 1);
    }
  },
  arrows: (b, c, t) => {
    for (let i = 0; i < c.count; i++) {
      const own = stagger(t, i, c.count, 0.7), at = flight(c, own, 26 + i * 6), tail = flight(c, Math.max(0, own - 0.13), 26 + i * 6);
      if (own <= 0 || own >= 1) continue;
      b.ray(tail.x, tail.y, at.x, at.y, 2, 0xc9a36b, 1);
      b.ray(tail.x, tail.y + 1, at.x, at.y + 1, 5, c.palette.main, 0.35);
      b.square(at.x, at.y, 4, c.palette.light, 1);
    }
  },
  orbs: (b, c, t) => {
    for (let i = 0; i < c.count; i++) {
      const own = stagger(t, i, c.count, 0.75), side = (i % 2 ? 1 : -1) * (24 + i * 9);
      for (let k = 4; k >= 0; k--) {
        const at = flight(c, clamp(own - k * 0.05), 10, side);
        if (own < 1) b.glow(at.x, at.y, 9 - k * 1.3, k ? c.palette.main : c.palette.light, 0.75 - k * 0.14);
      }
    }
  },
  beam: (b, c, t) => {
    const tip = flight(c, out(t), 0), width = (4 + c.power * 3) * (0.8 + Math.sin(t * 40) * 0.2);
    b.ray(c.from.x, c.from.y, tip.x, tip.y, width * 2.6, c.palette.main, 0.28);
    b.ray(c.from.x, c.from.y, tip.x, tip.y, width * 1.3, c.palette.main, 0.6);
    b.ray(c.from.x, c.from.y, tip.x, tip.y, width * 0.5, c.palette.light, 1);
    b.glow(tip.x, tip.y, width * 2, c.palette.light, 0.8);
    for (let i = 0; i < c.count * 2; i++) {
      const at = flight(c, (chance(c, i, 5) + t) % 1 * out(t), 0, Math.sin(i * 2 + t * 18) * width);
      b.square(at.x, at.y, 3, c.palette.light, 0.8);
    }
  },
  lightning: (b, c, t) => {
    if (t < 0.45) { b.glow(c.from.x, c.from.y, 8 + t * 34, c.palette.main, t); return; }
    const flick = Math.floor(t * 14);
    for (let i = 0; i < c.count; i++) bolt(b, c.from, c.to, c, flick * 7 + i * 31, 2 + c.power * 0.6, 1 - i * 0.18);
  },
  storm: (b, c, t) => {
    for (let i = 0; i < 6; i++) b.glow(c.to.x + (i - 2.5) * 22, c.floor - 190 + (i % 2) * 10, 26, c.palette.dark, 0.5 * clamp(t * 3));
    if (t < 0.4) return;
    const flick = Math.floor(t * 12);
    for (let i = 0; i < c.count; i++) {
      bolt(b, { x: c.to.x + (i - (c.count - 1) / 2) * 34, y: c.floor - 190 }, { x: c.to.x + (i - (c.count - 1) / 2) * 20, y: c.floor }, c, flick * 5 + i * 17, 3, 1);
    }
  },
  meteors: (b, c, t) => {
    for (let i = 0; i < c.count; i++) {
      const own = stagger(t, i, c.count, 0.55), land = c.to.x + (chance(c, i, 1) - 0.5) * c.reach * 2.6;
      if (own <= 0) continue;
      const x = land - c.direction * (1 - own) * 170, y = c.floor - (1 - own) * 300, size = 7 + c.power * 2;
      if (own >= 1) { b.glow(land, c.floor, 26, c.palette.main, 0.7 * (1 - t)); continue; }
      for (let k = 7; k > 0; k--) b.glow(x - c.direction * k * 8, y - k * 14, size * (1.5 - k * 0.14), k < 3 ? c.palette.light : c.palette.main, 0.6 - k * 0.07);
      star(b, x, y, size, 5, i + own * 5, c.palette.dark, 1);
      b.glow(x, y, size, c.palette.light, 0.8);
    }
  },
  hail: (b, c, t) => {
    for (let i = 0; i < c.count * 5; i++) {
      const own = stagger(t, i, c.count * 5, 0.4), x = c.to.x + (chance(c, i, 1) - 0.5) * c.reach * 3 - (1 - own) * 40 * c.direction, y = c.floor - (1 - own) * 230;
      if (own <= 0 || own >= 1) continue;
      const s = 3 + chance(c, i, 4) * 5;
      b.shape([{ x, y: y - s * 2 }, { x: x + s, y }, { x, y: y + s * 2 }, { x: x - s, y }], c.palette.light, 0.95);
      b.ray(x - c.direction * 6, y - 26, x, y, 2, c.palette.main, 0.5);
    }
  },
  crawl: (b, c, t) => {
    const n = 12;
    for (let i = 0; i <= n; i++) {
      const at = i / n;
      if (at > t) break;
      const age = clamp((t - at) * 3), x = mix(c.from.x, c.to.x, at), y = mix(c.from.y + 30, c.floor, at);
      const h = (12 + chance(c, i, 6) * 14 + c.power * 3) * Math.sin(Math.min(1, age + 0.15) * Math.PI * 0.9);
      b.shape([{ x: x - 6, y }, { x: x + (chance(c, i, 7) - 0.5) * 10, y: y - h }, { x: x + 6, y }], i % 2 ? c.palette.main : c.palette.dark, 1);
      b.square(x, y - h * 1.2, 3, c.palette.light, 1 - age);
    }
  },
  cone: (b, c, t) => {
    const n = 26 + c.power * 8;
    for (let i = 0; i < n; i++) {
      const own = clamp(t * 1.5 - chance(c, i, 1) * 0.5);
      if (own <= 0) continue;
      const at = flight(c, own, 0), spread = (chance(c, i, 2) - 0.5) * c.reach * 1.9 * own;
      b.glow(at.x, at.y + spread, 5 + own * (6 + c.power * 2), i % 3 ? c.palette.main : c.palette.light, 0.55 * fade(own, 0.7));
      if (i % 2) b.square(at.x, at.y + spread, 3, c.palette.light, fade(own, 0.7));
    }
  },
  crescents: (b, c, t) => {
    for (let i = 0; i < c.count; i++) {
      const own = stagger(t, i, c.count, 0.7), at = flight(c, own, 0, (i - (c.count - 1) / 2) * 14);
      if (own <= 0 || own >= 1) continue;
      crescent(b, at.x - c.direction * 16, at.y, 26, c.direction > 0 ? 0 : Math.PI, 2.1, 11, c.palette.main, 0.8);
      crescent(b, at.x - c.direction * 14, at.y, 24, c.direction > 0 ? 0 : Math.PI, 1.8, 5, c.palette.light, 1);
    }
  },
  spin: (b, c, t) => {
    const at = flight(c, t, 34), turn = t * 22;
    for (let i = 0; i < c.count + 1; i++) crescent(b, at.x, at.y, 15, turn + i * TAU / (c.count + 1), 1.5, 9, i % 2 ? c.palette.main : c.palette.light, 1);
    b.ring(at.x, at.y, 17, 14, 2, c.palette.main, 0.5);
  },
  whip: (b, c, t) => {
    let last = c.from;
    const length = out(t);
    for (let i = 1; i <= 16; i++) {
      const own = i / 16 * length, next = flight(c, own, 24 * Math.sin(own * 7 + t * 5) * (1 - own));
      b.ray(last.x, last.y, next.x, next.y, 4, c.palette.dark, 1);
      b.ray(last.x, last.y - 1, next.x, next.y - 1, 2, c.palette.main, 1);
      if (i % 3 === 0) b.shape([{ x: next.x - 3, y: next.y }, { x: next.x, y: next.y - 7 }, { x: next.x + 3, y: next.y }], c.palette.light, 1);
      last = next;
    }
  },
  notes: (b, c, t) => {
    for (let i = 0; i < c.count; i++) {
      const own = stagger(t, i, c.count, 0.7), at = flight(c, own, 10 + Math.sin(own * 12 + i) * 14, (i % 2 ? 1 : -1) * 12);
      if (own <= 0 || own >= 1) continue;
      b.glow(at.x, at.y, 10, c.palette.main, 0.4);
      b.shape([{ x: at.x - 4, y: at.y }, { x: at.x, y: at.y - 3 }, { x: at.x + 3, y: at.y }, { x: at.x - 1, y: at.y + 3 }], c.palette.light, 1);
      b.ray(at.x + 2, at.y, at.x + 2, at.y - 13, 2, c.palette.light, 1);
      b.ray(at.x + 2, at.y - 13, at.x + 8, at.y - 9, 2, c.palette.light, 1);
    }
  },
  swarm: (b, c, t) => {
    for (let i = 0; i < 18 + c.count * 4; i++) {
      const own = clamp(t * 1.4 - chance(c, i, 1) * 0.4), at = flight(c, own, 18 * chance(c, i, 2), (chance(c, i, 3) - 0.5) * 80);
      if (own <= 0 || own >= 1) continue;
      b.square(at.x + Math.sin(t * 30 + i) * 4, at.y + Math.cos(t * 26 + i) * 4, 3 + (i % 3), i % 2 ? c.palette.main : c.palette.dark, 0.95);
    }
  },
  dash: (b, c, t) => {
    for (let i = 0; i < 6 + c.count; i++) {
      const y = c.to.y - c.reach + chance(c, i, 1) * c.reach * 2, head = mix(c.from.x, c.to.x, out(t)), length = 40 + chance(c, i, 2) * 60;
      b.ray(head - c.direction * length, y, head, y, 2, i % 2 ? c.palette.main : c.palette.light, 0.7 * (1 - t * 0.6));
    }
  },
  shadow: (b, c, t) => {
    for (let i = 0; i < 9; i++) {
      const own = clamp(t * 1.2 - i * 0.03), x = mix(c.from.x, c.to.x, own), y = mix(c.from.y + 34, c.floor, own);
      b.shape(Array.from({ length: 8 }, (_, k) => ({ x: x + Math.cos(k / 8 * TAU) * (22 - i), y: y + Math.sin(k / 8 * TAU) * (6 - i * 0.4) })), c.palette.dark, 0.3);
    }
    if (t > 0.6) for (const side of [-4, 4]) b.square(c.to.x + side, c.floor - 40 * (t - 0.6), 3, c.palette.light, 1);
  },
  wave: (b, c, t) => {
    const x = mix(c.from.x, c.to.x, t), h = 30 + c.power * 14;
    for (let i = 0; i < 9; i++) {
      const back = x - c.direction * i * 9, tall = h * Math.sin((1 - i / 9) * Math.PI * 0.5) * Math.min(1, t * 3);
      b.shape([{ x: back - 8, y: c.floor + 6 }, { x: back + c.direction * 7, y: c.floor - tall }, { x: back + 8, y: c.floor + 6 }], i % 2 ? c.palette.main : c.palette.dark, 0.85);
      b.square(back + c.direction * 8, c.floor - tall - 3, 4, c.palette.light, 0.9);
    }
  },
} as const satisfies Readonly<Record<string, Motif>>;

/** What happens on the target from the moment of contact. */
export const IMPACTS = {
  burst: (b, c, t) => {
    const r = c.reach * (0.4 + c.power * 0.4);
    b.glow(c.to.x, c.to.y, r * (0.7 + out(t) * 0.8), c.palette.main, 0.7 * (1 - t));
    b.glow(c.to.x, c.to.y, r * 0.6 * (1 - t * 0.5), c.palette.light, fade(t, 0.2));
    for (let i = 0; i < 12 + c.power * 8; i++) {
      const a = chance(c, i, 1) * TAU, d = r * out(t) * (0.5 + chance(c, i, 2)), s = (3 + chance(c, i, 3) * 6) * (1 - t * 0.7);
      b.square(c.to.x + Math.cos(a) * d, c.to.y + Math.sin(a) * d * 0.8 + t * t * 22, s, i % 3 === 0 ? c.palette.light : i % 3 === 1 ? c.palette.main : c.palette.dark, fade(t, 0.4));
    }
    b.ring(c.to.x, c.floor, r * out(t) * 1.4, r * out(t) * 0.36, 4 * (1 - t) + 1, c.palette.light, 1 - t);
  },
  shards: (b, c, t) => {
    const n = 5 + c.power * 2, grow = out(Math.min(1, t * 2.6));
    for (let i = 0; i < n; i++) {
      const x = c.to.x + (i - (n - 1) / 2) * c.reach * 2 / n, h = (c.reach * 0.7 + chance(c, i, 1) * c.reach) * grow, w = 5 + c.power, lean = (chance(c, i, 2) - 0.5) * 16;
      b.shape([{ x: x - w, y: c.floor + 3 }, { x: x + lean - 1, y: c.floor - h }, { x: x + 1, y: c.floor + 3 }], c.palette.light, fade(t, 0.55) * 0.95);
      b.shape([{ x: x + 1, y: c.floor + 3 }, { x: x + lean - 1, y: c.floor - h }, { x: x + w, y: c.floor + 3 }], c.palette.main, fade(t, 0.55) * 0.95);
    }
    if (t > 0.5) for (let i = 0; i < 14; i++) b.square(c.to.x + (chance(c, i, 5) - 0.5) * c.reach * 3 * t, c.floor - chance(c, i, 6) * c.reach * 1.6 + (t - 0.5) * 60, 3, c.palette.light, 1 - t);
  },
  sparks: (b, c, t) => {
    const flick = Math.floor(t * 9);
    for (let i = 0; i < 4 + c.power * 2; i++) {
      const a = chance(c, i, flick) * TAU, d = c.reach * (0.7 + chance(c, i, flick + 3) * 0.7);
      bolt(b, c.to, { x: c.to.x + Math.cos(a) * d, y: c.to.y + Math.sin(a) * d }, c, flick * 11 + i, 1.4, 1 - t);
    }
    b.glow(c.to.x, c.to.y, c.reach * (1 - t * 0.6), c.palette.light, 0.6 * (1 - t));
  },
  nova: (b, c, t) => {
    for (let i = 0; i < c.count + 1; i++) {
      const own = clamp(t * 1.5 - i * 0.2), r = c.reach * (0.4 + out(own) * (1 + c.power * 0.3));
      if (own > 0) b.ring(c.to.x, c.floor, r, r * 0.3, 5 * (1 - own) + 1, i % 2 ? c.palette.main : c.palette.light, 1 - own);
    }
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU, r = c.reach * (0.4 + out(t) * 1.2);
      b.square(c.to.x + Math.cos(a) * r, c.floor + Math.sin(a) * r * 0.3 - Math.sin(t * Math.PI) * 26, 4, c.palette.main, 1 - t);
    }
  },
  pillar: (b, c, t) => {
    const w = c.reach * (0.45 + c.power * 0.14) * Math.sin(Math.min(1, t * 1.6 + 0.2) * Math.PI) ** 0.5 || 0, top = c.floor - 330;
    for (const [scale, color, alpha] of [[2, c.palette.main, 0.24], [1.2, c.palette.main, 0.42], [0.55, c.palette.light, 0.85]] as const) b.ray(c.to.x, top, c.to.x, c.floor, w * scale, color, alpha * fade(t, 0.5));
    b.ring(c.to.x, c.floor, w * 1.5, w * 0.4, 3, c.palette.light, fade(t, 0.5));
    for (let i = 0; i < 10 + c.power * 4; i++) b.square(c.to.x + (chance(c, i, 1) - 0.5) * w * 2.4, c.floor - ((chance(c, i, 2) + t) % 1) * 150, 3 + i % 2, c.palette.light, fade(t, 0.6));
  },
  cross: (b, c, t) => {
    const s = c.reach * (0.6 + out(t) * 0.5), a = fade(t, 0.4), y = c.to.y - 4;
    b.glow(c.to.x, y, s * 1.3, c.palette.main, 0.5 * a);
    for (const [w, color] of [[20, c.palette.main], [9, c.palette.light]] as const) {
      b.ray(c.to.x, y - s * 0.8, c.to.x, y + s * 0.8, w, color, a);
      b.ray(c.to.x - s * 0.8, y, c.to.x + s * 0.8, y, w, color, a);
    }
  },
  slashes: (b, c, t) => {
    for (let i = 0; i < c.count; i++) {
      const own = clamp(t * (1 + c.count * 0.25) - i * 0.25);
      if (own <= 0 || own >= 1) continue;
      const a = (chance(c, i, 1) * 0.9 + (i % 2 ? 0.5 : -0.95)) * c.direction, length = c.reach * (0.9 + c.power * 0.18), run = out(own);
      const dx = Math.cos(a) * length, dy = Math.sin(a) * length, x = c.to.x, y = c.to.y;
      const w = (3 + c.power * 1.6) * (1 - own);
      b.shape([{ x: x - dx, y: y - dy }, { x: x + dy / length * w, y: y - dx / length * w }, { x: x - dx + dx * 2 * run, y: y - dy + dy * 2 * run }, { x: x - dy / length * w, y: y + dx / length * w }], c.palette.light, 1);
      b.ray(x - dx, y - dy, x - dx + dx * 2 * run, y - dy + dy * 2 * run, w * 3, c.palette.main, 0.45 * (1 - own));
      for (let k = 0; k < 4; k++) b.square(x - dx + dx * 2 * run + (chance(c, k, i) - 0.5) * 24, y - dy + dy * 2 * run + (chance(c, k, i + 5) - 0.5) * 24, 3, c.palette.light, 1 - own);
    }
  },
  claws: (b, c, t) => {
    for (let i = 0; i < c.count; i++) {
      const off = (i - (c.count - 1) / 2) * 12, run = out(Math.min(1, t * 2)), a = fade(t, 0.35), r = c.reach * 0.85;
      const x1 = c.to.x + off - c.direction * r * 0.6, y1 = c.to.y - r, x2 = mix(x1, c.to.x + off + c.direction * r * 0.5, run), y2 = mix(y1, c.to.y + r * 0.8, run);
      b.ray(x1, y1, x2, y2, 9, c.palette.dark, a * 0.5);
      b.shape([{ x: x1, y: y1 }, { x: (x1 + x2) / 2 + 4, y: (y1 + y2) / 2 }, { x: x2, y: y2 }, { x: (x1 + x2) / 2 - 3, y: (y1 + y2) / 2 }], i % 2 ? c.palette.main : c.palette.light, a);
    }
  },
  bite: (b, c, t) => {
    for (let snap = 0; snap < Math.min(3, c.count); snap++) {
      const own = clamp(t * (0.7 + c.count * 0.4) - snap * 0.42);
      if (own <= 0 || own >= 1) continue;
      const gap = c.reach * (own < 0.4 ? 1 - own / 0.4 * 0.95 : 0.05), a = fade(own, 0.6), w = c.reach * 0.85, x0 = c.to.x + (chance(c, snap, 1) - 0.5) * 24;
      for (const side of [-1, 1]) {
        const y = c.to.y + side * (gap + 9);
        b.ray(x0 - w, y + side * 5, x0 + w, y + side * 5, 7, c.palette.dark, a);
        for (let i = 0; i < 6; i++) {
          const x = x0 - w + (i + 0.5) * w / 3;
          b.shape([{ x: x - 7, y: y + side * 4 }, { x: x + 7, y: y + side * 4 }, { x, y: y - side * 15 }], c.palette.light, a);
        }
      }
    }
  },
  skull: (b, c, t) => {
    const s = c.reach * (0.4 + out(t) * 0.35), y = c.to.y - 10 - t * 26, a = fade(t, 0.4) * 0.92, x = c.to.x;
    b.glow(x, y, s * 1.8, c.palette.main, 0.5 * a);
    b.shape([{ x: x - s, y: y - s * 0.3 }, { x: x - s * 0.6, y: y - s }, { x: x + s * 0.6, y: y - s }, { x: x + s, y: y - s * 0.3 }, { x: x + s * 0.7, y: y + s * 0.4 }, { x: x + s * 0.45, y: y + s }, { x: x - s * 0.45, y: y + s }, { x: x - s * 0.7, y: y + s * 0.4 }], c.palette.light, a);
    for (const side of [-1, 1]) b.shape([{ x: x + side * s * 0.15, y: y - s * 0.05 }, { x: x + side * s * 0.65, y: y - s * 0.35 }, { x: x + side * s * 0.6, y: y + s * 0.2 }], c.palette.dark, a);
    for (let i = -1; i <= 1; i++) b.ray(x + i * s * 0.22, y + s * 0.55, x + i * s * 0.22, y + s, 2, c.palette.dark, a);
  },
  vortex: (b, c, t) => {
    for (let i = 0; i < 26 + c.power * 8; i++) {
      const own = (chance(c, i, 1) + t * 1.6) % 1, r = c.reach * (1.5 + c.power * 0.15) * (1 - own), a = i * 2.4 + own * 7;
      b.square(c.to.x + Math.cos(a) * r, c.to.y + Math.sin(a) * r * 0.62, 3 + own * 3, i % 3 ? c.palette.main : c.palette.light, fade(t, 0.6) * own);
    }
    b.shape(Array.from({ length: 12 }, (_, i) => ({ x: c.to.x + Math.cos(i / 12 * TAU) * c.reach * 0.5 * Math.sin(t * Math.PI), y: c.to.y + Math.sin(i / 12 * TAU) * c.reach * 0.4 * Math.sin(t * Math.PI) })), c.palette.dark, 0.75);
  },
  drain: (b, c, t) => {
    for (let i = 0; i < 14 + c.count * 3; i++) {
      const own = clamp(t * 1.6 - chance(c, i, 1) * 0.6), at = flight(c, 1 - own, 30 * chance(c, i, 2), (chance(c, i, 3) - 0.5) * 70);
      if (own > 0 && own < 1) { b.glow(at.x, at.y, 7, c.palette.main, 0.6); b.square(at.x, at.y, 4, c.palette.light, 1); }
    }
    b.glow(c.from.x, c.from.y, 26 * t, c.palette.main, 0.5 * (1 - t));
  },
  splash: (b, c, t) => {
    for (let i = 0; i < 16 + c.power * 6; i++) {
      const vx = (chance(c, i, 1) - 0.5) * c.reach * 3.2, vy = 70 + chance(c, i, 2) * 80, s = (4 + chance(c, i, 3) * 5) * (1 - t * 0.5);
      b.shape([{ x: c.to.x + vx * t, y: c.to.y - vy * t + 170 * t * t - s * 1.6 }, { x: c.to.x + vx * t + s, y: c.to.y - vy * t + 170 * t * t }, { x: c.to.x + vx * t, y: c.to.y - vy * t + 170 * t * t + s }, { x: c.to.x + vx * t - s, y: c.to.y - vy * t + 170 * t * t }], i % 3 ? c.palette.main : c.palette.light, fade(t, 0.65));
    }
    b.ring(c.to.x, c.floor, c.reach * out(t) * 1.2, c.reach * out(t) * 0.32, 3, c.palette.light, 1 - t);
  },
  spores: (b, c, t) => {
    for (let i = 0; i < 20 + c.power * 5; i++) {
      const a = chance(c, i, 1) * TAU, r = c.reach * (0.3 + chance(c, i, 2) * out(t)), size = 4 + chance(c, i, 3) * 9 * out(t);
      b.glow(c.to.x + Math.cos(a) * r, c.to.y + Math.sin(a) * r * 0.7 - t * 30, size * 1.5, i % 2 ? c.palette.main : c.palette.dark, 0.5 * (1 - t));
      if (i % 3 === 0) b.ring(c.to.x + Math.cos(a) * r, c.to.y + Math.sin(a) * r * 0.7 - t * 44, size * 0.6, size * 0.6, 1, c.palette.light, 1 - t);
    }
  },
  quake: (b, c, t) => {
    for (let i = 0; i < 8 + c.power * 4; i++) {
      const x = c.to.x + (chance(c, i, 1) - 0.5) * c.reach * 3, up = Math.sin(clamp(t * 1.3 - chance(c, i, 2) * 0.3) * Math.PI) * (26 + c.power * 14) * chance(c, i, 3), s = 4 + chance(c, i, 4) * (4 + c.power * 2);
      b.shape([{ x: x - s, y: c.floor - up }, { x: x - s * 0.4, y: c.floor - up - s }, { x: x + s, y: c.floor - up - s * 0.6 }, { x: x + s * 0.7, y: c.floor - up + s * 0.5 }], i % 2 ? c.palette.main : c.palette.dark, fade(t, 0.7));
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5 + chance(c, i, 8) * 0.1) * TAU, r = c.reach * 1.5 * out(t);
      b.ray(c.to.x, c.floor, c.to.x + Math.cos(a) * r, c.floor + Math.sin(a) * r * 0.28, 3, c.palette.light, 0.8 * (1 - t));
    }
  },
  bloom: (b, c, t) => {
    for (let i = 0; i < 16 + c.power * 4; i++) {
      const a = i * 2.4 + t * 4.4, r = c.reach * (0.45 + 0.4 * chance(c, i, 1)), y = c.floor - ((chance(c, i, 2) + t) % 1) * c.reach * 2.3, s = 4 + i % 3;
      b.shape([{ x: c.to.x + Math.cos(a) * r - s, y }, { x: c.to.x + Math.cos(a) * r, y: y - s }, { x: c.to.x + Math.cos(a) * r + s, y }, { x: c.to.x + Math.cos(a) * r, y: y + s * 0.6 }], i % 2 ? c.palette.main : c.palette.light, fade(t, 0.6));
    }
    b.glow(c.to.x, c.to.y, c.reach, c.palette.main, 0.32 * Math.sin(t * Math.PI));
  },
  runes: (b, c, t) => {
    const r = c.reach * 1.25 * out(Math.min(1, t * 2)), a = fade(t, 0.6);
    b.ring(c.to.x, c.floor, r, r * 0.32, 3, c.palette.main, a);
    b.ring(c.to.x, c.floor, r * 0.7, r * 0.22, 2, c.palette.light, a);
    for (let i = 0; i < c.count + 4; i++) {
      const spin = i / (c.count + 4) * TAU + t * 3, x = c.to.x + Math.cos(spin) * r * 0.85, y = c.floor + Math.sin(spin) * r * 0.27 - t * 12;
      b.ray(x - 3, y, x + 3, y - 9, 2, c.palette.light, a);
      b.ray(x + 3, y, x - 2, y - 7, 2, c.palette.main, a);
    }
    for (let i = 0; i < 8; i++) b.square(c.to.x + (chance(c, i, 1) - 0.5) * r * 1.6, c.floor - ((chance(c, i, 2) + t) % 1) * c.reach * 2, 3, c.palette.light, a);
  },
  eye: (b, c, t) => {
    const open = Math.sin(t * Math.PI), w = c.reach * 0.95, h = c.reach * 0.55 * open, y = c.to.y - c.reach * 0.7;
    b.glow(c.to.x, y, w * 1.2, c.palette.main, 0.5 * open);
    b.shape([{ x: c.to.x - w, y }, { x: c.to.x - w * 0.4, y: y - h }, { x: c.to.x + w * 0.4, y: y - h }, { x: c.to.x + w, y }, { x: c.to.x + w * 0.4, y: y + h }, { x: c.to.x - w * 0.4, y: y + h }], c.palette.light, 0.9 * open);
    star(b, c.to.x, y, h * 0.95, 4 + c.count, t * 5, c.palette.main, open);
    b.shape([{ x: c.to.x - 4, y }, { x: c.to.x, y: y - h * 0.9 }, { x: c.to.x + 4, y }, { x: c.to.x, y: y + h * 0.9 }], c.palette.dark, open);
  },
  web: (b, c, t) => {
    const r = c.reach * 1.1 * out(Math.min(1, t * 3)), a = fade(t, 0.65), n = 8;
    for (let i = 0; i < n; i++) {
      const p = i / n * TAU, q = (i + 1) / n * TAU;
      b.ray(c.to.x, c.to.y, c.to.x + Math.cos(p) * r, c.to.y + Math.sin(p) * r, 1, c.palette.light, a);
      for (const k of [0.35, 0.65, 0.95]) b.ray(c.to.x + Math.cos(p) * r * k, c.to.y + Math.sin(p) * r * k, c.to.x + Math.cos(q) * r * k, c.to.y + Math.sin(q) * r * k, 1.5, c.palette.main, a);
    }
  },
  dome: (b, c, t) => {
    const r = c.reach * 1.25 * out(Math.min(1, t * 2.4)), a = fade(t, 0.55), y = c.to.y;
    b.ring(c.to.x, y, r, r * 1.1, 3, c.palette.light, a);
    b.glow(c.to.x, y, r, c.palette.main, 0.28 * a);
    for (let i = 0; i < 7 + c.count; i++) {
      const p = i * 2.4, d = r * 0.75 * Math.sqrt(chance(c, i, 1)), x0 = c.to.x + Math.cos(p) * d, y0 = y + Math.sin(p) * d;
      for (let k = 0; k < 6; k++) b.ray(x0 + Math.cos(k * TAU / 6) * 9, y0 + Math.sin(k * TAU / 6) * 9, x0 + Math.cos((k + 1) * TAU / 6) * 9, y0 + Math.sin((k + 1) * TAU / 6) * 9, 1, c.palette.light, a * (0.4 + 0.6 * Math.abs(Math.sin(t * 6 + i))));
    }
  },
  aura: (b, c, t) => {
    for (let i = 0; i < 12 + c.count * 3; i++) {
      const x = c.to.x + (chance(c, i, 1) - 0.5) * c.reach * 1.9, own = (chance(c, i, 2) + t * 1.7) % 1, y = c.floor - own * c.reach * 2.4, h = 15 + c.power * 5;
      b.shape([{ x: x - 5, y }, { x: x + Math.sin(i + t * 9) * 4, y: y - h * (1 - own * 0.5) }, { x: x + 5, y }], i % 3 ? c.palette.main : c.palette.light, 0.8 * (1 - own) * fade(t, 0.6));
    }
    b.ring(c.to.x, c.floor, c.reach, c.reach * 0.27, 3, c.palette.light, fade(t, 0.5));
  },
  tomb: (b, c, t) => {
    const w = c.reach * 0.95, h = c.reach * 2.2 * out(Math.min(1, t * 2.6)), a = 0.62 * fade(t, 0.66), x = c.to.x, y = c.floor + 4;
    b.shape([{ x: x - w, y }, { x: x - w * 0.8, y: y - h * 0.85 }, { x: x - w * 0.1, y: y - h }, { x: x + w * 0.7, y: y - h * 0.9 }, { x: x + w, y }], c.palette.main, a);
    b.shape([{ x: x - w * 0.8, y: y - h * 0.85 }, { x: x - w * 0.1, y: y - h }, { x: x - w * 0.3, y }, { x: x - w, y }], c.palette.light, a * 0.8);
    if (t > 0.66) for (let i = 0; i < 20; i++) b.square(x + (chance(c, i, 1) - 0.5) * w * 2 * (1 + t), y - chance(c, i, 2) * h + (t - 0.66) * 120, 5, c.palette.light, 1 - t);
  },
  bell: (b, c, t) => {
    const swing = Math.sin(t * 16) * (1 - t) * 0.35, a = fade(t, 0.5), top = c.to.y - c.reach * 1.7, s = c.reach * 0.55;
    const at = (x: number, y: number): PixelPoint => ({ x: c.to.x + x * Math.cos(swing) - y * Math.sin(swing), y: top + x * Math.sin(swing) + y * Math.cos(swing) });
    b.shape([at(-s * 0.3, 0), at(s * 0.3, 0), at(s * 0.55, s), at(s, s * 1.5), at(-s, s * 1.5), at(-s * 0.55, s)], c.palette.main, a);
    b.shape([at(-s * 0.3, 0), at(-s * 0.05, 0), at(-s * 0.4, s * 1.4), at(-s, s * 1.5), at(-s * 0.55, s)], c.palette.light, a * 0.7);
    for (let i = 0; i < 3; i++) { const own = clamp(t * 1.8 - i * 0.3); if (own > 0) b.ring(c.to.x, top + s, own * c.reach * 2, own * c.reach * 1.6, 2, c.palette.light, 0.7 * (1 - own)); }
  },
  blades: (b, c, t) => {
    const n = c.count + 3, a = fade(t, 0.65);
    for (let i = 0; i < n; i++) {
      const spin = i / n * TAU + t * 8, r = c.reach * 1.1, x = c.to.x + Math.cos(spin) * r, y = c.to.y + Math.sin(spin) * r * 0.42;
      b.shape([{ x, y: y - 17 }, { x: x + 4, y: y + 5 }, { x, y: y + 9 }, { x: x - 4, y: y + 5 }], i % 2 ? c.palette.light : c.palette.main, a);
      b.ray(x, y, c.to.x + Math.cos(spin - 0.5) * r, c.to.y + Math.sin(spin - 0.5) * r * 0.42, 3, c.palette.main, 0.4 * a);
    }
  },
  mark: (b, c, t) => {
    const r = c.reach * (1.7 - out(Math.min(1, t * 2)) * 0.9), a = fade(t, 0.55);
    b.ring(c.to.x, c.to.y, r, r, 2, c.palette.main, a);
    b.ring(c.to.x, c.to.y, r * 0.55, r * 0.55, 2, c.palette.light, a);
    for (let i = 0; i < 4; i++) { const p = i * TAU / 4 + t * 2; b.ray(c.to.x + Math.cos(p) * r * 0.7, c.to.y + Math.sin(p) * r * 0.7, c.to.x + Math.cos(p) * r * 1.25, c.to.y + Math.sin(p) * r * 1.25, 3, c.palette.light, a); }
  },
  cracks: (b, c, t) => {
    const a = fade(t, 0.4);
    b.glow(c.to.x, c.to.y, c.reach * 0.9, c.palette.light, 0.7 * (1 - t) ** 2);
    star(b, c.to.x, c.to.y, c.reach * (0.5 + out(t) * 0.6), 5 + c.count, chance(c, 1, 1) * 3, c.palette.light, 0.85 * (1 - t));
    for (let i = 0; i < 7; i++) {
      let p = c.to; const dir = (i + chance(c, i, 1)) / 7 * TAU;
      for (let k = 1; k <= 3; k++) { const q = { x: p.x + Math.cos(dir + (chance(c, i, k + 1) - 0.5)) * c.reach * 0.4 * out(t), y: p.y + Math.sin(dir + (chance(c, i, k + 1) - 0.5)) * c.reach * 0.4 * out(t) }; b.ray(p.x, p.y, q.x, q.y, 4 - k, c.palette.main, a); p = q; }
    }
  },
  wind: (b, c, t) => {
    for (let i = 0; i < 5 + c.power; i++) {
      const y = c.floor - i * c.reach * 0.42, r = c.reach * (0.4 + i * 0.16), spin = t * 12 + i;
      for (let k = 0; k < 6; k++) { const p = spin + k * 0.32, q = p + 0.32; b.ray(c.to.x + Math.cos(p) * r, y + Math.sin(p) * r * 0.25, c.to.x + Math.cos(q) * r, y + Math.sin(q) * r * 0.25, 4 - k * 0.4, k < 2 ? c.palette.light : c.palette.main, fade(t, 0.6) * (1 - k * 0.12)); }
    }
  },
} as const satisfies Readonly<Record<string, Motif>>;

export type TravelId = keyof typeof TRAVELS;
export type ImpactId = keyof typeof IMPACTS;

/** Light gathering in the actor's hands before anything flies. */
export function drawCharge(brush: EffectBrush, c: EffectContext, feet: number, t: number, circle: boolean): void {
  const a = Math.sin(clamp(t) * Math.PI) ** 0.6 || 0, r = 14 + c.power * 5;
  for (let i = 0; i < 8 + c.power * 5; i++) {
    const angle = chance(c, i, 21) * TAU + t * 3, d = (1 - ((chance(c, i, 22) + t * 1.4) % 1)) * r * 2.2;
    brush.square(c.from.x + Math.cos(angle) * d, c.from.y + Math.sin(angle) * d, 2 + i % 2, i % 2 ? c.palette.main : c.palette.light, a);
  }
  brush.glow(c.from.x, c.from.y, r * (0.4 + t * 0.6), c.palette.main, 0.6 * a);
  if (!circle) return;
  const x = c.from.x - c.direction * 18;
  brush.ring(x, feet, 34 + c.power * 4, 10 + c.power, 2, c.palette.light, a);
  brush.ring(x, feet, 25 + c.power * 3, 7 + c.power, 2, c.palette.main, a);
  for (let i = 0; i < 6; i++) {
    const p = i / 6 * TAU + t * 2.4;
    brush.square(x + Math.cos(p) * (30 + c.power * 4), feet + Math.sin(p) * (8 + c.power), 4, c.palette.light, a);
  }
}

export function createEffectPalette(main: number, light = mixPixelColors(main, 0xffffff, 0.68), dark = mixPixelColors(main, 0x140f28, 0.62)): EffectPalette {
  return { main, light, dark };
}

/** Pixel confetti thrown across the stage by the strongest actions. */
export function drawConfetti(brush: EffectBrush, c: EffectContext, t: number): void {
  for (let i = 0; i < c.power * 16; i++) {
    const angle = chance(c, i, 41) * TAU, speed = c.reach * (1.2 + chance(c, i, 42) * 2.6);
    const x = c.to.x + Math.cos(angle) * speed * out(t), y = c.to.y + Math.sin(angle) * speed * 0.7 * out(t) + t * t * 60;
    brush.square(x, y, 3 + (i % 3) * 2, i % 3 === 0 ? c.palette.light : i % 3 === 1 ? c.palette.main : c.palette.dark, fade(t, 0.5));
  }
}
