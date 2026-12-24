import * as Phaser from "phaser";
import { TILE_SIZE } from "../../config";
import { MAP_HEIGHT, MAP_WIDTH } from "../../data/mapTypes";
import type { LayoutRect } from "../../systems/layout";
import { getPropModelKey } from "../../systems/propModels";
import { getWorldCityArtProfile } from "../../systems/worldCityArt";
import { DENSE_FRAME } from "../pixelTexture";
import { getSoftTexture } from "./depthWorld";
import { SolidProp } from "./propMesh";

type Drawable = Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
type Anchored = Phaser.GameObjects.Text | Phaser.GameObjects.Container;

/** Sprites from here up are interface or screen weather, and stay on the glass. */
const SCREEN_DEPTH = 15;
const SAIL_HEIGHT = 1.28;
/** Billboards lean away from a high lens, so they are drawn taller to keep their painted height. */
const STRETCH = 1.16;
const HOP = 0.4;

/** The flat map's own scenery, which the 3D world builds for itself. */
const REPLACED = new Set([
  "city-building-facades", "city-building-roofs", "city-tower-base", "city-tower-upper",
  "city-window-light", "city-lantern-light", "dungeon-torches",
]);
const AIRBORNE = /^(ambient-(butterfly|firefly|leaf|snowMote|dust|ember)|city-theme-mote|city-street-light|footstep-puff|city-chimney-smoke)$/;
const LYING = /(^|_|-)(rug|glint|birdShadow|bird_shadow)$/;
const GLOWING = /^(ambient-(firefly|ember|glint)|city-street-light)$/;

type Role = "stand" | "ground" | "air" | "model" | "hidden";

interface Twin {
  readonly solid: SolidProp | null;
  readonly mesh: Phaser.GameObjects.Billboard3D | Phaser.GameObjects.Mesh3D;
  readonly shadow: Phaser.GameObjects.Mesh3D | null;
  readonly fire: Phaser.GameObjects.Light3D | null;
  readonly role: Role;
  texture: string;
  frame: string | number;
  state: string;
  seen: number;
}

interface Anchor { x: number; y: number; shownX: number; shownY: number }

export interface ScreenPoint { readonly x: number; readonly y: number; readonly distance: number }

function getModelKey(sprite: Drawable): string | null {
  return getPropModelKey(sprite.texture.key, sprite.displayWidth / TILE_SIZE, sprite.displayHeight / TILE_SIZE);
}

function getRole(sprite: Drawable): Role {
  if (sprite.name === "city-chimney-smoke" || REPLACED.has(sprite.name)) return "hidden";
  if (AIRBORNE.test(sprite.name)) return "air";
  const { key } = sprite.texture;
  if (key.startsWith("world-city-")) {
    // One miniature stands for all of a town's painted tiles, in front of its gate.
    const { columns, rows } = getWorldCityArtProfile(key.slice("world-city-".length));
    return sprite.frame.name === `${Math.floor(columns / 2)},${rows - 1}` ? "model" : "hidden";
  }
  if (key.startsWith("trap_") || key.startsWith("puzzle_plate") || LYING.test(sprite.name) || LYING.test(key) || sprite.name === "city-walkthrough-rug") return "ground";
  return getModelKey(sprite) ? "model" : "stand";
}

/**
 * Keeps one 3D stand-in per live map sprite.
 *
 * The flat sprites stay the only game objects that managers, tweens and tests know. Before each
 * frame their place, frame, tint and opacity are copied, and the originals are left undrawn.
 */
export class WorldMirror {
  private readonly twins = new Map<Drawable, Twin>();
  private readonly anchors = new Map<Anchored, Anchor>();
  private readonly venues = new Map<Phaser.GameObjects.Container, SolidProp>();
  private tick = 0;

  public constructor(
    private readonly scene: Phaser.Scene, private readonly world: Phaser.GameObjects.World3D,
    private readonly surfaceAt: (x: number, z: number) => number,
    private readonly project: (x: number, y: number, z: number) => ScreenPoint,
  ) {}

  /** Copies every sprite; returns whether the picture has to be drawn again. */
  public sync(isTile: (object: Phaser.GameObjects.GameObject) => boolean): boolean {
    this.tick++;
    let changed = false;
    for (const object of this.scene.children.list) {
      if (isTile(object)) this.hide(object);
      else if (this.visit(object, 0, 0, true)) changed = true;
    }
    for (const [sprite, twin] of this.twins) {
      if (twin.seen === this.tick) continue;
      this.drop(sprite, twin);
      changed = true;
    }
    for (const [venue, prop] of this.venues) {
      if (venue.active) continue;
      prop.destroy();
      this.venues.delete(venue);
      changed = true;
    }
    for (const object of this.anchors.keys()) if (!object.active) this.anchors.delete(object);
    return changed;
  }

