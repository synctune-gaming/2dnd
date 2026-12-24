import * as Phaser from "phaser";
import type { CityData } from "../data/mapTypes";
import { MAP_HEIGHT, MAP_WIDTH } from "../data/mapTypes";
import { getCityChunkNames } from "../data/map";
import { getScaledBounds, subscribeOverlayReflow } from "../managers/layout";
import { getAccessibilityPreferences } from "../systems/accessibility";
import type { LayoutRect } from "../systems/layout";
import { formatControlPrompt } from "../systems/input";
import type { PlayerState } from "../systems/player";
import { createTownMapPlan, getTownDistricts, type TownMapPlan } from "../systems/townMap";
import { createDimGraphics, createHiddenSummary, createOverlayContainer, createPanelGraphics, paintPanel } from "../utils/ui";
import { UI_COLORS } from "../systems/uiTheme";
import { drawExitMark, drawHeroArrow, drawMapPin } from "./minimapMarkers";

const MARGIN = 10;
const PAD = 14;
const GAP = 8;
const LEGEND_ICON = 8;

interface TownMapCallbacks { onClose(): void; onTravel(district: number): void }
interface LegendRow { readonly text: Phaser.GameObjects.Text; draw(graphics: Phaser.GameObjects.Graphics, x: number, y: number, contrast: boolean): void }
interface DistrictButton { readonly text: Phaser.GameObjects.Text; readonly panel: Phaser.GameObjects.Graphics; readonly here: boolean; hover: boolean; bounds: LayoutRect }

function paintTown(graphics: Phaser.GameObjects.Graphics, plan: TownMapPlan, area: LayoutRect, tile: number, contrast: boolean): void {
  graphics.clear().fillStyle(0x05080b).fillRect(area.x - 2, area.y - 2, area.width + 4, area.height + 4);
  plan.ground.forEach((row, y) => row.forEach((color, x) => {
    graphics.fillStyle(contrast ? 0xbfc5bb : color).fillRect(area.x + x * tile, area.y + y * tile, tile, tile);
  }));
  graphics.fillStyle(0x10161b, 0.45);
  plan.ground.forEach((row, y) => row.forEach((color, x) => {
    if (x > 0 && row[x - 1] !== color) graphics.fillRect(area.x + x * tile - 0.5, area.y + y * tile, 1, tile);
    if (y > 0 && plan.ground[y - 1]![x] !== color) graphics.fillRect(area.x + x * tile, area.y + y * tile - 0.5, tile, 1);
  }));
  for (const { x, y, width, height, color } of plan.roofs) {
    const [left, top, across, down] = [area.x + x * tile, area.y + y * tile, width * tile, height * tile];
    graphics.fillStyle(contrast ? 0x4a5560 : color).fillRect(left, top, across, down)
      .fillStyle(0x000000, 0.22).fillRect(left, top + down / 2, across, down / 2)
      .lineStyle(1, 0x10161b, 0.8).strokeRect(left, top, across, down);
  }
  const center = (value: number, origin: number): number => origin + (value + 0.5) * tile;
  for (const { x, y } of plan.exits) drawExitMark(graphics, center(x, area.x), center(y, area.y), tile * 0.32, contrast);
  for (const { x, y, emblem } of plan.places) {
    if (x !== plan.hero.x || y !== plan.hero.y) drawMapPin(graphics, emblem, center(x, area.x), center(y, area.y), tile * 0.48, contrast);
  }
  drawHeroArrow(graphics, center(plan.hero.x, area.x), center(plan.hero.y, area.y), tile * 0.5);
  graphics.lineStyle(1.5, contrast ? 0xffffff : 0xc4ad7c).strokeRect(area.x - 1, area.y - 1, area.width + 2, area.height + 2);
}

