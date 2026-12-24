import type * as Phaser from "phaser";
import { createMaterialArt, type SolidModel } from "../../systems/modelBuilder";
import { createPropModel } from "../../systems/propModels";
import { createFlameArt } from "../../systems/standingArt";
import { addPixelTexture, getSoftTexture } from "./depthWorld";

const catalogs = new WeakMap<Phaser.GameObjects.World3D, Map<string, SolidModel>>();

/** Each kind of object is shaped once per world, however many of them stand in it. */
function getModel(world: Phaser.GameObjects.World3D, key: string): SolidModel {
  const catalog = catalogs.get(world) ?? new Map<string, SolidModel>();
  catalogs.set(world, catalog);
  let model = catalog.get(key);
  if (!model) {
    model = createPropModel(key);
    world.createGeometry(`prop:${key}`, model.vertices, model.uvs, model.indices, undefined, model.colors);
    catalog.set(key, model);
  }
  return model;
}

/** A solid object with its contact shadow and flames; its place is the middle of its front edge. */
export class SolidProp {
  public readonly mesh: Phaser.GameObjects.Mesh3D;
  public readonly model: SolidModel;
  private readonly shadow: Phaser.GameObjects.Mesh3D;
  private readonly flames: readonly Phaser.GameObjects.Billboard3D[];

  public constructor(world: Phaser.GameObjects.World3D, public readonly key: string) {
    const { scene } = world;
    this.model = getModel(world, key);
    this.mesh = world.addMesh(0, 0, 0, `prop:${key}`, addPixelTexture(scene, "prop_materials", createMaterialArt)).setCastShadow(true);
    this.shadow = world.addPlane(0, 0, 0, 1, 1, getSoftTexture(scene, "blob")).setTransparent(true).setLighting(false);
    this.flames = this.model.flames.map(({ size }) => world.addBillboard(0, 0, 0, addPixelTexture(scene, "stage_flame", createFlameArt))
      .setSize(0.34 * size, 0.56 * size).setLighting(false).setGlow(1));
  }

  public place(x: number, y: number, z: number, spin = 0, scale = 1): this {
    const [cos, sin] = [Math.cos(spin) * scale, Math.sin(spin) * scale];
    const { width, depth, flames } = this.model;
    this.mesh.setPosition(x, y, z).setRotation(0, spin, 0).setScale(scale);
    this.shadow.setPosition(x - depth / 2 * sin, y + 0.012, z - depth / 2 * cos + 0.04).setRotation(0, spin, 0).setSize(width * 1.16 * scale, 1, (depth + 0.24) * scale);
    this.flames.forEach((flame, index) => {
      const at = flames[index]!;
      flame.setPosition(x + at.x * cos + at.z * sin, y + (at.y - 0.2 * at.size) * scale, z - at.x * sin + at.z * cos);
    });
    return this;
  }

  public show(visible: boolean, alpha = 1, tint = 0xffffff): this {
    this.mesh.setVisible(visible).setAlpha(alpha).setTint(tint);
    this.shadow.setVisible(visible).setAlpha(alpha * 0.8);
    for (const flame of this.flames) flame.setVisible(visible).setAlpha(alpha);
    return this;
  }

  public destroy(): void {
    this.mesh.destroy();
    this.shadow.destroy();
    for (const flame of this.flames) flame.destroy();
  }
}
