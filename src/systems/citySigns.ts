import type { Terrain, CityTheme } from "../data/mapTypes";
import { getArchitectureId, type ArchitectureId } from "./cityArt";
import { CITY_EMBLEMS, type EmblemId, type EmblemPoint } from "./cityEmblems";
import type { Material, ModelBuilder } from "./modelBuilder";
import { PixelSurface, shadePixelColor as shade } from "./pixelArt";
import { hashString } from "../utils/seededRandom";

/** Hung over a door, set on a market awning, or standing on its own post. */
export type SignMount = "wall" | "stall" | "post";

interface SignStyle {
  /** Convex board outline, 1 being half its width; the painted field repeats it smaller. */
  readonly board: readonly EmblemPoint[];
  readonly wood: number;
  readonly rim: number;
  readonly iron: number;
  readonly hanger: "chain" | "rope";
  readonly material: Material;
  readonly trim?: "snow" | "moss" | "fringe" | "lantern" | "corners" | "coral";
}

const PLANK: readonly EmblemPoint[] = [[-1, -0.7], [-0.9, -0.8], [0.9, -0.8], [1, -0.7], [1, 0.7], [0.9, 0.8], [-0.9, 0.8], [-1, 0.7]];
const ARCH: readonly EmblemPoint[] = [[-0.96, -0.8], [0.96, -0.8], [0.96, 0.4], [0.66, 0.76], [0, 0.94], [-0.66, 0.76], [-0.96, 0.4]];
const ROUND: readonly EmblemPoint[] = Array.from({ length: 14 }, (_value, side) => {
  const angle = side / 14 * Math.PI * 2;
  return [Math.cos(angle) * 0.96, Math.sin(angle) * 0.92] as const;
});

const STYLES: Readonly<Record<ArchitectureId, SignStyle>> = {
  temperate: { board: PLANK, wood: 0xa8743f, rim: 0x6b4a30, iron: 0x3f454c, hanger: "chain", material: "wood" },
  woodland: { board: [[-1, -0.62], [-0.8, -0.8], [0.94, -0.74], [1, 0.6], [0.78, 0.8], [-0.94, 0.76]], wood: 0x8a6238, rim: 0x4f3a26, iron: 0xc2a571, hanger: "rope", material: "wood", trim: "moss" },
  desert: { board: ARCH, wood: 0xd3a566, rim: 0xb4513a, iron: 0xc2a571, hanger: "rope", material: "wood", trim: "fringe" },
  frost: { board: [[-0.96, -0.8], [0.96, -0.8], [0.96, 0.36], [0, 0.98], [-0.96, 0.36]], wood: 0x6e5440, rim: 0x43352b, iron: 0x59656f, hanger: "chain", material: "wood", trim: "snow" },
  marsh: { board: [[-0.94, -0.72], [0.98, -0.8], [0.9, 0.64], [-1, 0.8]], wood: 0x7f7157, rim: 0x51462f, iron: 0x8a7a52, hanger: "rope", material: "wood", trim: "moss" },
  ash: { board: [[-0.72, -0.86], [0.72, -0.86], [1, 0], [0.72, 0.86], [-0.72, 0.86], [-1, 0]], wood: 0x4a3d38, rim: 0xa24a2c, iron: 0x2f3034, hanger: "chain", material: "wood" },
  arena: { board: ROUND, wood: 0xb06a3a, rim: 0xe2b33f, iron: 0x7a5a2c, hanger: "chain", material: "wood" },
  lagoon: { board: ARCH, wood: 0xf0e2cf, rim: 0x3f7aa8, iron: 0xe8d8b0, hanger: "rope", material: "wood" },
  gaslight: { board: PLANK, wood: 0x2c2f36, rim: 0xd0a24a, iron: 0x23262b, hanger: "chain", material: "metal", trim: "lantern" },
  roots: { board: ROUND, wood: 0xc89a5c, rim: 0x5b4229, iron: 0x7b6a3c, hanger: "rope", material: "wood", trim: "moss" },
  mine: { board: PLANK, wood: 0x7d6044, rim: 0x4a3526, iron: 0x6f7880, hanger: "chain", material: "wood", trim: "corners" },
  necropolis: { board: [[-0.6, -0.92], [0.6, -0.92], [0.96, 0.3], [0.56, 0.92], [-0.56, 0.92], [-0.96, 0.3]], wood: 0x6f6a7c, rim: 0x3b3848, iron: 0x494d57, hanger: "chain", material: "wood" },
  abyss: { board: [[-0.42, -0.9], [0.42, -0.9], [0.98, 0.1], [0.78, 0.66], [0, 0.94], [-0.78, 0.66], [-0.98, 0.1]], wood: 0xd9c8b0, rim: 0xe08f86, iron: 0x84b2b1, hanger: "rope", material: "wood", trim: "coral" },
};

/** Dark paints, so every light emblem reads well; each town keeps one. */
const PAINTS = [0x274a5c, 0x5c2a30, 0x2a4d3b, 0x46325c, 0x54391c, 0x283b66] as const;
const HALF_WIDTH = 0.54;
const HALF_HEIGHT = 0.46;
const FIELD = 0.68;

export function getSignKey(
  emblem: EmblemId, mount: SignMount, town: { readonly id: string; readonly theme?: CityTheme }, ground: Terrain,
): string {
  return `sign_${emblem}_${getArchitectureId(ground, town.theme)}_${hashString(town.id) % PAINTS.length}_${mount}`;
}

interface SignSpec { readonly emblem: EmblemId; readonly style: SignStyle; readonly paint: number; readonly mount: SignMount }

