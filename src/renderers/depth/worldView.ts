import * as Phaser from "phaser";
import { GAME_HEIGHT, TILE_SIZE } from "../../config";
import { MAP_HEIGHT, MAP_WIDTH } from "../../data/mapTypes";
import { isReducedMotionEnabled } from "../../systems/accessibility";
import { TimePeriod } from "../../systems/daynight";
import { getSceneLight, type SceneLight } from "../../systems/sceneLight";
import { WeatherType } from "../../systems/weather";
import { applyLens, applySceneLight, DepthView, getSoftTexture } from "./depthWorld";
import { WorldMirror, type ScreenPoint } from "./worldMirror";
import { WorldTiles, type PlaceKind, type PlaceSource } from "./worldTiles";

const WIDTH = MAP_WIDTH * TILE_SIZE;
/** Runs under the message bar, so the world fills the whole canvas. */
const HEIGHT = GAME_HEIGHT;
const FOV = 30;
/** How far the lens looks down, how far away it is, and how close to the map edge it may aim. */
const SHOTS: Readonly<Record<PlaceKind, { readonly pitch: number; readonly distance: number; readonly edgeX: number; readonly north: number; readonly south: number }>> = {
  world: { pitch: 0.56, distance: 19, edgeX: 4.6, north: 2.6, south: 2.4 },
  city: { pitch: 0.53, distance: 18.5, edgeX: 4.6, north: 2.6, south: 2.4 },
  room: { pitch: 0.78, distance: 18, edgeX: 6.6, north: 6.2, south: 5 },
  dungeon: { pitch: 0.8, distance: 19, edgeX: 4, north: 3, south: 2.6 },
};
const FOLLOW_RATE = 10;

export interface MapPoint { readonly x: number; readonly y: number }

/** The explored map as a lit 3D world, seen through a lens that follows the hero. */
export class WorldView {
  private readonly view: DepthView;
  private readonly tiles: WorldTiles;
  private readonly mirror: WorldMirror;
  private readonly shot: typeof SHOTS[PlaceKind];
  private readonly shafts: Phaser.GameObjects.Mesh3D[] = [];
  private readonly vignette: Phaser.GameObjects.Image | null;
  private readonly aim = { x: MAP_WIDTH / 2, z: MAP_HEIGHT / 2, zoom: 1, ready: false };
  private focus: { readonly point: MapPoint; readonly zoom: number } | null = null;
  private lightKey = "";
  private seconds = 0;
  private delta = 0;
  private lens = "";