/** The street the hero is on, drawn whole, with a key and a way to walk to the other districts. */
export function createTownMap(
  scene: Phaser.Scene, city: CityData, { position }: PlayerState, callbacks: TownMapCallbacks,
): Phaser.GameObjects.Container {
  const { width, height } = scene.cameras.main;
  const panel = { x: MARGIN, y: MARGIN, width: width - MARGIN * 2, height: height - MARGIN * 2 };
  const plan = createTownMapPlan(city, position.cityChunkIndex, position.x, position.y);
  const overlay = createOverlayContainer(scene, "city-map", 70, panel);
  const addText = (id: string, value: string, size: number, color: string): Phaser.GameObjects.Text => {
    const text = scene.add.text(0, 0, value, { fontSize: `${size}px`, fontFamily: "monospace", color }).setData("layoutId", id);
    overlay.add(text);
    return text;
  };

  const dim = createDimGraphics(scene, width, height);
  dim.setInteractive(new Phaser.Geom.Rectangle(0, 0, width, height), Phaser.Geom.Rectangle.Contains).on("pointerdown", callbacks.onClose);
  const background = createPanelGraphics(scene, panel.x, panel.y, panel.width, panel.height);
  background.setInteractive(new Phaser.Geom.Rectangle(panel.x, panel.y, panel.width, panel.height), Phaser.Geom.Rectangle.Contains);
  const map = scene.add.graphics().setData("layoutId", "city-map-street");
  const key = scene.add.graphics();
  overlay.add([dim, background, map, key]);

  const title = addText("city-map-title", plan.name === city.name ? city.name : `${city.name}: ${plan.name}`, 15, "#ffd700");
  const room = plan.room ? addText("city-map-room", `You are inside: ${plan.room}`, 10, "#c9d4dc") : null;
  const legend: LegendRow[] = [{
    text: addText("city-map-key-you", "You", 10, "#ffffff"), draw: (graphics, x, y) => drawHeroArrow(graphics, x, y, LEGEND_ICON),
  }];
  for (const [emblem, label] of new Map(plan.places.map((place) => [place.emblem, place.label]))) {
    legend.push({
      text: addText(`city-map-key-${emblem}`, label, 10, "#e7d7af"),
      draw: (graphics, x, y, contrast) => drawMapPin(graphics, emblem, x, y, LEGEND_ICON, contrast),
    });
  }
  if (plan.exits.length > 0) legend.push({
    text: addText("city-map-key-exit", "Way out", 10, "#e7d7af"),
    draw: (graphics, x, y, contrast) => drawExitMark(graphics, x, y, LEGEND_ICON * 0.7, contrast),
  });

  const names = getCityChunkNames(city);
  const districts = getTownDistricts(city);
  const paintButton = ({ panel: graphics, bounds, here, hover }: DistrictButton): void => {
    const [border, base] = here ? [0x88ff88, 0x2a4a2e] : hover ? [UI_COLORS.gold, UI_COLORS.selected] : [0x7d8fae, UI_COLORS.raised];
    paintPanel(graphics.clear(), bounds.x, bounds.y, bounds.width, bounds.height, 0.9, border, base);
  };
  const buttons = districts.length === 1 && !plan.room ? [] : districts.map((index): DistrictButton => {
    const here = index === position.cityChunkIndex;
    const graphics = scene.add.graphics().setData("layoutId", `city-map-${index}`)
      .setData("layoutAllowOverlapWith", [`city-map-${index}-name`]);
    overlay.add(graphics);
    const button: DistrictButton = {
      here, panel: graphics, hover: false, bounds: { x: 0, y: 0, width: 0, height: 0 },
      text: addText(`city-map-${index}-name`, here ? `${names[index]} (here)` : names[index]!, 11, here ? "#88ff88" : "#ccccff"),
    };
    if (here) return button;
    graphics.setInteractive(new Phaser.Geom.Rectangle(0, 0, 1, 1), Phaser.Geom.Rectangle.Contains);
    for (const [event, hover] of [["pointerover", true], ["pointerout", false]] as const) {
      graphics.on(event, () => { button.hover = hover; paintButton(button); });
    }
    graphics.on("pointerdown", () => callbacks.onTravel(index));
    return button;
  });
  const hint = addText("city-map-hint",
    formatControlPrompt(buttons.length > 0 ? "Choose a district to go there · M / Esc close" : "M / Esc close"), 9, "#b7c8c3");

  const reflow = (): void => {
    const contrast = getAccessibilityPreferences().highContrast;
    const inner = { x: panel.x + PAD, width: panel.width - PAD * 2 };
    const place = (text: Phaser.GameObjects.Text, x: number, y: number): number => {
      text.setPosition(x, y);
      return getScaledBounds(text).height;
    };
    const centered = (text: Phaser.GameObjects.Text, y: number): number =>
      place(text, inner.x + (inner.width - getScaledBounds(text).width) / 2, y);

    let top = panel.y + GAP;
    top += centered(title, top) + 4;
    if (room) top += centered(room, top) + 4;
    top += 4;

    let bottom = panel.y + panel.height - GAP - getScaledBounds(hint).height;
    centered(hint, bottom);
    const rows: DistrictButton[][] = [];
    let used = Infinity;
    for (const button of buttons) {
      const size = getScaledBounds(button.text);
      button.bounds = { x: 0, y: 0, width: size.width + 20, height: size.height + 12 };
      if (used + button.bounds.width > inner.width) { rows.push([]); used = 0; }
      rows[rows.length - 1]!.push(button);
      used += button.bounds.width + GAP;
    }
    for (const row of rows.reverse()) {
      const rowHeight = Math.max(...row.map(({ bounds }) => bounds.height));
      bottom -= rowHeight + GAP;
      let x = inner.x + (inner.width - row.reduce((sum, { bounds }) => sum + bounds.width, GAP * (row.length - 1))) / 2;
      for (const button of row) {
        button.bounds = { ...button.bounds, x, y: bottom };
        place(button.text, x + 10, bottom + 6);
        const hitArea = button.panel.input?.hitArea as Phaser.Geom.Rectangle | undefined;
        hitArea?.setTo(x, bottom, button.bounds.width, button.bounds.height);
        button.panel.setData("layoutBounds", button.bounds);
        paintButton(button);
        x += button.bounds.width + GAP;
      }
    }
    bottom -= GAP;

    const keyWidth = LEGEND_ICON * 2 + 6 + Math.max(...legend.map(({ text }) => getScaledBounds(text).width));
    const tile = Math.min((inner.width - keyWidth - PAD) / MAP_WIDTH, (bottom - top) / MAP_HEIGHT);
    const area = { x: 0, y: 0, width: tile * MAP_WIDTH, height: tile * MAP_HEIGHT };
    area.x = inner.x + (inner.width - area.width - PAD - keyWidth) / 2;
    area.y = top + (bottom - top - area.height) / 2;
    map.setData("layoutBounds", area);
    paintTown(map, plan, area, tile, contrast);

    const keyX = area.x + area.width + PAD;
    const rowHeight = Math.min(24, (bottom - top) / legend.length);
    key.clear();
    legend.forEach(({ text, draw }, index) => {
      const middle = area.y + rowHeight * (index + 0.5);
      draw(key, keyX + LEGEND_ICON, middle, contrast);
      place(text, keyX + LEGEND_ICON * 2 + 6, middle - getScaledBounds(text).height / 2);
    });
  };
  const summary = createHiddenSummary("town-map-summary");
  summary.setAttribute("aria-label", plan.description);
  const unsubscribe = subscribeOverlayReflow(scene, reflow);
  overlay.once(Phaser.GameObjects.Events.DESTROY, () => { unsubscribe(); summary.remove(); });
  reflow();
  return overlay;
}
