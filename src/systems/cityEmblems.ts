import type { CityServiceId } from "./cityServices";

export type EmblemId = CityServiceId | "library" | "home" | "temple" | "dungeon";
export type EmblemPoint = readonly [x: number, y: number];
/** Convex shapes from back to front, in a square from -1 to 1 with y pointing up. */
export interface EmblemShape { readonly points: readonly EmblemPoint[]; readonly color: number }

const LIGHT = 0xf7edcb;
const GOLD = 0xedc170;
const STEEL = 0xd5e2e6;
const SKY = 0xa2d7dd;
const ROSE = 0xf09aa0;

const shape = (color: number, ...points: EmblemPoint[]): EmblemShape => ({ color, points });
const block = (color: number, left: number, bottom: number, right: number, top: number): EmblemShape =>
  shape(color, [left, bottom], [right, bottom], [right, top], [left, top]);
const round = (color: number, x: number, y: number, radius: number, sides = 10): EmblemShape => ({
  color, points: Array.from({ length: sides }, (_value, side) => {
    const angle = side / sides * Math.PI * 2;
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius] as const;
  }),
});
const star = (color: number, x: number, y: number, radius: number): EmblemShape[] => {
  const waist = radius * 0.36;
  return [shape(color, [x, y - radius], [x + waist, y], [x, y + radius], [x - waist, y]), shape(color, [x - radius, y], [x, y - waist], [x + radius, y], [x, y + waist])];
};
const turned = ({ color, points }: EmblemShape, angle: number): EmblemShape => ({
  color, points: points.map(([x, y]) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)] as const),
});

const SWORD = [
  shape(STEEL, [-0.17, -0.42], [0.17, -0.42], [0.17, 0.74], [0, 1], [-0.17, 0.74]),
  block(GOLD, -0.42, -0.58, 0.42, -0.36), block(GOLD, -0.12, -0.94, 0.12, -0.54),
];
const horseshoe = Array.from({ length: 8 }, (_value, part) => {
  const [from, to] = [part, part + 1].map((step) => (-1.32 + step / 8 * 2.64) * Math.PI / 1.68 - Math.PI / 2) as [number, number];
  const at = (angle: number, radius: number): EmblemPoint => [Math.cos(angle) * radius, Math.sin(angle) * radius * 1.08 + 0.06];
  return shape(STEEL, at(from, 0.5), at(from, 0.88), at(to, 0.88), at(to, 0.5));
});

/** One picture per trade, carved on shop signs and drawn on the town map. */
export const CITY_EMBLEMS: Readonly<Record<EmblemId, readonly EmblemShape[]>> = {
  weapon: [...SWORD.map((part) => turned(part, 0.7)), ...SWORD.map((part) => turned(part, -0.7))],
  armor: [
    shape(STEEL, [-0.76, 0.8], [-0.76, 0], [-0.44, -0.58], [0, -0.94], [0.44, -0.58], [0.76, 0], [0.76, 0.8]),
    shape(0x5f93b8, [0, 0.62], [0, -0.7], [0.32, -0.42], [0.58, 0.02], [0.58, 0.62]), round(GOLD, 0, 0.14, 0.2),
  ],
  magic: [
    round(SKY, 0, -0.28, 0.64, 12), shape(ROSE, [-0.58, -0.3], [-0.42, -0.68], [0, -0.86], [0.42, -0.68], [0.58, -0.3]),
    block(SKY, -0.2, 0.2, 0.2, 0.66), block(GOLD, -0.28, 0.62, 0.28, 0.9), round(LIGHT, -0.2, -0.04, 0.12, 6),
  ],
  general: [
    shape(GOLD, [-0.5, -0.9], [0.5, -0.9], [0.8, -0.42], [0.56, 0.14], [0.2, 0.36], [-0.2, 0.36], [-0.56, 0.14], [-0.8, -0.42]),
    shape(LIGHT, [-0.18, 0.42], [0.18, 0.42], [0.44, 0.86], [-0.44, 0.86]), block(0x9a5a3a, -0.26, 0.28, 0.26, 0.44),
  ],
  inn: [
    block(GOLD, -0.94, -0.72, -0.76, 0.46), block(GOLD, 0.76, -0.72, 0.94, 0.06), block(GOLD, -0.94, -0.46, 0.94, -0.28),
    block(ROSE, -0.76, -0.28, 0.78, 0.02), block(LIGHT, -0.74, -0.02, -0.24, 0.24),
    ...star(LIGHT, 0.36, 0.62, 0.36),
  ],
  bank: [
    shape(GOLD, [-0.92, 0.34], [0.92, 0.34], [0, 0.92]), block(LIGHT, -0.8, 0.16, 0.8, 0.34),
    ...[-0.6, 0, 0.6].map((x) => block(LIGHT, x - 0.13, -0.56, x + 0.13, 0.16)), block(GOLD, -0.92, -0.84, 0.92, -0.56),
  ],
  stable: [...horseshoe, ...[-1.05, -0.5, 0, 0.5, 1.05].map((angle) => round(0x5a4632, Math.sin(angle) * 0.69, -Math.cos(angle) * 0.74 + 0.06, 0.07, 6))],
  shipwright: [
    block(LIGHT, -0.07, -0.36, 0.07, 0.94), shape(LIGHT, [-0.16, -0.2], [-0.16, 0.8], [-0.74, -0.2]),
    shape(SKY, [0.16, -0.2], [0.78, -0.2], [0.16, 0.6]), shape(GOLD, [-0.62, -0.86], [0.62, -0.86], [0.94, -0.36], [-0.94, -0.36]),
  ],
  library: [
    shape(GOLD, [-0.96, -0.64], [0, -0.82], [0.96, -0.64], [0.96, 0.52], [-0.96, 0.52]),
    shape(LIGHT, [-0.86, -0.46], [-0.05, -0.64], [-0.05, 0.5], [-0.86, 0.68]), shape(LIGHT, [0.05, -0.64], [0.86, -0.46], [0.86, 0.68], [0.05, 0.5]),
    ...[0.34, 0.06, -0.22].flatMap((y) => [block(0x8a6b4a, -0.7, y, -0.22, y + 0.09), block(0x8a6b4a, 0.22, y, 0.7, y + 0.09)]),
  ],
  home: [shape(ROSE, [-0.96, 0.02], [0.96, 0.02], [0, 0.9]), block(LIGHT, -0.66, -0.84, 0.66, 0.02), block(0x8a5a36, -0.2, -0.84, 0.2, -0.22)],
  temple: [
    ...star(GOLD, 0, 0, 0.96), round(LIGHT, 0, 0, 0.3),
  ],
  dungeon: [
    shape(STEEL, [-0.86, -0.86], [0.86, -0.86], [0.86, 0.2], [0.5, 0.74], [0, 0.92], [-0.5, 0.74], [-0.86, 0.2]),
    shape(0x1b2228, [-0.48, -0.86], [0.48, -0.86], [0.48, 0.1], [0, 0.52], [-0.48, 0.1]),
  ],
};