function readSign(key: string): SignSpec {
  const [, emblem = "", architecture = "", paint = "", mount = ""] = key.split("_");
  const style = STYLES[architecture as ArchitectureId] as SignStyle | undefined;
  if (!style || !(emblem in CITY_EMBLEMS)) throw new Error(`[signs] Unknown sign ${key}.`);
  return { emblem: emblem as EmblemId, style, paint: PAINTS[Number(paint)] ?? PAINTS[0], mount: mount as SignMount };
}

/** A carved wooden board in the town's own style; z 0 is the wall, the awning's front or the post's tile edge. */
export function buildSign(m: ModelBuilder, key: string): void {
  const { emblem, style, paint, mount } = readSign(key);
  const { wood, rim, iron, hanger, material, trim } = style;
  const [middle, front] = mount === "stall" ? [1.62, -0.06] : mount === "wall" ? [1.12, 0.3] : [1.02, -0.74];
  const scaled = (points: readonly EmblemPoint[], by: number): EmblemPoint[] => points.map(([x, y]) => [x * HALF_WIDTH * by, middle + y * HALF_HEIGHT * by] as const);
  const top = middle + HALF_HEIGHT * 0.8;

  if (mount === "stall") {
    for (const x of [-0.26, 0.26]) m.box(x, middle - 0.56, front - 0.05, 0.05, 0.5, 0.05, rim, material);
  } else {
    const beam = top + 0.13;
    if (mount === "wall") {
      for (const x of [-0.3, 0.3]) m.box(x, beam, front / 2 - 0.02, 0.05, 0.05, front + 0.1, iron, "metal");
      m.box(0, beam, front - 0.02, 0.9, 0.05, 0.05, iron, "metal");
    } else {
      m.box(-0.64, 0, front - 0.02, 0.1, beam + 0.16, 0.1, rim, "wood").box(-0.64, 0, front - 0.02, 0.2, 0.08, 0.2, shade(rim, -14), "stone");
      m.box(-0.06, beam, front - 0.02, 1.16, 0.07, 0.07, rim, "wood").box(-0.5, beam - 0.2, front - 0.02, 0.05, 0.3, 0.05, rim, "wood", { lean: -0.8 });
    }
    for (const x of [-0.27, 0.27]) {
      if (hanger === "rope") m.box(x, top - 0.08, front - 0.02, 0.035, beam - top + 0.1, 0.035, iron, "cloth");
      else for (let link = 0; link < 3; link++) m.box(x, top - 0.06 + link * 0.07, front - 0.02, link % 2 ? 0.025 : 0.055, 0.06, 0.03, iron, "metal");
    }
  }

  m.plate(scaled(style.board, 1), front - 0.05, 0.06, rim, material);
  m.plate(scaled(style.board, 0.92), front + 0.01, 0.02, wood, material);
  m.plate(scaled(style.board, FIELD), front + 0.03, 0.008, paint, "plain");
  CITY_EMBLEMS[emblem].forEach(({ points, color }, layer) =>
    m.plate(points.map(([x, y]) => [x * 0.26, middle + y * 0.25] as const), front + 0.036, 0.014 + layer * 0.003, color, "plain"));

  if (trim === "snow") for (const side of [-1, 1]) m.box(side * 0.26, top - 0.02, front - 0.01, 0.6, 0.07, 0.14, 0xf4f8fb, "plain", { lean: side * -0.55 });
  else if (trim === "moss") for (const [x, y, size] of [[-0.44, 0.34, 0.09], [-0.3, 0.38, 0.07], [0.45, -0.32, 0.08]] as const) m.ball(x, middle + y, front, size, 0x6f9446, "leaf", 0.6, 6);
  else if (trim === "fringe") for (let strip = -3; strip <= 3; strip++) m.box(strip * 0.145, middle - 0.52, front, 0.11, 0.17, 0.02, strip % 2 ? 0xf0dfb4 : rim, "cloth");
  else if (trim === "coral") for (const [x, y] of [[-0.49, 0.18], [0.49, 0.18], [-0.38, -0.26], [0.38, -0.26]] as const) m.ball(x, middle + y, front + 0.02, 0.06, 0xf3a899, "plain", 1, 6);
  else if (trim === "corners") for (const x of [-0.46, 0.46]) for (const y of [-0.3, 0.3]) m.box(x, middle + y - 0.06, front, 0.12, 0.12, 0.09, iron, "metal");
  if (trim === "lantern" || trim === "corners") {
    m.box(0.64, middle + 0.02, front, 0.11, 0.16, 0.11, 0xffd98a, "plain").box(0.64, middle + 0.18, front, 0.15, 0.04, 0.15, iron, "metal").box(0.64, middle, front, 0.13, 0.03, 0.13, iron, "metal");
  }
}

/** The same sign for the flat map. */
export function createSignArt(key: string): PixelSurface {
  const { emblem, style, paint } = readSign(key);
  const art = new PixelSurface(28, 28);
  const draw = (points: readonly EmblemPoint[], by: number, color: number): void =>
    art.polygon(points.map(([x, y]) => ({ x: 14 + x * by, y: 15 - y * by })), color);
  for (const x of [7, 20]) art.rect(x, 0, 1, 5, style.iron);
  art.rect(4, 0, 20, 1, style.iron);
  draw(style.board, 13, style.rim);
  draw(style.board, 12, style.wood);
  draw(style.board, 13 * FIELD, paint);
  for (const { points, color } of CITY_EMBLEMS[emblem]) draw(points, 7.4, color);
  return art;
}
