import type { WorldCityLandmark } from "../data/worldCityArt";
import { ModelBuilder, type SolidModel } from "./modelBuilder";
import { shadePixelColor as shade } from "./pixelArt";
import { getWorldCityArtProfile } from "./worldCityArt";

const TIMBER = 0x6d5841;
const DARK = 0x2f3a3d;
const FULL = Math.PI * 2;

/** Places the painted silhouette's own pixels on the ground: x across, the foot line as depth. */
class CityBuilder {
  public readonly model = new ModelBuilder();
  private readonly gate: number;
  private readonly front: number;

  public constructor(public readonly width: number, height: number, columns: number,
    public readonly stone: number, public readonly roof: number, public readonly accent: number) {
    this.gate = Math.floor(columns / 2) * 32 + 16;
    this.front = height;
  }

  public x(pixel: number): number {
    return (pixel - this.gate) / 32;
  }

  public z(foot: number): number {
    return Math.min(-0.3, (foot - this.front) / 32);
  }

  public house(x: number, foot: number, width: number, height: number, lift = 0, roof = this.roof): this {
    const [middle, w, wall] = [this.x(x + width / 2), width / 32, height / 32 * 0.62];
    const depth = Math.min(0.62, w * 0.8);
    const z = this.z(foot) - depth / 2;
    this.model.box(middle, lift, z, w, wall, depth, this.stone, "stone").roof(middle, lift + wall, z, w + 0.12, height / 32 * 0.5, depth + 0.14, roof, this.stone);
    this.model.box(middle, lift, z + depth / 2 + 0.01, 0.13, wall * 0.62, 0.02, DARK);
    for (const side of [-1, 1]) this.model.box(middle + side * w * 0.31, lift + wall * 0.42, z + depth / 2 + 0.01, 0.1, 0.12, 0.02, this.accent, "plain");
    return this;
  }

  public tower(x: number, foot: number, height: number, width = 13, spire = false): this {
    const [middle, radius, tall] = [this.x(x + width / 2), width / 64, height / 32];
    const z = this.z(foot) - radius;
    this.model.turn(middle, 0, z, [[0, 0], [radius * 1.12, 0], [radius, 0.12], [radius * 0.92, tall - 0.12], [radius * 1.2, tall], [radius * 1.2, tall + 0.1], [0, tall + 0.1]], this.stone, "stone", 12);
    this.model.box(middle, tall * 0.62, z + radius * 0.96, 0.08, 0.17, 0.03, this.accent, "plain");
    if (spire) this.model.cone(middle, tall + 0.08, z, radius * 1.4, radius * 2.4, this.roof, "wood", 12);
    else for (let merlon = 0; merlon < 6; merlon++) this.model.box(middle + Math.sin(merlon / 6 * FULL) * radius, tall + 0.1, z + Math.cos(merlon / 6 * FULL) * radius, 0.1, 0.1, 0.08, this.stone, "stone", { spin: merlon / 6 * FULL });
    return this;
  }

  public tree(x: number, foot: number, size: number, trunk: number, color: number): this {
    const [middle, z, radius] = [this.x(x), this.z(foot) - 0.2, size / 32];
    this.model.post(middle, 0, z, 0.05 + radius * 0.12, trunk, TIMBER, "wood");
    this.model.ball(middle, trunk + radius * 0.5, z, radius, color, "leaf", 0.85, 10).ball(middle + radius * 0.5, trunk + radius * 0.25, z + radius * 0.3, radius * 0.6, shade(color, 14), "leaf", 0.85);
    this.model.ball(middle - radius * 0.55, trunk + radius * 0.2, z + radius * 0.2, radius * 0.62, shade(color, -10), "leaf", 0.85);
    return this;
  }

  /** A shallow disc: water, a plaza or an arena floor. */
  public disc(x: number, foot: number, radius: number, color: number, height = 0.03): this {
    this.model.post(this.x(x), 0, this.z(foot) - radius, radius, height, color, "cloth", {}, radius, 18);
    return this;
  }

  public block(x: number, foot: number, width: number, height: number, depth: number, color: number, lift = 0, material: "wood" | "stone" | "cloth" | "metal" | "plain" = "stone"): this {
    this.model.box(this.x(x), lift, this.z(foot) - depth / 2, width, height, depth, color, material);
    return this;
  }

