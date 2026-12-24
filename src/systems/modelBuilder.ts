import { artNoise, PixelSurface, shadePixelColor as shade } from "./pixelArt";

/** Surfaces share one grey texture, so every solid object of a place draws together. */
export type Material = "plain" | "wood" | "stone" | "metal" | "cloth" | "leaf";
const MATERIALS: readonly Material[] = ["plain", "wood", "stone", "metal", "cloth", "leaf"];
const CELL = 64;
const COLUMNS = 3;
const ROWS = 2;
/** Tiles covered by one material cell; longer faces stretch it. */
const CELL_TILES = 2;

/** Fire and lamps are drawn as light, not as solid shapes. */
export interface ModelFlame {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
}

/** One solid object in tiles: its base is y 0, its front edge z 0, and it reaches back towards -z. */
export interface SolidModel {
  readonly vertices: number[];
  readonly uvs: number[];
  readonly indices: number[];
  readonly colors: number[];
  readonly flames: readonly ModelFlame[];
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}

export interface Turn {
  /** Around the upright axis, leaning sideways, and leaning forward, in radians about the shape's base. */
  readonly spin?: number;
  readonly lean?: number;
  readonly tip?: number;
}

export function createMaterialArt(): PixelSurface {
  const art = new PixelSurface(CELL * COLUMNS, CELL * ROWS);
  MATERIALS.forEach((material, index) => {
    const left = index % COLUMNS * CELL;
    const top = Math.floor(index / COLUMNS) * CELL;
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        const noise = artNoise(x, y, 1601 + index) % 32;
        const tone = material === "wood" ? (y % 8 === 0 ? -44 : artNoise(x >> 3, y, 1607) % 5 * -5)
          : material === "stone" ? ((y % 16 === 0 || (x + (y >> 4) % 2 * 12) % 24 === 0 ? -38 : 0) - noise % 4 * 5)
            : material === "metal" ? (noise > 29 ? -26 : -(y % 32) / 3)
              : material === "cloth" ? ((x + y) % 4 === 0 ? -18 : noise > 28 ? -12 : 0)
                : material === "leaf" ? -(artNoise(x >> 1, y >> 1, 1609) % 6) * 13 : noise > 29 ? -12 : 0;
        art.pixel(left + x, top + y, shade(0xffffff, Math.round(tone)));
      }
    }
  });
  return art;
}