  private constructor(
    private readonly scene: Phaser.Scene, view: DepthView, private readonly source: PlaceSource,
    private readonly sprites: () => readonly (readonly Phaser.GameObjects.Sprite[])[],
    private readonly hero: () => MapPoint | null, private readonly onMoved: () => void,
  ) {
    this.view = view;
    view.image.setName("world-view");
    this.shot = SHOTS[source.kind];
    const { world } = view;
    const full = view.quality === "full";
    world.camera.setPerspective(FOV, 1, 120);
    if (full) world.setShadows(26, 1024, 0.5).setGlow(1.4, 1);
    if (full) world.setTiledLights(8);
    this.tiles = new WorldTiles(scene, world, source, full);
    this.mirror = new WorldMirror(scene, world, (x, z) => this.tiles.surfaceAt(x, z), (x, y, z) => this.project(x, y, z));
    // Without a graphics card a see-through layer over the whole screen costs as much as the world behind it.
    this.vignette = !full ? null : scene.add.image(0, 0, getSoftTexture(scene, "vignette")).setOrigin(0, 0).setDisplaySize(WIDTH, HEIGHT)
      .setDepth(14.9).setScrollFactor(0).setName("world-vignette");
    if (source.kind === "world" || source.kind === "city") this.addShafts();
    applyLens(view, { blur: 0.36, saturation: 0.14 });
    view.setStill(true);
    view.setBeforeDraw(() => this.update());
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tickClock, this);
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.pointerDown, this);
  }

  /** Null without WebGL; the painted map is shown then. */
  public static create(
    scene: Phaser.Scene, source: PlaceSource, sprites: () => readonly (readonly Phaser.GameObjects.Sprite[])[],
    hero: () => MapPoint | null, onMoved: () => void,
  ): WorldView | null {
    const view = DepthView.create(scene, WIDTH, HEIGHT, -10, "moving");
    return view ? new WorldView(scene, view, source, sprites, hero, onMoved) : null;
  }

  public destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.tickClock, this);
    this.scene.input?.off(Phaser.Input.Events.POINTER_DOWN, this.pointerDown, this);
    this.tiles.destroy();
    this.vignette?.destroy();
    this.view.destroy();
  }

  public setLight(period: TimePeriod, weather: WeatherType, sheltered: boolean, tint?: number): void {
    const { kind } = this.source;
    const key = `${period}|${weather}|${sheltered}|${tint}`;
    if (key === this.lightKey) return;
    this.lightKey = key;
    let light: SceneLight = getSceneLight(kind === "dungeon" || kind === "room" ? TimePeriod.Dungeon : period, sheltered ? WeatherType.Clear : weather, tint);
    // Painted tiles are already lit, so the open sky adds less than it does to a battle's plain ground.
    light = { ...light, sunIntensity: light.sunIntensity * 0.66 };
    if (kind === "room") light = { ...light, ambient: 0xb09a86, sun: 0xffe2b4, sunIntensity: 0.5, haze: 0x0a0806 };
    if (sheltered) light = { ...light, lamps: 1, shaftAlpha: light.shaftAlpha * 0.6 };
    const { distance } = this.shot;
    applySceneLight(this.view.world, light, distance + 2, distance + (kind === "dungeon" || kind === "room" ? 26 : 19));
    this.tiles.setLamps(light.lamps);
    for (const shaft of this.shafts) shaft.setTint(light.shaft).setVisible(light.shaftAlpha > 0.05).setAlpha(light.shaftAlpha * 0.62);
    this.view.refresh();
  }

  /** Moves in on a conversation; null returns to the hero. */
  public setFocus(focus: { readonly point: MapPoint; readonly zoom: number } | null): void {
    this.focus = focus;
  }

  /** Where a spot on the map appears on screen, `height` tiles above the ground. */
  public toScreen(point: MapPoint, height = 0): ScreenPoint {
    return this.project(point.x / TILE_SIZE, height, point.y / TILE_SIZE);
  }

  private project(x: number, y: number, z: number): ScreenPoint {
    const { world } = this.view;
    const point = world.camera.project(x, y, z);
    return { x: point.x * WIDTH / world.width, y: point.y * HEIGHT / world.height, distance: point.z };
  }

  private addShafts(): void {
    const key = getSoftTexture(this.scene, "shaft");
    for (const [x, z, width] of [[3, 4, 3.4], [10, 9, 4.2], [17, 3, 3.6]] as const) {
      this.shafts.push(this.view.world.addQuad(x, 4, z, width, 13, key).setRotation(0, 0, -0.5)
        .setLighting(false).setTransparent(true).setBlendMode(Phaser.BlendModes.ADD));
    }
  }

  private tickClock(_time: number, delta: number): void {
    // Several ticks can pass between two pictures.
    this.delta = Math.min(0.1, this.delta + delta / 1000);
    this.seconds += delta / 1000;
  }

  private update(): void {
    const keys = this.sprites().map((row) => row.map((sprite) => sprite.texture.key));
    let changed = this.tiles.sync(keys);
    const owned = new Set<Phaser.GameObjects.GameObject>(this.sprites().flat());
    const moved = this.moveCamera();
    this.delta = 0;
    if (this.mirror.sync((object) => owned.has(object))) changed = true;
    const hero = this.hero();
    if (hero && this.tiles.reveal(hero.x / TILE_SIZE, hero.y / TILE_SIZE + 0.35, Math.tan(this.shot.pitch))) changed = true;
    if (this.tiles.hasMotion && !isReducedMotionEnabled()) {
      this.tiles.animate(this.seconds);
      changed = true;
    }
    if (moved) this.onMoved();
    if (changed || moved) {
      this.mirror.declareBounds();
      this.view.refresh();
    }
  }

  private moveCamera(): boolean {
    const { shot, aim, focus } = this;
    const target = focus?.point ?? this.hero();
    if (!target) return false;
    const clamp = Phaser.Math.Clamp;
    const inset = focus ? 0.62 : 1;
    const x = clamp(target.x / TILE_SIZE, shot.edgeX * inset, MAP_WIDTH - shot.edgeX * inset);
    const z = clamp(target.y / TILE_SIZE, shot.north * inset, MAP_HEIGHT - shot.south * inset);
    const zoom = focus?.zoom ?? 1;
    const follow = aim.ready && !isReducedMotionEnabled() ? 1 - Math.exp(-FOLLOW_RATE * this.delta) : 1;
    const settle = (from: number, to: number): number => Math.abs(to - from) < 0.008 ? to : from + (to - from) * follow;
    Object.assign(aim, { x: settle(aim.x, x), z: settle(aim.z, z), zoom: settle(aim.zoom, zoom), ready: true });
    const state = `${aim.x},${aim.z},${aim.zoom}`;
    if (state === this.lens) return false;
    this.lens = state;
    const distance = shot.distance / aim.zoom;
    const pitch = shot.pitch - (aim.zoom - 1) * 0.22;
    this.view.world.camera.setPosition(aim.x, Math.sin(pitch) * distance, aim.z + Math.cos(pitch) * distance)
      .setRotation(-pitch, 0, 0).update();
    return true;
  }

  /** The flat sprites are not drawn, so clicks are matched against where their figures stand. */
  private pointerDown(pointer: Phaser.Input.Pointer, over: readonly Phaser.GameObjects.GameObject[]): void {
    if (over.length > 0) return;
    this.mirror.pick(pointer.x, pointer.y)?.emit(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, pointer);
  }
}