  public flag(x: number, foot: number, height: number, color: number): this {
    this.model.post(this.x(x), 0, this.z(foot), 0.022, height, TIMBER).box(this.x(x) + 0.14, height - 0.2, this.z(foot), 0.26, 0.17, 0.02, color, "cloth", {}, 0.7);
    return this;
  }
}

const LANDMARKS: Readonly<Record<WorldCityLandmark, (city: CityBuilder) => unknown>> = {
  willow: (c) => {
    c.tree(49, 34, 17, 0.7, c.accent).disc(20, 62, 0.34, 0x5f98b0);
    for (let branch = 0; branch < 7; branch++) c.model.box(c.x(49) + Math.sin(branch) * 0.46, 0.34, c.z(34) - 0.2 + Math.cos(branch) * 0.36, 0.1, 0.62, 0.04, shade(c.accent, -18), "leaf", { spin: branch });
  },
  fortress: (c) => {
    c.block(c.width / 2, 48, 3.3, 0.46, 0.24, shade(c.stone, -12));
    for (let x = 14; x < c.width - 10; x += 9) c.block(x, 48, 0.15, 0.12, 0.24, c.stone, 0.46);
    c.tower(6, 52, 40, 18).tower(c.width - 26, 52, 43, 18).tower(c.width / 2 - 9, 34, 54, 19).block(c.width / 2 + 16, 49, 0.36, 0.36, 0.05, DARK, 0, "wood");
  },
  harbor: (c) => {
    c.block(110, 60, 1, 0.08, 0.9, 0x5f98b0, 0, "cloth").block(108, 60, 0.7, 0.16, 0.3, 0x8f704f, 0, "wood").flag(104, 44, 1.1, 0xe4d8b3);
    c.model.box(c.x(112), 0.08, c.z(42), 0.6, 0.16, 0.26, TIMBER, "wood", {}, 1.25).box(c.x(114), 0.3, c.z(42), 0.44, 0.62, 0.02, 0xf0e6c6, "cloth", {}, 0.25);
    for (let stripe = 0; stripe < 4; stripe++) c.block(37 + stripe * 5, 56, 0.16, 0.04, 0.3, stripe % 2 ? 0xe6cc94 : c.accent, 0.5, "cloth");
  },
  longhouse: (c) => {
    c.house(24, 48, 50, 40);
    for (const side of [-1, 1]) c.model.box(c.x(49) + side * 0.82, 0.9, c.z(48) - 0.05, 0.06, 0.5, 0.06, c.accent, "wood", { lean: side * -0.5 });
    c.flag(14, 56, 0.8, c.accent).flag(86, 54, 0.8, c.accent);
  },
  greatTree: (c) => {
    c.tree(c.width / 2 - 17, 60, 19, 1.4, c.roof).tree(c.width / 2 + 18, 60, 20, 1.3, c.roof).tree(c.width / 2, 56, 24, 1.8, c.accent);
    c.model.post(c.x(c.width / 2), 0, c.z(56) - 0.2, 0.34, 1.9, TIMBER, "wood", {}, 0.2, 10);
    for (const side of [-1, 1]) c.model.box(c.x(c.width / 2) + side * 0.22, 0, c.z(56), 0.16, 0.7, 0.16, 0x91754c, "wood", { lean: side * 0.7 });
    c.house(c.width / 2 - 34, 72, 18, 16, 0.42);
  },
  bridge: (c) => {
    c.block(63, 48, 1.7, 0.18, 0.3, c.stone, 0.42).block(63, 42, 1.7, 0.09, 0.05, c.accent, 0.6);
    for (let x = 42; x < 88; x += 14) c.block(x, 48, 0.2, 0.44, 0.28, shade(c.stone, -28));
    c.tower(18, 50, 40).tower(95, 50, 44).disc(63, 54, 0.5, 0x5f98b0, 0.02);
  },
  stilts: (c) => {
    c.disc(48, 60, 0.7, 0x4f7468, 0.02);
    c.model.box(c.x(48), 0.3, c.z(56) - 0.05, 1.9, 0.05, 0.16, c.accent, "wood");
    for (const x of [18, 36, 60, 78]) c.model.post(c.x(x), 0, c.z(56) - 0.05, 0.03, 0.34, TIMBER);
    c.model.post(c.x(32), 0, c.z(38), 0.03, 1.2, TIMBER).turn(c.x(32), 1.12, c.z(38), [[0.24, 0], [0, 0.2]], 0xb1bd83, "cloth", 8);
  },
  orchard: (c) => {
    for (const [x, foot] of [[12, 36], [72, 32], [17, 56], [86, 44]] as const) {
      c.tree(x, foot, 10, 0.34, c.roof);
      for (let fruit = 0; fruit < 4; fruit++) c.model.ball(c.x(x) + Math.sin(fruit * 1.6) * 0.24, 0.52, c.z(foot) - 0.2 + Math.cos(fruit * 1.6) * 0.27, 0.05, c.accent, "plain", 1, 6);
    }
    for (let x = 9; x < 88; x += 8) if (Math.abs(x - 48) > 10) c.block(x, 58, 0.06, 0.22, 0.05, 0x9a8b5c, 0, "wood");
  },
  furnace: (c) => {
    c.house(27, 52, 38, 30);
    for (const [x, tall] of [[36, 1.5], [51, 1.2], [64, 1.75]] as const) {
      c.model.post(c.x(x), 0, c.z(40) - 0.3, 0.12, tall, c.stone, "stone", {}, 0.09, 10).turn(c.x(x), tall, c.z(40) - 0.3, [[0.11, 0], [0.14, 0.08], [0, 0.08]], c.accent, "metal", 10);
    }
    c.block(46, 53, 0.36, 0.26, 0.04, 0xf09a4a, 0, "plain");
    c.model.flame(c.x(64), 1.9, c.z(40) - 0.3, 0.5);
  },
  oasis: (c) => {
    c.disc(24, 60, 0.4, 0x4f9db0).tower(41, 42, 20, 16);
    c.model.ball(c.x(49), 0.86, c.z(42) - 0.25, 0.4, c.roof, "plain", 0.9, 14).cone(c.x(49), 1.18, c.z(42) - 0.25, 0.04, 0.26, c.accent, "metal");
    for (const [x, foot] of [[12, 52], [36, 60]] as const) {
      c.model.post(c.x(x), 0, c.z(foot) - 0.2, 0.05, 0.72, 0x9d7e4f, "wood", { lean: 0.12 }, 0.035);
      for (let leaf = 0; leaf < 7; leaf++) c.model.box(c.x(x) - 0.08, 0.72, c.z(foot) - 0.2, 0.12, 0.42, 0.02, 0x648451, "leaf", { spin: leaf * 0.9, tip: 1.75 }, 0.2);
    }
  },
  beacon: (c) => {
    c.model.box(c.x(48), 0, c.z(74) - 0.55, 1.2, 1.7, 1, c.stone, "stone", {}, 0.46).box(c.x(48), 1.7, c.z(74) - 0.55, 0.72, 0.14, 0.62, c.roof, "stone").post(c.x(48), 1.84, c.z(74) - 0.55, 0.16, 0.16, c.accent, "metal", {}, 0.24, 10);
    c.model.flame(c.x(48), 2.2, c.z(74) - 0.5, 1.3);
  },
  causeway: (c) => {
    c.disc(48, 58, 0.62, 0x5f98b0, 0.02).block(48, 48, 1.7, 0.12, 0.24, c.stone).tower(36, 42, 36, 14, true);
    c.model.box(c.x(17), 0.03, c.z(58), 0.5, 0.12, 0.2, 0x5c5547, "wood", {}, 1.25);
  },
  lighthouse: (c) => {
    c.tower(31, 50, 48, 17, true).disc(76, 56, 0.4, 0x5f98b0, 0.02);
    c.model.turn(c.x(39.5), 0.6, c.z(50) - 0.27, [[0.27, 0], [0.265, 0.24]], c.roof, "stone", 12);
    c.model.flame(c.x(39.5), 1.52, c.z(50) + 0.05, 0.8);
    c.model.box(c.x(78), 0.04, c.z(48), 0.44, 0.13, 0.2, TIMBER, "wood", {}, 1.25).box(c.x(79), 0.2, c.z(48), 0.34, 0.5, 0.02, 0xe8dab1, "cloth", {}, 0.2);
  },
  observatory: (c) => {
    const [x, z] = [c.x(c.width / 2), c.z(46) - 0.5];
    c.model.post(x, 0, z, 0.56, 0.5, c.stone, "stone", {}, 0.54, 16).turn(x, 0.5, z, [[0.54, 0], [0.5, 0.2], [0.36, 0.4], [0.16, 0.5], [0, 0.52]], c.roof, "metal", 16, {}, true);
    c.model.post(x, 0.7, z + 0.1, 0.09, 0.8, c.accent, "metal", { lean: -0.6, tip: 0.35 }, 0.12, 10);
    for (const [px, foot] of [[14, 56], [84, 52], [74, 60]] as const) c.block(px, foot, 0.12, 0.42, 0.12, c.accent);
  },
  coliseum: (c) => {
    const [x, z] = [c.x(c.width / 2), c.z(58) - 0.82];
    const wide = [[1.02, 0], [1.02, 0.36], [0.98, 0.38], [0.98, 0.66], [1.02, 0.7], [0.9, 0.7], [0.62, 0.22], [0, 0.2]] as const;
    c.model.turn(x, 0, z, wide, [c.stone, shade(c.stone, -14), c.stone, shade(c.stone, 14), shade(c.stone, 20), shade(c.stone, -26), 0xe0c58d], "stone", 22);
    for (let arch = 0; arch < 18; arch++) {
      const spin = arch / 18 * FULL;
      for (const y of [0.06, 0.42]) c.model.box(x + Math.sin(spin) * 1.005, y, z + Math.cos(spin) * 1.005, 0.17, 0.2, 0.04, DARK, "plain", { spin });
    }
    for (let flag = 0; flag < 4; flag++) c.model.post(x + Math.sin(flag * 1.57 + 0.8) * 0.96, 0.66, z + Math.cos(flag * 1.57 + 0.8) * 0.96, 0.02, 0.52, TIMBER).box(x + Math.sin(flag * 1.57 + 0.8) * 0.96 + 0.13, 1, z + Math.cos(flag * 1.57 + 0.8) * 0.96, 0.24, 0.16, 0.02, c.roof, "cloth");
  },
  lagoon: (c) => {
    c.disc(c.width / 2 - 24, 62, 0.72, 0x4d93a3, 0.02).disc(c.width / 2 + 28, 62, 0.7, 0x4d93a3, 0.02).tower(58, 44, 46, 13, true);
    for (let step = 0; step < 7; step++) c.block(74 + step * 4, 54, 0.14, 0.1, 0.24, c.stone, 0.12 + Math.sin(step / 6 * Math.PI) * 0.2);
    c.model.box(c.x(40), 0.03, c.z(56), 0.6, 0.12, 0.18, DARK, "wood", {}, 1.35);
  },
  clocktower: (c) => {
    const [x, z] = [c.x(49), c.z(80) - 0.3];
    c.model.box(x, 0, z, 0.58, 1.9, 0.54, c.stone, "stone", {}, 0.94).box(x, 1.9, z, 0.7, 0.1, 0.66, shade(c.stone, 16), "stone").cone(x, 2, z, 0.48, 0.72, c.roof, "wood", 4, { spin: Math.PI / 4 });
    c.model.post(x, 1.5, z + 0.25, 0.2, 0.05, DARK, "plain", { tip: Math.PI / 2 }, 0.2, 16).post(x, 1.5, z + 0.27, 0.165, 0.05, 0xf6e6b0, "plain", { tip: Math.PI / 2 }, 0.165, 16);
    c.model.box(x, 1.5, z + 0.33, 0.03, 0.13, 0.01, DARK, "plain").box(x, 1.5, z + 0.33, 0.03, 0.1, 0.01, DARK, "plain", { lean: -1.4 });
  },
  hollowRoots: (c) => {
    const x = c.width / 2;
    c.tree(x - 26, 66, 20, 1.2, c.roof).tree(x + 27, 66, 21, 1.2, c.roof).tree(x, 60, 27, 1.7, shade(c.roof, 16));
    c.model.post(c.x(x), 0, c.z(66) - 0.3, 0.52, 1.7, 0x7a5c3e, "wood", {}, 0.32, 10).ball(c.x(x), 0.2, c.z(66) + 0.16, 0.24, 0x241c16, "plain", 1.5);
    for (const side of [-1, 1]) for (const lean of [0.75, 1.05]) c.model.box(c.x(x) + side * 1.15, 0, c.z(76) - lean * 0.2, 0.2, 1.05, 0.2, 0x7a5c3e, "wood", { lean: side * lean });
    for (const [px, y] of [[-0.24, 0.9], [0.2, 1.06], [0.3, 0.62]] as const) c.model.box(c.x(x) + px, y, c.z(66) + 0.13, 0.12, 0.15, 0.03, c.accent, "plain");
  },
  headframe: (c) => {
    c.model.cone(c.x(30), 0, c.z(40) - 0.5, 0.78, 1.05, shade(c.stone, -18), "stone", 7).cone(c.x(66), 0, c.z(42) - 0.4, 0.66, 0.84, c.stone, "stone", 6);
    for (const side of [-1, 1]) for (const z of [0, -0.36]) c.model.box(c.x(48) + side * 0.4, 0, c.z(50) + z, 0.08, 1.45, 0.08, c.roof, "wood", { lean: side * 0.24 });
    for (const y of [0.5, 0.95]) c.model.box(c.x(48), y, c.z(50), 0.74 - y * 0.36, 0.06, 0.06, c.roof).box(c.x(48), y, c.z(50) - 0.36, 0.74 - y * 0.36, 0.06, 0.06, c.roof);
    c.model.post(c.x(48), 1.42, c.z(50) - 0.22, 0.22, 0.08, 0x59616b, "metal", { tip: Math.PI / 2 }, 0.22, 14);
    for (const x of [16, 24, 78]) c.model.turn(c.x(x), 0, c.z(56), [[0.07, 0], [0.09, 0.24], [0, 0.42]], [c.accent, shade(c.accent, 30)], "plain", 6);
  },
  mausoleum: (c) => {
    c.block(50, 54, 1.24, 0.12, 0.8, shade(c.stone, -14)).block(50, 50, 0.96, 0.66, 0.56, c.stone, 0.12);
    c.model.roof(c.x(50), 0.78, c.z(52) - 0.34, 1.26, 0.44, 0.76, c.roof, c.stone, "stone").box(c.x(50), 1.18, c.z(52) - 0.34, 0.06, 0.34, 0.06, c.stone, "stone").box(c.x(50), 1.34, c.z(52) - 0.34, 0.2, 0.06, 0.06, c.stone, "stone");
    for (let column = -2; column <= 2; column++) if (column !== 0) c.model.post(c.x(50) + column * 0.22, 0.12, c.z(52), 0.05, 0.66, shade(c.stone, 24), "stone");
    c.block(50, 52, 0.2, 0.42, 0.12, DARK, 0.12, "plain");
    for (const [x, foot] of [[76, 52], [84, 56], [90, 50], [24, 56]] as const) c.block(x, foot, 0.16, 0.28, 0.07, c.stone);
  },
  drownedDome: (c) => {
    const [x, z] = [c.x(c.width / 2), c.z(58) - 0.75];
    c.model.post(x, 0, z, 1.25, 0.03, 0x4fa3b5, "cloth", {}, 1.25, 20).post(x, 0.03, z, 0.72, 0.12, shade(c.stone, -16), "stone", {}, 0.7, 14);
    for (let column = 0; column < 10; column++) c.model.post(x + Math.sin(column / 10 * FULL) * 0.56, 0.15, z + Math.cos(column / 10 * FULL) * 0.56, 0.055, 0.5, c.stone, "stone");
    c.model.turn(x, 0.65, z, [[0, 0], [0.68, 0], [0.68, 0.1], [0.58, 0.12], [0.52, 0.36], [0.32, 0.58], [0, 0.66]], [c.stone, c.stone, c.stone, c.roof, c.roof, shade(c.roof, 14)], "metal", 16);
    for (const [px, foot] of [[24, 54], [96, 52], [102, 58]] as const) for (const lean of [-0.4, 0, 0.45]) c.model.post(c.x(px), 0, c.z(foot), 0.04, 0.42, c.accent, "leaf", { lean }, 0.03, 5);
  },
};

/** The world map's towns as solid miniatures; their front edge is the entrance tile's. */
export function createWorldCityModel(cityId: string): SolidModel {
  const { columns, rows, landmark, stone, roof, accent, houses } = getWorldCityArtProfile(cityId);
  const city = new CityBuilder(columns * 32, rows * 32, columns, stone, roof, accent);
  const lift = landmark === "stilts" ? 0.34 : 0;
  for (const house of houses) {
    if (lift) {
      for (const x of [house.x + 3, house.x + house.width - 3]) for (const back of [0.06, 0.4]) city.model.post(city.x(x), 0, city.z(house.y + house.height) - back, 0.035, lift, TIMBER);
    }
    city.house(house.x, house.y + house.height, house.width, house.height, lift);
  }
  LANDMARKS[landmark](city);
  return city.model.build();
}