export class ModelBuilder {
  private readonly vertices: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];
  private readonly colors: number[] = [];
  private readonly flames: ModelFlame[] = [];

  private vertex(point: readonly [number, number, number], u: number, v: number, color: number): number {
    this.vertices.push(...point);
    this.uvs.push(u, v);
    this.colors.push(color);
    return this.colors.length - 1;
  }

  private uv(material: Material, along: number, up: number): readonly [number, number] {
    const index = MATERIALS.indexOf(material);
    const inset = 0.5 / CELL;
    const fit = (value: number): number => inset + Math.min(1, Math.max(0, value)) * (1 - inset * 2);
    return [(index % COLUMNS + fit(along)) / COLUMNS, (Math.floor(index / COLUMNS) + 1 - fit(up)) / ROWS];
  }

  /** A flat face from its lower left corner, counter-clockwise as seen from outside. */
  public face(points: readonly (readonly [number, number, number])[], color: number, material: Material = "plain"): this {
    const [a, b, c] = points as readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
    const width = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const height = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]);
    const upright = height > width;
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
    const first = this.colors.length;
    points.forEach((point, index) => {
      const [across, up] = corners[index]!;
      const along = across * width / CELL_TILES;
      const rise = up * height / CELL_TILES;
      const [u, v] = upright ? this.uv(material, rise, along) : this.uv(material, along, rise);
      this.vertex(point, u, v, color);
    });
    for (let index = 2; index < points.length; index++) this.indices.push(first, first + index - 1, first + index);
    return this;
  }

  private turned(x: number, y: number, z: number, turn: Turn): (dx: number, dy: number, dz: number) => readonly [number, number, number] {
    const { spin = 0, lean = 0, tip = 0 } = turn;
    return (dx, dy, dz) => {
      const [x1, y1] = [dx * Math.cos(lean) - dy * Math.sin(lean), dx * Math.sin(lean) + dy * Math.cos(lean)];
      const [y2, z2] = [y1 * Math.cos(tip) - dz * Math.sin(tip), y1 * Math.sin(tip) + dz * Math.cos(tip)];
      return [x + x1 * Math.cos(spin) + z2 * Math.sin(spin), y + y2, z - x1 * Math.sin(spin) + z2 * Math.cos(spin)];
    };
  }

  /** A block around x and z that stands on y; `top` narrows its upper face. */
  public box(x: number, y: number, z: number, width: number, height: number, depth: number, color: number, material: Material = "wood", turn: Turn = {}, top = 1): this {
    const at = this.turned(x, y, z, turn);
    const [w, d, tw, td] = [width / 2, depth / 2, width / 2 * top, depth / 2 * top];
    const low = [at(-w, 0, d), at(w, 0, d), at(w, 0, -d), at(-w, 0, -d)] as const;
    const high = [at(-tw, height, td), at(tw, height, td), at(tw, height, -td), at(-tw, height, -td)] as const;
    for (const [from, to] of [[0, 1], [1, 2], [2, 3], [3, 0]] as const) this.face([low[from], low[to], high[to], high[from]], color, material);
    this.face([high[0], high[1], high[2], high[3]], shade(color, 12), material);
    return this.face([low[3], low[2], low[1], low[0]], color, material);
  }

  /** A gabled block whose ridge runs from left to right. */
  public roof(x: number, y: number, z: number, width: number, height: number, depth: number, color: number, gable = color, material: Material = "wood", turn: Turn = {}): this {
    const at = this.turned(x, y, z, turn);
    const [w, d] = [width / 2, depth / 2];
    const [left, right] = [at(-w, height, 0), at(w, height, 0)];
    this.face([at(-w, 0, d), at(w, 0, d), right, left], color, material);
    this.face([at(w, 0, -d), at(-w, 0, -d), left, right], color, material);
    this.face([at(w, 0, d), at(w, 0, -d), right], gable, material);
    this.face([at(-w, 0, -d), at(-w, 0, d), left], gable, material);
    return this.face([at(-w, 0, -d), at(w, 0, -d), at(w, 0, d), at(-w, 0, d)], gable, material);
  }

  /** A thin upright board cut to a convex outline, facing the lens; `z` is its back. */
  public plate(outline: readonly (readonly [number, number])[], z: number, thickness: number, color: number, material: Material = "wood"): this {
    const area = outline.reduce((sum, [x, y], index) => {
      const [nextX, nextY] = outline[(index + 1) % outline.length]!;
      return sum + x * nextY - nextX * y;
    }, 0);
    const points = area < 0 ? [...outline].reverse() : outline;
    const front = z + thickness;
    const [originX, originY] = [Math.min(...points.map(([x]) => x)), Math.min(...points.map(([, y]) => y))];
    const first = this.colors.length;
    for (const [x, y] of points) {
      const [u, v] = this.uv(material, (x - originX) / CELL_TILES, (y - originY) / CELL_TILES);
      this.vertex([x, y, front], u, v, color);
    }
    for (let index = 2; index < points.length; index++) this.indices.push(first, first + index - 1, first + index);
    points.forEach(([x, y], index) => {
      const [nextX, nextY] = points[(index + 1) % points.length]!;
      this.face([[x, y, z], [nextX, nextY, z], [nextX, nextY, front], [x, y, front]], shade(color, -22), material);
    });
    return this;
  }

  /** Turns an outline of radius and height around an upright axis; `colors` may differ per band. */
  public turn(x: number, y: number, z: number, outline: readonly (readonly [number, number])[], color: number | readonly number[], material: Material = "stone", sides = 10, turn: Turn = {}, smooth = false): this {
    const at = this.turned(x, y, z, turn);
    let along = 0;
    let shared: number | null = null;
    for (let band = 1; band < outline.length; band++) {
      const [lowR, lowY] = outline[band - 1]!;
      const [highR, highY] = outline[band]!;
      const tone = typeof color === "number" ? color : color[Math.min(band - 1, color.length - 1)]!;
      const rise = Math.hypot(highR - lowR, highY - lowY);
      const ring = (radius: number, height: number, up: number): number => {
        const first = this.colors.length;
        for (let side = 0; side <= sides; side++) {
          const angle = side / sides * Math.PI * 2;
          const [u, v] = this.uv(material, side / sides * Math.min(1, Math.max(lowR, highR) * 3), up / CELL_TILES);
          this.vertex(at(Math.sin(angle) * radius, height, Math.cos(angle) * radius), u, v, tone);
        }
        return first;
      };
      const low: number = smooth && shared !== null ? shared : ring(lowR, lowY, along);
      const high = ring(highR, highY, along + rise);
      shared = high;
      along += rise;
      for (let side = 0; side < sides; side++) {
        const [a, b, c, d] = [low + side, low + side + 1, high + side + 1, high + side];
        if (lowR > 0) this.indices.push(a, b, c);
        if (highR > 0) this.indices.push(a, c, d);
      }
    }
    return this;
  }

  public post(x: number, y: number, z: number, radius: number, height: number, color: number, material: Material = "wood", turn: Turn = {}, topRadius = radius, sides = 8): this {
    return this.turn(x, y, z, [[0, 0], [radius, 0], [topRadius, height], [0, height]], color, material, sides, turn);
  }

  public cone(x: number, y: number, z: number, radius: number, height: number, color: number, material: Material = "wood", sides = 8, turn: Turn = {}): this {
    return this.turn(x, y, z, [[0, 0], [radius, 0], [0, height]], color, material, sides, turn);
  }

  public ball(x: number, y: number, z: number, radius: number, color: number, material: Material = "plain", stretch = 1, sides = 8): this {
    const bands = Math.max(4, sides >> 1);
    const outline = Array.from({ length: bands + 1 }, (_value, band) => {
      const angle = band / bands * Math.PI;
      return [Math.max(0, Math.sin(angle)) * radius, -Math.cos(angle) * radius * stretch] as const;
    });
    outline[0] = [0, -radius * stretch];
    outline[bands] = [0, radius * stretch];
    return this.turn(x, y, z, outline, color, material, sides, {}, true);
  }

  public flame(x: number, y: number, z: number, size: number): this {
    this.flames.push({ x, y, z, size });
    return this;
  }

  public build(): SolidModel {
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    this.vertices.forEach((value, index) => {
      low[index % 3] = Math.min(low[index % 3]!, value);
      high[index % 3] = Math.max(high[index % 3]!, value);
    });
    const { vertices, uvs, indices, colors, flames } = this;
    return { vertices, uvs, indices, colors, flames, width: Math.max(-low[0]!, high[0]!) * 2, height: high[1]!, depth: -low[2]! };
  }
}
