import { shadePixelColor as shade, type PixelPoint } from "./pixelArt";
import { getSculptTone, type SculptSurface } from "./sculptArt";

const INK = 0x1c1a2b;
const GRIP = 0x5e4632;

type Along = (distance: number, side?: number) => PixelPoint;

/** Paints a weapon out of the hand that holds it; the angle is in radians, zero pointing right. */
export function drawHeldWeapon(
  art: SculptSurface, family: string, hand: PixelPoint, angle: number, color: number, accent: number, near = true,
): void {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const at: Along = (distance, side = 0) => ({ x: hand.x + dx * distance - dy * side, y: hand.y + dy * distance + dx * side });
  // The canvas ends close to the figure, so a level thrust shows a foreshortened weapon.
  const room = dx > 0.3 ? (62 - hand.x) / dx : dx < -0.3 ? (hand.x - 1) / -dx : 60;
  const rise = dy < -0.3 ? (hand.y - 1) / -dy : 60;
  const reach = (length: number): number => Math.min(length, room, rise);
  const steel = near ? color : shade(color, -26);
  const rod = (from: number, to: number, width: number, tint: number): void => {
    const a = at(from), b = at(to);
    art.limb(a.x, a.y, b.x, b.y, width, width, tint, INK);
  };
  art.material = "metal";
  if (family === "bow") {
    const tips = [at(-17, -7), at(17, -7)] as const;
    art.material = "bark";
    art.limb(tips[0].x, tips[0].y, at(-9).x, at(-9).y, 0.8, 1.5, accent, INK);
    art.limb(at(-9).x, at(-9).y, at(9).x, at(9).y, 1.7, 1.7, accent, INK);
    art.limb(at(9).x, at(9).y, tips[1].x, tips[1].y, 1.5, 0.8, accent, INK);
    art.material = "smooth";
    art.line(tips[0].x, tips[0].y, tips[1].x, tips[1].y, 0xe9dfc2);
    rod(-3, 3, 2, GRIP);
  } else if (family === "staff") {
    art.material = "bark";
    const top = reach(30);
    rod(-20, top - 5, 1.3, color);
    art.material = "gel";
    const orb = at(top - 3);
    for (const side of [-1, 1]) {
      const base = at(top - 9, side * 1.5), horn = at(top, side * 5);
      art.limb(base.x, base.y, horn.x, horn.y, 1.2, 0.7, shade(color, 24), INK);
    }
    art.volume(orb.x, orb.y, 3, 3, accent, INK);
    art.pixel(orb.x - 1, orb.y - 1, 0xffffff);
  } else if (family === "fist") {
    art.volume(hand.x, hand.y, 3.6, 3.2, accent, INK);
    for (let i = -1; i <= 1; i++) art.pixel(at(3, i * 2).x, at(3, i * 2).y, getSculptTone(color, 0.8));
  } else if (family === "axe" || family === "mace") {
    const top = reach(24);
    art.material = "bark";
    rod(-6, top, 1.3, GRIP);
    art.material = "metal";
    if (family === "mace") {
      const head = at(top - 2);
      for (let i = 0; i < 8; i++) {
        const spike = at(top - 2 + Math.cos(i * Math.PI / 4) * 6.5, Math.sin(i * Math.PI / 4) * 6.5);
        art.limb(head.x, head.y, spike.x, spike.y, 1.6, 0.5, steel, INK);
      }
      art.volume(head.x, head.y, 4, 4, steel, INK);
    } else {
      art.polygon([at(top - 9, 1), at(top - 13, 9), at(top - 5, 11), at(top + 2, 9), at(top - 1, 1)], steel, INK);
      art.polygon([at(top - 8, -1), at(top - 9, -5), at(top - 3, -5), at(top - 2, -1)], shade(steel, -18), INK);
      const edge = [at(top - 13, 9), at(top - 5, 11), at(top + 2, 9)] as const;
      art.line(edge[0].x, edge[0].y, edge[1].x, edge[1].y, 0xf4f7ff);
      art.line(edge[1].x, edge[1].y, edge[2].x, edge[2].y, 0xf4f7ff);
      art.volume(at(top - 5).x, at(top - 5).y, 1.6, 1.6, accent, INK);
    }
  } else {
    const length = reach(family === "dagger" ? 15 : 29);
    const width = family === "dagger" ? 1.7 : 2.3;
    rod(-5, 0, 1.3, GRIP);
    art.volume(at(-6).x, at(-6).y, 1.6, 1.6, accent, INK);
    art.polygon([at(3, -width), at(length - 5, -width), at(length, 0), at(length - 5, width), at(3, width)], steel, INK);
    const fuller = [at(5), at(length - 6)] as const;
    art.line(fuller[0].x, fuller[0].y, fuller[1].x, fuller[1].y, getSculptTone(steel, -0.45));
    const lit = [at(4, -width + 0.4), at(length - 4, -width + 0.6)] as const;
    art.line(lit[0].x, lit[0].y, lit[1].x, lit[1].y, 0xf4f8ff);
    const guard = [at(2.4, -5), at(2.4, 5)] as const;
    art.limb(guard[0].x, guard[0].y, guard[1].x, guard[1].y, 1.4, 1.4, accent, INK);
    art.pixel(at(2.4).x, at(2.4).y, 0x8fe3ff);
  }
  art.material = "smooth";
}

export function drawHeldShield(art: SculptSurface, hand: PixelPoint, primary: number, accent: number): void {
  const { x, y } = hand;
  art.material = "metal";
  art.polygon([{ x: x - 9, y: y - 12 }, { x, y: y - 15 }, { x: x + 9, y: y - 12 }, { x: x + 8, y: y + 4 },
    { x, y: y + 13 }, { x: x - 8, y: y + 4 }], accent, INK);
  art.polygon([{ x: x - 7, y: y - 10 }, { x, y: y - 13 }, { x: x + 7, y: y - 10 }, { x: x + 6, y: y + 3 },
    { x, y: y + 10 }, { x: x - 6, y: y + 3 }], primary, shade(accent, -50));
  art.limb(x, y - 10, x, y + 7, 0.9, 0.9, accent, null);
  art.limb(x - 5, y - 4, x + 5, y - 4, 0.9, 0.9, accent, null);
  art.volume(x, y - 4, 2.4, 2.4, getSculptTone(accent, 0.3), INK);
  art.material = "smooth";
}
