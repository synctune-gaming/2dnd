import { artNoise, forEachEllipseSpan, forEachPolygonSpan, mixPixelColors, PixelSurface, type PixelPoint } from "./pixelArt";

/** What a creature or garment is made of; it modulates the light on every shape painted with it. */
export type SculptMaterial = "smooth" | "skin" | "cloth" | "metal" | "fur" | "scales" | "stone" | "bark" | "bone" | "gel" | "mist";

const DITHER = [0, 0.5, 0.75, 0.25] as const;
const TONE_STEPS = 7;
const DEEP = 0x17132f;
const WARM = 0xfff0c8;

/** Hue-shifted ramp: shade sinks to a cool violet, light climbs to a warm cream. */
export function getSculptTone(color: number, tone: number): number {
  const t = Math.max(-1, Math.min(1, tone));
  if (t < 0) return mixPixelColors(color, DEEP, -t * 0.72);
  return mixPixelColors(color, WARM, t * 0.62);
}

function getGrain(material: SculptMaterial, x: number, y: number): number {
  switch (material) {
    case "scales": {
      const row = Math.floor(y / 4);
      const u = (x + (row % 2) * 3) % 6;
      const v = y % 4;
      return v === 3 || (v === 2 && (u === 0 || u === 5)) ? -0.3 : v === 0 && u > 1 && u < 4 ? 0.2 : 0;
    }
    case "fur": {
      const strand = artNoise(x + Math.floor(y / 3), Math.floor((y + x) / 4), 7) % 9;
      return strand === 0 ? 0.34 : strand < 3 ? -0.26 : 0;
    }
    case "stone": {
      const facet = artNoise(Math.floor((x + y % 3) / 6), Math.floor(y / 5), 3) % 5 - 2;
      return facet * 0.11 + (artNoise(x, y, 5) % 23 === 0 ? -0.35 : 0);
    }
    case "bark": {
      const groove = artNoise(x, Math.floor(y / 7), 11) % 5;
      return groove === 0 ? -0.38 : groove === 1 ? 0.18 : 0;
    }
    case "bone": return artNoise(x, y, 13) % 19 === 0 ? -0.28 : 0;
    case "metal": return (x + y) % 11 === 0 ? 0.18 : 0;
    case "cloth": return artNoise(Math.floor(x / 2), Math.floor(y / 9), 17) % 5 === 0 ? -0.14 : 0;
    case "mist": return Math.sin(y * 0.55 + Math.sin(x * 0.3) * 1.6) * 0.16;
    case "gel":
    case "skin":
    case "smooth": return 0;
  }
}

/**
 * Paints lit, rounded pixel-art forms. Callers draw in their own logical units and the
 * density decides how many real pixels each unit gets, so one drawing serves every size.
 */
export class SculptSurface {
  readonly surface: PixelSurface;
  material: SculptMaterial = "smooth";

  constructor(
    readonly width: number, readonly height: number,
    private readonly densityX = 1, private readonly densityY = densityX,
  ) {
    this.surface = new PixelSurface(Math.round(width * densityX), Math.round(height * densityY));
  }

  /** Unlit detail such as an eye or a tooth. */
  pixel(x: number, y: number, color: number, alpha = 255): void { this.rect(x, y, 1, 1, color, alpha); }

  rect(x: number, y: number, width: number, height: number, color: number, alpha = 255): void {
    const left = Math.round(x * this.densityX);
    const top = Math.round(y * this.densityY);
    this.surface.rect(left, top, Math.max(1, Math.round((x + width) * this.densityX) - left),
      Math.max(1, Math.round((y + height) * this.densityY) - top), color, alpha);
  }

  line(x1: number, y1: number, x2: number, y2: number, color: number, thickness = 1): void {
    this.limb(x1, y1, x2, y2, thickness / 2, thickness / 2, color, null);
  }

  /** A tapered, rounded limb; without an outline it blends into what lies below. */
  limb(x1: number, y1: number, x2: number, y2: number, from: number, to: number, color: number, outline: number | null): void {
    this.shape((plot) => {
      const ax = (x1 + 0.5) * this.densityX, ay = (y1 + 0.5) * this.densityY;
      const bx = (x2 + 0.5) * this.densityX, by = (y2 + 0.5) * this.densityY;
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
      for (let step = 0; step <= steps; step++) {
        const t = step / steps;
        const radius = Math.max(0.5, (from + (to - from) * t) * this.densityX);
        const cx = ax + (bx - ax) * t - 0.5, cy = ay + (by - ay) * t - 0.5;
        if (radius < 1) plot(Math.round(cx), Math.round(cy), 1);
        else forEachEllipseSpan(cx, cy, radius, radius, plot);
      }
    }, color, outline);
  }