  private hide(object: Phaser.GameObjects.GameObject): void {
    object.cameraFilter |= this.scene.cameras.main.id;
  }

  private visit(object: Phaser.GameObjects.GameObject, offsetX: number, offsetY: number, visible: boolean): boolean {
    const { depth = 0 } = object as Phaser.GameObjects.GameObject & { depth?: number };
    if (depth >= SCREEN_DEPTH && object.getData("worldSprite") !== true) return false;
    if (object instanceof Phaser.GameObjects.Sprite || object instanceof Phaser.GameObjects.Image) {
      if (object.scrollFactorX === 0 || object instanceof Phaser.GameObjects.World3D) return false;
      this.hide(object);
      return this.copy(object, offsetX, offsetY, visible && object.visible);
    }
    if (object instanceof Phaser.GameObjects.Container) {
      const sprites = object.list.some((child) => child instanceof Phaser.GameObjects.Sprite || child instanceof Phaser.GameObjects.Image);
      if (object.x !== 0 || object.y !== 0) return false;
      let changed = false;
      for (const child of object.list) {
        if (this.visit(child, offsetX + object.x, offsetY + object.y, visible && object.visible)) changed = true;
        else if (child instanceof Phaser.GameObjects.Container) {
          if (this.showVenue(child, visible && object.visible)) changed = true;
          this.anchor(child);
        }
        else if (sprites && child instanceof Phaser.GameObjects.Graphics) child.setVisible(false);
      }
      return changed;
    }
    if (object instanceof Phaser.GameObjects.Text) this.anchor(object);
    // Map-wide emitters and painted light pools belong to the flat view.
    else if (object instanceof Phaser.GameObjects.Particles.ParticleEmitter || REPLACED.has(object.name)) this.hide(object);
    return false;
  }

  /** A minigame's painted stand becomes a solid one; the person behind it stays a figure. */
  private showVenue(venue: Phaser.GameObjects.Container, visible: boolean): boolean {
    const activity = venue.getData("minigameProp") as string | undefined;
    if (!activity) return false;
    let changed = false;
    let prop = this.venues.get(venue);
    if (!prop) {
      prop = new SolidProp(this.world, `object|venue_${activity}||0|1x1`).place(venue.x / TILE_SIZE + 0.5, 0, venue.y / TILE_SIZE + 1);
      this.venues.set(venue, prop);
      venue.setData("tile", { x: venue.x, y: venue.y });
      changed = true;
    }
    const shown = visible && venue.visible;
    if (prop.mesh.visible !== shown) {
      prop.show(shown);
      changed = true;
    }
    const tile = venue.getData("tile") as { readonly x: number; readonly y: number };
    for (const child of venue.list) {
      if (child instanceof Phaser.GameObjects.Graphics || child instanceof Phaser.GameObjects.Text) child.setVisible(false);
      else if (child instanceof Phaser.GameObjects.Sprite) {
        this.hide(child);
        if (this.copy(child, tile.x, tile.y, shown)) changed = true;
      }
    }
    return changed;
  }

  /** Words and drawn props keep their crisp pixels; only their place follows the lens. */
  private anchor(object: Anchored): void {
    const known = this.anchors.get(object);
    const moved = !known || object.x !== known.shownX || object.y !== known.shownY;
    const base = moved ? { x: object.x, y: object.y } : known;
    const text = object instanceof Phaser.GameObjects.Text;
    const { x: screenX, y: screenY, distance } = text
      ? this.project(base.x / TILE_SIZE, 1.15, base.y / TILE_SIZE + 0.9)
      : this.project(base.x / TILE_SIZE + 0.5, 0, base.y / TILE_SIZE + 0.9);
    const size = object.getData("depthSize") as number | undefined ?? 1;
    if (!text) object.setScale(Math.max(0.5, Math.min(2, this.project(base.x / TILE_SIZE + 1.5, 0, base.y / TILE_SIZE + 0.9).x - screenX) / TILE_SIZE) * size);
    const x = text ? Math.round(screenX) : screenX - TILE_SIZE / 2 * object.scaleX;
    const y = text ? Math.round(screenY) : screenY - (TILE_SIZE - 2) * object.scaleY;
    object.setPosition(distance > 0 ? x : -999, y);
    if (!text) {
      for (const child of object.list) {
        if (child.getData("layoutBounds")) this.declare(child, { x: object.x, y: object.y, width: TILE_SIZE * object.scaleX, height: TILE_SIZE * object.scaleY });
      }
    }
    this.anchors.set(object, { x: base.x, y: base.y, shownX: object.x, shownY: object.y });
  }

