import type * as Phaser from "phaser";
import type { CityBuildingData, CityTheme, Terrain } from "../../data/mapTypes";
import { getCityBuildingStyle, type CityBuildingStyle } from "../../systems/cityArt";
import { createFacadeArt, createRoofArt, getHouseWindows, HOUSE_STOREY, HOUSE_TEXELS, type HouseFacade } from "../../systems/houseArt";
import { shadePixelColor as shade } from "../../systems/pixelArt";
import { addPixelTexture } from "./depthWorld";

export interface HouseSpec {
  readonly id: string;
  readonly kind?: CityBuildingData["kind"];
  /** Middle of the front wall on the ground. */
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly floors: number;
  readonly biome: Terrain;
  readonly theme?: CityTheme;
  /** World units per facade tile. */
  readonly scale: number;
  readonly lamps: number;
  readonly door: boolean;
  /** Door centre from the left wall, in world units; the middle by default. */
  readonly doorOffset?: number;
}

export interface HouseModel {
  readonly height: number;
  setLamps(lamps: number): void;
  setOpacity(alpha: number): void;
  destroy(): void;
}

const roofedWorlds = new WeakSet<Phaser.GameObjects.World3D>();

function ensureRoofGeometry(world: Phaser.GameObjects.World3D): void {
  if (roofedWorlds.has(world)) return;
  roofedWorlds.add(world);
  const [low, high] = [0, 1];
  world.createGeometry("house-slopes", [
    -0.5, low, 0.5, 0.5, low, 0.5, 0.5, high, 0, -0.5, high, 0,
    0.5, low, -0.5, -0.5, low, -0.5, -0.5, high, 0, 0.5, high, 0,
  ], [0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0], [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  world.createGeometry("house-gables", [
    0.5, low, 0.5, 0.5, low, -0.5, 0.5, high, 0,
    -0.5, low, -0.5, -0.5, low, 0.5, -0.5, high, 0,
  ], [0, 1, 1, 1, 0.5, 0, 0, 1, 1, 1, 0.5, 0]);
}

/** A solid building: textured walls, a real roof and windows that can light up. */
export function addHouse(world: Phaser.GameObjects.World3D, spec: HouseSpec): HouseModel {
  const { scene } = world;
  const style = getCityBuildingStyle(spec.biome, { id: spec.id, kind: spec.kind ?? "home" }, spec.theme);
  const texel = spec.scale / HOUSE_TEXELS;
  const wallHeight = spec.floors * HOUSE_STOREY * texel;
  const meshes: Phaser.GameObjects.Mesh3D[] = [];
  const lampMeshes: Phaser.GameObjects.Mesh3D[] = [];
  const add = <T extends Phaser.GameObjects.Mesh3D>(mesh: T): T => {
    meshes.push(mesh);
    return mesh;
  };
  const middle = spec.z - spec.depth / 2;
  const signature = `${style.wall.toString(16)}_${style.roof.toString(16)}_${style.door.toString(16)}_${style.flowers.toString(16)}`;
  const wall = (length: number, doorX: number | null, clock: boolean): { readonly key: string; readonly facade: HouseFacade } => {
    const facade: HouseFacade = { width: Math.round(length / texel), floors: spec.floors, doorX, enterable: spec.door, clock };
    const key = `house_wall_${signature}_${facade.width}_${facade.floors}_${doorX ?? "none"}_${spec.door}_${clock}`;
    return { key: addPixelTexture(scene, key, () => createFacadeArt(facade, style)), facade };
  };

  const front = wall(spec.width, Math.round((spec.doorOffset ?? spec.width / 2) / texel), spec.floors >= 4);
  const side = wall(spec.depth, null, false);
  const left = spec.x - spec.width / 2;
  const right = spec.x + spec.width / 2;
  const back = spec.z - spec.depth;
  add(world.addQuad(spec.x, wallHeight / 2, spec.z, spec.width, wallHeight, front.key));
  add(world.addWall(right, spec.z, right, back, wallHeight, 0, side.key));
  add(world.addWall(left, back, left, spec.z, wallHeight, 0, side.key));
  add(world.addWall(right, back, left, back, wallHeight, 0, side.key));

  const light = (x: number, y: number, z: number, width: number, height: number, turn: number): void => {
    lampMeshes.push(world.addQuad(x, y, z, width, height).setRotation(0, turn, 0).setTint(0xffcf7d).setLighting(false).setCastShadow(false));
  };
  for (const pane of getHouseWindows(front.facade)) {
    light(left + (pane.x + pane.width / 2) * texel, wallHeight - (pane.y + pane.height / 2) * texel, spec.z + 0.012, pane.width * texel, pane.height * texel, 0);
  }
  for (const pane of getHouseWindows(side.facade)) {
    const along = (pane.x + pane.width / 2) * texel;
    const y = wallHeight - (pane.y + pane.height / 2) * texel;
    light(right + 0.012, y, spec.z - along, pane.width * texel, pane.height * texel, Math.PI / 2);
    light(left - 0.012, y, back + along, pane.width * texel, pane.height * texel, -Math.PI / 2);
  }
  const roofHeight = addRoof(world, spec, style, add, wallHeight, middle, side.key);

  if (spec.door) {
    const doorX = left + (spec.doorOffset ?? spec.width / 2);
    add(world.addBox(doorX, 0.05 * spec.scale, spec.z + 0.14 * spec.scale, 0.8 * spec.scale, 0.1 * spec.scale, 0.3 * spec.scale)).setTint(shade(style.mortar, 14));
    add(world.addBox(doorX + 0.44 * spec.scale, 0.86 * spec.scale, spec.z + 0.07 * spec.scale, 0.1 * spec.scale, 0.18 * spec.scale, 0.1 * spec.scale)).setTint(0x3b342b);
    lampMeshes.push(world.addBox(doorX + 0.44 * spec.scale, 0.85 * spec.scale, spec.z + 0.09 * spec.scale, 0.08 * spec.scale, 0.12 * spec.scale, 0.1 * spec.scale).setTint(0xffd98a).setLighting(false).setCastShadow(false));
  }
  if (style.chimney && (style.roofShape === "gable" || style.roofShape === "steep" || style.roofShape === "thatch")) {
    const chimneyX = spec.x + spec.width * 0.27;
    add(world.addBox(chimneyX, wallHeight + roofHeight * 0.62, middle, 0.3 * spec.scale, roofHeight * 1.1, 0.3 * spec.scale)).setTint(shade(style.wall, -34));
    add(world.addBox(chimneyX, wallHeight + roofHeight * 1.18, middle, 0.38 * spec.scale, 0.08 * spec.scale, 0.38 * spec.scale)).setTint(shade(style.outline, -10));
  }
  const model: HouseModel = {
    height: wallHeight + roofHeight,
    setLamps(lamps) {
      for (const lamp of lampMeshes) lamp.setVisible(lamps > 0.05).setGlow(lamps * 0.8);
    },
    setOpacity(alpha) {
      for (const mesh of meshes) mesh.setAlpha(alpha);
      for (const lamp of lampMeshes) lamp.setAlpha(alpha);
    },
    destroy() {
      for (const mesh of [...meshes, ...lampMeshes]) mesh.destroy();
    },
  };
  model.setLamps(spec.lamps);
  return model;
}

function addRoof(
  world: Phaser.GameObjects.World3D, spec: HouseSpec, style: CityBuildingStyle,
  add: <T extends Phaser.GameObjects.Mesh3D>(mesh: T) => T, base: number, middle: number, wallKey: string,
): number {
  const { scale } = spec;
  const covering = addPixelTexture(world.scene, `house_roof_${style.roofShape}_${style.roof.toString(16)}_${style.snow}`, () => createRoofArt(style));
  const repeat = (length: number): number => Math.max(1, Math.round(length / scale / 2));
  if (style.roofShape === "flat" || style.roofShape === "dome") {
    add(world.addPlane(spec.x, base + 0.02, middle, spec.width, spec.depth)).setTint(shade(style.wall, -22));
    const rim = 0.2 * scale;
    const parapet = (x: number, z: number, width: number, depth: number): void => {
      add(world.addBox(x, base + rim / 2, z, width, rim, depth)).setTint(style.wallLight);
    };
    parapet(spec.x, spec.z, spec.width + 0.1 * scale, 0.16 * scale);
    parapet(spec.x, spec.z - spec.depth, spec.width + 0.1 * scale, 0.16 * scale);
    for (const side of [-1, 1]) parapet(spec.x + side * spec.width / 2, middle, 0.16 * scale, spec.depth);
    add(world.addBox(spec.x, base - 0.05 * scale, spec.z + 0.05 * scale, spec.width, 0.08 * scale, 0.1 * scale)).setTint(style.roof);
    if (style.roofShape === "flat") return rim;
    const radius = Math.min(spec.width, spec.depth) * 0.42;
    add(world.addSphere(spec.x, base, middle, radius, covering, undefined, 16)).setTextureRepeat(4, 2);
    add(world.addCone(spec.x, base + radius + 0.2 * scale, middle, 0.06 * scale, 0.45 * scale, undefined, undefined, 6)).setTint(0xf0d58a);
    return radius + 0.4 * scale;
  }
  if (style.roofShape === "burrow") {
    const height = 0.95 * scale;
    add(world.addMesh(spec.x, base - 0.1 * scale, middle, "sphere16", covering)).setSize(spec.width * 1.22, height * 2, spec.depth * 1.25).setTextureRepeat(4, 2);
    return height;
  }
  ensureRoofGeometry(world);
  // The narrow side carries the gable, so long houses show a broad roof and narrow ones a pointed front.
  const facesFront = spec.width <= spec.depth * 1.12;
  const span = (facesFront ? spec.width : spec.depth) + 0.36 * scale;
  const length = (facesFront ? spec.depth : spec.width) + 0.4 * scale;
  const pitch = style.roofShape === "steep" ? 0.95 : style.roofShape === "thatch" ? 0.7 : style.roofShape === "turf" ? 0.45 : 0.6;
  const height = span / 2 * pitch * 1.2;
  const turn = facesFront ? Math.PI / 2 : 0;
  const slopes = add(world.addMesh(spec.x, base - 0.1 * scale, middle, "house-slopes", covering));
  slopes.setSize(length, height, span).setRotation(0, turn, 0).setTextureRepeat(repeat(length), repeat(Math.hypot(span / 2, height))).setDoubleSided(true);
  const gables = add(world.addMesh(spec.x, base - 0.02, middle, "house-gables", wallKey));
  gables.setSize(facesFront ? spec.depth : spec.width, height * 0.86, facesFront ? spec.width : spec.depth).setRotation(0, turn, 0).setTint(0xf2ead8);
  for (const side of [-1, 1]) {
    const eave = add(world.addBox(
      facesFront ? spec.x + side * span / 2 : spec.x, base - 0.1 * scale, facesFront ? middle : middle + side * span / 2,
      facesFront ? 0.07 * scale : length, 0.09 * scale, facesFront ? length : 0.07 * scale,
    ));
    eave.setTint(style.snow ? 0xeaf3f7 : shade(style.beams ?? style.outline, 4));
  }
  return height;
}