  polygon(points: readonly PixelPoint[], color: number, outline: number | null = null): void {
    const scaled = points.map(({ x, y }) => ({ x: x * this.densityX, y: y * this.densityY }));
    this.shape((plot) => forEachPolygonSpan(scaled, plot), color, outline);
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, color: number, alpha = 255): void {
    this.surface.ellipse((cx + 0.5) * this.densityX - 0.5, (cy + 0.5) * this.densityY - 0.5,
      rx * this.densityX, ry * this.densityY, color, alpha);
  }

  /** A lit ellipsoid with a selective outline that softens on the bright side. */
  volume(cx: number, cy: number, rx: number, ry: number, color: number, outline: number | null = 0x20252b): void {
    const { surface } = this;
    const x0 = (cx + 0.5) * this.densityX - 0.5, y0 = (cy + 0.5) * this.densityY - 0.5;
    const a = (rx + 0.35) * this.densityX, b = (ry + 0.35) * this.densityY;
    if (outline !== null) {
      forEachEllipseSpan(x0, y0, a + 1, b + 1, (x, y, width) => {
        for (let i = 0; i < width; i++) {
          surface.pixel(x + i, y, (x + i - x0) / a + (y - y0) / b < -0.7 ? mixPixelColors(outline, color, 0.38) : outline);
        }
      });
    }
    forEachEllipseSpan(x0, y0, a, b, (x, y, width) => {
      for (let i = 0; i < width; i++) {
        const nx = (x + i - x0) / a, ny = (y - y0) / b;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const light = -nx * 0.46 - ny * 0.62 + nz * 0.64;
        const bounce = this.material === "gel" ? Math.max(0, nx * 0.4 + ny * 0.8 - 0.25) * 1.3 : Math.max(0, nx * 0.7 + ny * 0.5 - 0.72);
        this.put(x + i, y, color, light * 1.35 - 0.72 + bounce);
      }
    });
    if (this.material === "gel" || this.material === "metal") {
      surface.ellipse(x0 - a * 0.42, y0 - b * 0.5, Math.max(1, a * 0.16), Math.max(1, b * 0.12), getSculptTone(color, 1));
    }
  }

  private put(x: number, y: number, color: number, tone: number): void {
    // Faces and hands stay soft, or their shade reads as dirt at this size.
    const grained = (this.material === "skin" ? tone * 0.5 + 0.06 : tone) + getGrain(this.material, x, y);
    const dither = (DITHER[(x & 1) + (y & 1) * 2]! - 0.375) / TONE_STEPS;
    const stepped = Math.round((grained + dither) * TONE_STEPS / 2) * 2 / TONE_STEPS;
    this.surface.pixel(x, y, getSculptTone(color, stepped), 255);
  }

  /** Lights any drawn mask as if it were round across the light's direction. */
  private shape(draw: (plot: (x: number, y: number, width: number) => void) => void, color: number, outline: number | null): void {
    const { width, height } = this.surface;
    const mask = new Uint8Array(width * height);
    let left = width, right = -1, top = height, bottom = -1;
    draw((x, y, span) => {
      if (y < 0 || y >= height) return;
      const from = Math.max(0, x), to = Math.min(width - 1, x + span - 1);
      if (from > to) return;
      mask.fill(1, y * width + from, y * width + to + 1);
      left = Math.min(left, from); right = Math.max(right, to); top = Math.min(top, y); bottom = Math.max(bottom, y);
    });
    const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height && mask[y * width + x] === 1;
    if (outline !== null) {
      for (let y = top - 1; y <= bottom + 1; y++) {
        for (let x = left - 1; x <= right + 1; x++) {
          if (!inside(x, y) && (inside(x + 1, y) || inside(x - 1, y) || inside(x, y + 1) || inside(x, y - 1))) {
            this.surface.pixel(x, y, inside(x + 1, y + 1) && !inside(x - 1, y) ? mixPixelColors(outline, color, 0.3) : outline);
          }
        }
      }
    }
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        if (!mask[y * width + x]) continue;
        let lit = 0, dark = 0;
        while (lit < 14 && inside(x - lit - 1, y - lit - 1)) lit++;
        while (dark < 14 && inside(x + dark + 1, y + dark + 1)) dark++;
        const thin = lit + dark < 2;
        this.put(x, y, color, thin ? 0 : 0.5 - 1.05 * (lit + 0.5) / (lit + dark + 1));
      }
    }
  }
}

/** Presses a finished figure flat onto the ground, or tips it over sideways. */
export function layDown(source: PixelSurface, place: (x: number, y: number) => PixelPoint): PixelSurface {
  const fallen = new PixelSurface(source.width, source.height);
  for (let y = 0; y < source.height; y++) {
    for (let x = 0; x < source.width; x++) {
      const index = (y * source.width + x) * 4;
      if (!source.pixels[index + 3]) continue;
      const point = place(x, y);
      fallen.pixel(point.x, point.y,
        (source.pixels[index]! << 16) | (source.pixels[index + 1]! << 8) | source.pixels[index + 2]!, source.pixels[index + 3]!);
    }
  }
  return fallen;
}