  private copy(sprite: Drawable, offsetX: number, offsetY: number, visible: boolean): boolean {
    let twin = this.twins.get(sprite);
    if (twin && twin.texture !== sprite.texture.key && getRole(sprite) === "model" && twin.solid?.key !== getModelKey(sprite)) {
      this.drop(sprite, twin);
      twin = undefined;
    }
    const role = twin?.role ?? getRole(sprite);
    if (role === "hidden") return false;
    // The lift is how much of the sprite's height on the map is really height above the ground.
    const lift = sprite.getData("depthLift") as number | undefined ?? 0;
    const state = `${sprite.x},${sprite.y},${sprite.displayWidth},${sprite.displayHeight},${sprite.originX},${sprite.originY},${sprite.alpha},${sprite.angle},${sprite.flipX},${sprite.flipY},${sprite.tintTopLeft},${visible},${lift},${sprite.depth},${offsetX},${offsetY}`;
    const texture = sprite.texture.key;
    const frame = sprite.texture.has(DENSE_FRAME) ? DENSE_FRAME : sprite.frame.name;
    if (twin && twin.state === state && twin.texture === texture && twin.frame === frame) {
      twin.seen = this.tick;
      return false;
    }
    if (!twin) {
      twin = this.create(sprite, role, frame);
      this.twins.set(sprite, twin);
    } else if (!twin.solid && (twin.texture !== texture || twin.frame !== frame)) twin.mesh.setTexture(sprite.texture, frame);
    Object.assign(twin, { state, texture, frame, seen: this.tick });
    this.place(sprite, twin, offsetX, offsetY, lift, visible);
    return true;
  }

  private create(sprite: Drawable, role: Role, frame: string | number): Twin {
    const lit = !GLOWING.test(sprite.name);
    const fire = sprite.name === "interior-hearth" ? this.world.addLight(0, 0.8, 0, 6.5, 0xffa860, 1.6) : null;
    const modelKey = role === "model" ? getModelKey(sprite) : null;
    if (modelKey) {
      const solid = new SolidProp(this.world, modelKey);
      return { role, texture: "", frame: "", state: "", seen: 0, shadow: null, fire, solid, mesh: solid.mesh };
    }
    if (role === "ground") {
      return { role, texture: "", frame: "", state: "", seen: 0, shadow: null, fire, solid: null,
        mesh: this.world.addPlane(0, 0, 0, 1, 1, sprite.texture, frame).setTransparent(true) };
    }
    const mesh = this.world.addBillboard(0, 0, 0, sprite.texture, frame).setLighting(lit && role !== "air").setCastShadow(role === "stand");
    if (role === "air") mesh.setTransparent(true);
    if (!lit) mesh.setBlendMode(Phaser.BlendModes.ADD);
    const shadow = role === "stand" ? this.world.addPlane(0, 0, 0, 1, 1, getSoftTexture(this.scene, "blob")).setTransparent(true).setLighting(false) : null;
    return { role, texture: "", frame: "", state: "", seen: 0, mesh, shadow, fire, solid: null };
  }

  private place(sprite: Drawable, twin: Twin, offsetX: number, offsetY: number, lift: number, visible: boolean): void {
    const { mesh, shadow, role } = twin;
    const width = sprite.displayWidth / TILE_SIZE;
    const height = sprite.displayHeight / TILE_SIZE;
    const left = (sprite.x + offsetX) / TILE_SIZE - sprite.originX * width;
    const top = (sprite.y + offsetY + lift) / TILE_SIZE - sprite.originY * height;
    const middle = left + width / 2;
    if (twin.solid) {
      this.placeModel(sprite, twin.solid, middle, top + height, lift);
      twin.solid.show(visible && sprite.alpha > 0.01, sprite.alpha, sprite.tintTopLeft);
      twin.fire?.setPosition(middle, 0.8, top + height + 0.5);
      return;
    }
    mesh.setTint(sprite.tintTopLeft).setAlpha(sprite.alpha).setVisible(visible && sprite.alpha > 0.01);
    if (role === "ground") {
      mesh.setPosition(middle, 0.02 + sprite.depth * 0.001, top + height / 2).setSize(width, 1, height).setRotation(0, -sprite.rotation, 0);
      return;
    }
    const billboard = mesh as Phaser.GameObjects.Billboard3D;
    billboard.setFlip(sprite.flipX, sprite.flipY).setRotation(-sprite.rotation);
    if (role === "air") {
      const street = sprite.name === "city-street-light";
      const puff = sprite.name === "footstep-puff";
      billboard.setOrigin(0.5, 0.5).setSize(width, height)
        .setPosition(middle, street ? 1.4 : puff ? 0.12 : 0.75, top + height / 2 + (street ? 1.15 : 0.4));
      return;
    }
    // Figures stand on the lower part of their tile; what is drawn later in the flat view stays in front.
    const foot = top + height - 0.16 + sprite.depth * 0.004;
    const ground = this.surfaceAt(middle, foot);
    billboard.setOrigin(0.5, 1).setSize(width, height * STRETCH).setPosition(middle, ground - 0.03 + lift / TILE_SIZE * STRETCH, foot);
    shadow?.setPosition(middle, ground + 0.012, foot - 0.03).setSize(Math.min(width * 0.86, 3), 1, Math.min(0.5, width * HOP))
      .setAlpha(sprite.alpha * 0.8).setVisible(mesh.visible && lift === 0);
  }

  private placeModel(sprite: Drawable, solid: SolidProp, middle: number, front: number, lift: number): void {
    if (sprite.name === "city-windmill-sails") {
      const hub = (sprite.y + 38) / TILE_SIZE;
      solid.place(middle, SAIL_HEIGHT, hub - 0.08).mesh.setRotation(0, 0, -sprite.rotation);
    } else if (sprite.name === "interior-window") {
      // Windows hang on the inner face of the side walls.
      const left = middle < MAP_WIDTH / 2;
      solid.place(middle + (left ? 0.5 : -0.5), 0, front - 1, left ? Math.PI / 2 : -Math.PI / 2);
    } else if (sprite.name === "city-sign") solid.place(middle, 0, sprite.getData("signFoot") as number);
    else solid.place(middle, this.surfaceAt(middle, front - 0.5) + lift / TILE_SIZE, front, 0, sprite.name === "puzzle-element" ? sprite.scaleX : 1);
  }

  /** The nearest interactive sprite drawn under a point of the screen. */
  public pick(x: number, y: number): Drawable | null {
    let best: { readonly sprite: Drawable; readonly distance: number } | null = null;
    for (const [sprite, twin] of this.twins) {
      if (!sprite.input?.enabled || !twin.mesh.visible) continue;
      const { bottom, top, reach } = this.outline(twin);
      if (Math.abs(x - bottom.x) > reach || y > bottom.y + 3 || y < top - 3) continue;
      if (!best || bottom.distance < best.distance) best = { sprite, distance: bottom.distance };
    }
    return best?.sprite ?? null;
  }

  /** Keeps the bounds that clicks and layout checks rely on where the figures are drawn. */
  public declareBounds(): void {
    for (const [sprite, twin] of this.twins) {
      if (!sprite.getData("layoutBounds")) continue;
      const { bottom, top, reach } = this.outline(twin);
      // Figures overlap in perspective, so each claims only its middle.
      const middle = (top + bottom.y) / 2;
      const height = (bottom.y - top) * 0.3;
      this.declare(sprite, { x: bottom.x - reach * 0.3, y: middle - height / 2, width: reach * 0.6, height });
    }
  }

  private declare(object: Phaser.GameObjects.GameObject, bounds: LayoutRect): void {
    const width = MAP_WIDTH * TILE_SIZE;
    const height = MAP_HEIGHT * TILE_SIZE;
    object.setData("layoutBounds", bounds).setData("layoutAuditIgnore",
      bounds.x < 0 || bounds.y < 0 || bounds.x + bounds.width > width || bounds.y + bounds.height > height);
  }

  private outline({ mesh, role, solid }: Twin): { readonly bottom: ScreenPoint; readonly top: number; readonly reach: number } {
    if (solid) {
      const { width, height, depth } = solid.model;
      const bottom = this.project(mesh.x, mesh.y, mesh.z);
      const top = this.project(mesh.x, mesh.y + height, mesh.z - depth / 2).y;
      return { bottom, top, reach: Math.max(10, this.project(mesh.x + width / 2, mesh.y, mesh.z).x - bottom.x) };
    }
    const flat = role === "ground";
    const bottom = this.project(mesh.x, mesh.y, mesh.z + (flat ? mesh.depth / 2 : 0));
    const top = this.project(mesh.x, mesh.y + (flat ? 0 : mesh.height), mesh.z - (flat ? mesh.depth / 2 : 0)).y;
    return { bottom, top, reach: Math.max(10, this.project(mesh.x + mesh.width / 2, mesh.y, mesh.z).x - bottom.x) };
  }

  private drop(sprite: Drawable, twin: Twin): void {
    if (twin.solid) twin.solid.destroy();
    else twin.mesh.destroy();
    twin.shadow?.destroy();
    if (twin.fire) this.world.removeLight(twin.fire);
    this.twins.delete(sprite);
  }
}
