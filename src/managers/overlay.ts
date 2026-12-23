/**
 * OverlayManager — manages all UI overlays in the overworld scene:
 * equip (gear/skills/items), menu, settings, world map, stat allocation,
 * inn confirmation, bank, and town picker.
 */

import { formatControlPrompt } from "../systems/input";
import * as Phaser from "phaser";
import { getNextLevelXP } from "../systems/classProgression";
import { getSecretIslands, isIslandCityAvailable } from "../systems/islandAccess";
import {
  MAP_WIDTH,
  MAP_HEIGHT,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  CITIES,
  Terrain,
  getChunk,
  getCity,
  getCityForTown,
  getInnCost,
  hasSparkleAt,
  getCityChunkCount,
  getCityChunk,
  getCityChunkNames,
  getCityChunkSpawn,
  getCityChunkShops,
} from "../data/map";
import { getSpell } from "../data/spells";
import { getAbility } from "../data/abilities";
import { getItemDescription } from "../data/items";
import { getMount } from "../data/mounts";
import {
  type PlayerState,
  type PlayerStats,
  xpForLevel,
  applyBankInterest,
  equipOffHand,
  castSpellOutsideCombat,
  useAbilityOutsideCombat,
  useItem,
  isLightWeapon,
  getArmorClass,
  getAttackModifier,
} from "../systems/player";
import { restPartyAtInn } from "../systems/party";
import { getPlayerClass } from "../systems/classes";
import {
  getActorStartingClass,
  getProficiencyBonus,
  prepareHeroLevelUp,
  prepareNextHeroLevelUp,
} from "../systems/classProgression";
import { HeroProgressionManager } from "./heroProgression";
import { abilityModifier } from "../systems/dice";
import { CYCLE_LENGTH } from "../systems/daynight";
import { audioEngine } from "../systems/audio";
import { createEffectDicePresentation } from "../systems/dicePresentation";
import { presentDiceResult } from "./dicePresentation";
import {
  CONTINENTS,
  MERCHANT_ROUTES,
  PORTS,
  getIslandForCity,
  type MerchantRouteId,
  type PortId,
} from "../data/nautical";
import { isReducedMotionEnabled } from "../systems/accessibility";
import {
  addSettingsControls,
  SETTINGS_PANEL_HEIGHT,
  SETTINGS_PANEL_WIDTH,
} from "../renderers/settings";
import { layoutEquipmentColumn } from "../renderers/equipmentLayout";
import { renderEscapeMenu } from "../renderers/escapeMenu";
import { drawWorldCityLandmark } from "../renderers/worldCities";
import { getWorldCityArtProfile } from "../systems/worldCityArt";
import type { CodexData } from "../systems/codex";
import type { Item } from "../data/items";
import {
  calcPanelLayout,
  createDimGraphics,
  createOverlayContainer,
  createPanelGraphics,
} from "../utils/ui";
import { createBattleTimingSettingsOverlay } from "./battleTimingSettings";
import { getScaledBounds, subscribeOverlayReflow, syncInteractiveHitArea } from "./layout";
import { WORLD_ART_COLORS } from "../systems/terrainArt";
import {
  intersectRects,
  layoutAnchoredLabels,
  layoutResponsiveGrid,
  moveGridSelection,
  restoreLayoutFocus,
  type GridNavigationDirection,
} from "../systems/layout";
import { UI_COLORS, UI_CSS } from "../systems/uiTheme";
import { TILE_SIZE, debugLog } from "../config";
import {
  getQuestAccessDecision,
  getQuestDangerState,
  markQuestWarningSeen,
} from "../systems/quests";
import {
  getEscapeMenuEntries,
  isFeatureAvailable,
  type EscapeMenuAction,
  type EscapeMenuEntry,
} from "../systems/featureDiscovery";
import { getCampaignDifficultyRules, scaleCost, type DifficultySelection } from "../systems/difficulty";
import { DifficultyOverlayManager } from "./difficulty";
import type { DifficultyOverlayFeedback } from "./difficulty";

/** Callbacks the OverlayManager uses to interact with the parent scene. */
export interface OverlayCallbacks {
  isInputBlocked?: () => boolean;
  updateHUD: () => void;
  autoSave: () => void;
  showMessage: (text: string, color?: string) => void;
  renderMap: () => void;
  applyDayNightTint: () => void;
  createPlayer: () => void;
  refreshPlayerSprite: () => void;
  respawnCityNpcs: () => void;
  saveAndReturnToTitle: () => void;
  getTimeStep: () => number;
  setTimeStep: (t: number) => void;
  evacuateDungeon: () => void;
  getHUDInfo: () => string;
  openInventory: () => void;
  openParty: () => void;
  openQuestJournal: () => void;
  openChronicle: () => void;
  openCodex: () => void;
  openAchievements: () => void;
  openGathering: () => void;
  openCrafting: () => void;
  openMinigames: () => void;
  openDevotion: () => void;
  openTips: () => void;
  openSaveSlots: () => void;
  fadeOutAndIn: (atBlack: () => void, duration: number) => boolean;
  travelMerchantRoute: (
    routeId: MerchantRouteId,
    currentPortId: PortId,
  ) => void;
  onStateChange?(): void;
  changeCampaignRules?(selection: DifficultySelection): DifficultyOverlayFeedback;
}

export class OverlayManager {
  private scene: Phaser.Scene;
  private callbacks: OverlayCallbacks;
  private readonly difficultyManager: DifficultyOverlayManager;
  private readonly progression: HeroProgressionManager;

  // Overlay containers
  equipOverlay: Phaser.GameObjects.Container | null = null;
  statOverlay: Phaser.GameObjects.Container | null = null;
  menuOverlay: Phaser.GameObjects.Container | null = null;
  worldMapOverlay: Phaser.GameObjects.Container | null = null;
  settingsOverlay: Phaser.GameObjects.Container | null = null;
  innConfirmOverlay: Phaser.GameObjects.Container | null = null;
  bankOverlay: Phaser.GameObjects.Container | null = null;
  townPickerOverlay: Phaser.GameObjects.Container | null = null;
  cityMapOverlay: Phaser.GameObjects.Container | null = null;
  private menuSelectedIndex = 0;
  private menuEntries: EscapeMenuEntry[] = [];
  private menuButtons: Phaser.GameObjects.Text[] = [];
  private reflowMenu: (() => void) | null = null;
  private menuPlayer: PlayerState | null = null;
  private menuDefeatedBosses: Set<string> | null = null;
  private menuCodex: CodexData | null = null;

  // Pagination state
  equipPage: "gear" | "skills" | "items" = "gear";
  gearWeaponPage = 0;
  gearOffHandPage = 0;
  gearArmorPage = 0;
  gearShieldPage = 0;
  gearMountPage = 0;
  itemsPage = 0;
  spellsPage = 0;
  abilitiesPage = 0;
  pendingTeleportCost = 0;

  constructor(scene: Phaser.Scene, callbacks: OverlayCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.difficultyManager = new DifficultyOverlayManager(scene);
    this.progression = new HeroProgressionManager(scene, {
      autoSave: callbacks.autoSave,
      updateHUD: () => {
        callbacks.updateHUD();
        callbacks.refreshPlayerSprite();
      },
      showMessage: callbacks.showMessage,
      isInputBlocked: () => callbacks.isInputBlocked?.() ?? false,
    });
  }

  // ── Query ──────────────────────────────────────────────────────────

  /** Check if any overlay is currently open. */
  isOpen(): boolean {
    return !!(
      this.equipOverlay ||
      this.difficultyManager.isOpen() ||
      this.statOverlay ||
      this.menuOverlay ||
      this.worldMapOverlay ||
      this.settingsOverlay ||
      this.innConfirmOverlay ||
      this.bankOverlay ||
      this.townPickerOverlay ||
      this.cityMapOverlay
      || this.progression.isOpen()
    );
  }

  getMenuDebugState(player: PlayerState): string {
    if (this.difficultyManager.isOpen()) return this.difficultyManager.getDebugState();
    if (this.settingsOverlay) return " [SETTINGS]";
    if (!this.menuOverlay) return this.progression.getDebugState();
    const entries = getEscapeMenuEntries(player);
    const selected = entries[this.menuSelectedIndex]?.action ?? "-";
    return ` [MENU] [MENU_ENTRIES:${entries.map((entry) => entry.action).join(",")}]`
      + ` [MENU_SELECTION:${selected}]`;
  }

  /** Safely destroy and nullify specific overlays by property name. */
  private closeOverlays(...names: (keyof Pick<OverlayManager,
    "equipOverlay" | "statOverlay" | "menuOverlay" | "worldMapOverlay" |
    "settingsOverlay" | "innConfirmOverlay" | "bankOverlay" | "townPickerOverlay" |
    "cityMapOverlay"
  >)[]): void {
    for (const name of names) {
      const overlay = this[name];
      if (overlay) {
        if (name === "menuOverlay") this.clearMenuInput();
        overlay.destroy();
        this[name] = null;
      }
    }
  }

  /** Destroy all overlays. */
  destroyAll(): void {
    this.difficultyManager.close(false);
    this.progression.close();
    this.scene.input.keyboard?.off("keydown", this.handleEquipKeyDown, this);
    this.scene.input.keyboard?.off("keyup", this.handleEquipKeyUp, this);
    this.pendingEquipProgression = false;
    this.closeOverlays(
      "equipOverlay", "statOverlay", "menuOverlay", "worldMapOverlay",
      "settingsOverlay", "innConfirmOverlay", "bankOverlay", "townPickerOverlay",
      "cityMapOverlay",
    );
  }

  // ── Equip Overlay ──────────────────────────────────────────────────

  /** Toggle the equip overlay open/closed. */
  toggleEquipOverlay(player: PlayerState): void {
    if (this.equipOverlay) {
      this.scene.input.keyboard?.off("keydown", this.handleEquipKeyDown, this);
      this.scene.input.keyboard?.off("keyup", this.handleEquipKeyUp, this);
      this.pendingEquipProgression = false;
      this.equipOverlay.destroy();
      this.equipOverlay = null;
      return;
    }
    this.equipPage = "gear";
    this.equipInfoPage = 0;
    this.equipBodyPage = 0;
    this.gearWeaponPage = 0;
    this.gearOffHandPage = 0;
    this.gearArmorPage = 0;
    this.gearShieldPage = 0;
    this.gearMountPage = 0;
    this.itemsPage = 0;
    this.spellsPage = 0;
    this.abilitiesPage = 0;
    this.buildEquipOverlay(player);
  }

  private equipPlayer: PlayerState | null = null;
  private equipInfoPage = 0;
  private equipBodyPage = 0;
  private equipInfoPageCount = 1;
  private equipBodyPageCount = 1;
  private pendingEquipProgression = false;
  private readonly handleEquipKeyDown = (event: KeyboardEvent): void => {
    if (!this.equipOverlay || !this.equipPlayer) return;
    if (event.key === "PageUp" || event.key === "PageDown") {
      const direction = event.key === "PageUp" ? -1 : 1;
      this.equipInfoPage = Math.max(0, Math.min(this.equipInfoPage + direction, this.equipInfoPageCount - 1));
      this.equipBodyPage = Math.max(0, Math.min(this.equipBodyPage + direction, this.equipBodyPageCount - 1));
      event.preventDefault();
      this.buildEquipOverlay(this.equipPlayer);
      return;
    }
    if (event.key !== "Tab" || event.repeat) return;
    event.preventDefault();
    this.pendingEquipProgression = true;
  };
  private readonly handleEquipKeyUp = (event: KeyboardEvent): void => {
    if (event.key !== "Tab") return;
    const pending = this.pendingEquipProgression;
    this.pendingEquipProgression = false;
    if (pending && this.equipOverlay && this.equipPlayer) this.showProgressionOverlay(this.equipPlayer);
  };

  /** Build (or rebuild) the equip overlay panel. */
  buildEquipOverlay(player: PlayerState): void {
    this.equipPlayer = player;
    this.scene.input.keyboard?.off("keydown", this.handleEquipKeyDown, this);
    this.scene.input.keyboard?.on("keydown", this.handleEquipKeyDown, this);
    this.scene.input.keyboard?.off("keyup", this.handleEquipKeyUp, this);
    this.scene.input.keyboard?.on("keyup", this.handleEquipKeyUp, this);
    if (this.equipOverlay) {
      this.equipOverlay.destroy();
      this.equipOverlay = null;
    }

    const w = this.scene.cameras.main.width;
    const h = this.scene.cameras.main.height;
    const infoPanelW = 150;
    const panelW = 280;
    const totalW = infoPanelW + panelW + 6;
    const panelH = 470;
    const startX = Math.floor((w - totalW) / 2);
    const px = startX + infoPanelW + 6; // right panel (gear/skills/items)
    const py = Math.floor((h - panelH) / 2) - 20;

    this.equipOverlay = createOverlayContainer(this.scene, "equipment", 50, {
      x: startX, y: py, width: totalW, height: panelH,
    });
    const unsubscribeReflow = subscribeOverlayReflow(this.scene, () => this.buildEquipOverlay(player));
    this.equipOverlay.once(Phaser.GameObjects.Events.DESTROY, unsubscribeReflow);

    // Dim background
    const dim = createDimGraphics(this.scene, w, h, 0.5);
    dim.setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), Phaser.Geom.Rectangle.Contains);
    dim.on("pointerdown", () => this.toggleEquipOverlay(player));
    this.equipOverlay.add(dim);

    // --- Left info panel ---
    const ipx = startX;
    const infoBg = createPanelGraphics(this.scene, ipx, py, infoPanelW, panelH, 0.95, 0xc0a060);
    this.equipOverlay.add(infoBg);

    const beforeInfo = new Set(this.equipOverlay.list);
    this.buildInfoPanel(player, ipx + 8, py + 8, infoPanelW - 16);
    const infoObjects = this.equipOverlay.list.filter((object) => !beforeInfo.has(object));
    const info = layoutEquipmentColumn(this.scene, this.equipOverlay, infoObjects, "equipment-info", {
      x: ipx + 8, y: py + 8, width: infoPanelW - 16, height: panelH - 16,
    }, this.equipInfoPage, (page) => {
      this.equipInfoPage = page;
      this.buildEquipOverlay(player);
    });
    this.equipInfoPage = info.page;
    this.equipInfoPageCount = info.count;

    // --- Right panel background ---
    const bg = createPanelGraphics(this.scene, px, py, panelW, panelH, 0.95, 0xc0a060);
    this.equipOverlay.add(bg);

    // Tab bar
    const tabY = py + 8;
    const tabPositions = [0.17, 0.5, 0.83];
    const tabs: { label: string; page: "gear" | "skills" | "items" }[] = [
      { label: "⚔ Gear", page: "gear" },
      { label: "✦ Skills", page: "skills" },
      { label: "🎒 Items", page: "items" },
    ];
    const ulGfx = this.scene.add.graphics();
    ulGfx.lineStyle(2, 0xffd700, 1);
    let tabHeight = 0;
    for (let t = 0; t < 3; t++) {
      const tx = px + panelW * tabPositions[t];
      const tab = this.scene.add.text(tx, tabY, tabs[t].label, {
        fontSize: "12px", fontFamily: "monospace",
        color: this.equipPage === tabs[t].page ? "#ffd700" : "#888",
      }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
      const pg = tabs[t].page;
      tab.on("pointerdown", () => {
        this.equipPage = pg;
        this.equipBodyPage = 0;
        this.buildEquipOverlay(player);
      });
      if (tabs[t].page === "skills") this.addMeasuredAction(tab, "equip-skills-tab");
      else this.equipOverlay.add(tab);
      if (this.equipPage === tabs[t].page) {
        ulGfx.lineBetween(tx - 28, tabY + tab.displayHeight + 3, tx + 28, tabY + tab.displayHeight + 3);
      }
      tabHeight = Math.max(tabHeight, tab.displayHeight);
    }
    this.equipOverlay.add(ulGfx);

    const hint = this.scene.add.text(px + panelW / 2, py + panelH - 8,
      "PageUp/Down: pages; Tab: progression; E: close", {
        fontSize: "10px", fontFamily: "monospace", color: "#90a4ae",
        align: "center", wordWrap: { width: panelW - 24, useAdvancedWrap: true },
      }).setOrigin(0.5, 1).setData("layoutId", "equipment-hint");
    this.equipOverlay.add(hint);
    const beforeBody = new Set(this.equipOverlay.list);
    const bodyY = tabY + tabHeight + 10;
    const bodyHeight = hint.getBounds().y - 10 - bodyY;
    if (this.equipPage === "gear") {
      this.buildEquipGearPage(player, px, bodyY, panelW, bodyHeight);
    } else if (this.equipPage === "skills") {
      this.buildEquipSkillsPage(player, px, bodyY, panelW, bodyHeight);
    } else {
      this.buildEquipItemsPage(player, px, bodyY, panelW, bodyHeight);
    }
    const bodyObjects = this.equipOverlay.list.filter((object) => !beforeBody.has(object));
    const body = layoutEquipmentColumn(this.scene, this.equipOverlay, bodyObjects, "equipment-body", {
      x: px + 12, y: bodyY, width: panelW - 24, height: bodyHeight,
    }, this.equipBodyPage, (page) => {
      this.equipBodyPage = page;
      this.buildEquipOverlay(player);
    });
    this.equipBodyPage = body.page;
    this.equipBodyPageCount = body.count;
  }

  private addMeasuredAction(text: Phaser.GameObjects.Text, id: string): void {
    const group = createOverlayContainer(this.scene, id, 0, {
      x: 0, y: 0, width: this.scene.cameras.main.width, height: this.scene.cameras.main.height,
    });
    text.setData("layoutId", id);
    group.add(text);
    this.equipOverlay?.add(group);
  }

  /** Build the left-side info panel showing player status, location, and stats. */
  private buildInfoPanel(player: PlayerState, x: number, y: number, w: number): void {
    const p = player;
    const cls = getPlayerClass(getActorStartingClass(p));
    let cy = y;

    const addLine = (text: string, color = "#ccc", size = "10px") => {
      const t = this.scene.add.text(x, cy, text, {
        fontSize: size, fontFamily: "monospace", color,
        wordWrap: { width: w },
      });
      this.equipOverlay!.add(t);
      cy += t.displayHeight + 6;
    };

    addLine(`${p.name}`, "#ffd700", "13px");
    addLine(`${cls.label}  Lv.${p.level}`, "#aabbcc", "11px");
    const progression = this.scene.add.text(x, cy, "[Class progression]", {
      fontSize: "10px", fontFamily: "monospace", color: "#aaffcc",
      wordWrap: { width: w },
    }).setInteractive({ useHandCursor: true });
    progression.on("pointerdown", () => this.showProgressionOverlay(player));
    this.addMeasuredAction(progression, "hero-progression-open");
    cy += progression.displayHeight + 6;
    cy += 6;

    // Location & world info — each on its own line
    const hudInfo = this.callbacks.getHUDInfo();
    const infoParts = hudInfo.split("  ").filter(Boolean);
    for (const part of infoParts) {
      addLine(part.trim(), "#999");
    }
    cy += 6;

    // HP / MP / XP / Gold
    const hpPct = Math.round((p.hp / p.maxHp) * 100);
    const hpColor = hpPct > 50 ? "#88ff88" : hpPct > 25 ? "#ffdd44" : "#ff6666";
    addLine(`HP: ${p.hp}/${p.maxHp}`, hpColor);
    addLine(`MP: ${p.mp}/${p.maxMp}`, "#88ccff");
    const xpNeeded = getNextLevelXP(p);
    addLine(`XP: ${p.xp}/${xpNeeded ?? "MAX"}`, "#cc88ff");
    addLine(`Gold: ${p.gold}g`, "#ffd700");
    cy += 8;

    // Ability scores
    addLine("― Stats ―", "#c0a060", "10px");
    cy += 2;
    const mod = (stat: number) => {
      const m = abilityModifier(stat);
      return m >= 0 ? `+${m}` : `${m}`;
    };
    addLine(`STR ${p.stats.strength} (${mod(p.stats.strength)})`, "#ddd");
    addLine(`DEX ${p.stats.dexterity} (${mod(p.stats.dexterity)})`, "#ddd");
    addLine(`CON ${p.stats.constitution} (${mod(p.stats.constitution)})`, "#ddd");
    addLine(`INT ${p.stats.intelligence} (${mod(p.stats.intelligence)})`, "#ddd");
    addLine(`WIS ${p.stats.wisdom} (${mod(p.stats.wisdom)})`, "#ddd");
    addLine(`CHA ${p.stats.charisma} (${mod(p.stats.charisma)})`, "#ddd");
    cy += 6;

    // AC + To-Hit
    const ac = getArmorClass(p);
    const profBonus = getProficiencyBonus(p);
    const toHit = getAttackModifier(p);
    addLine(`AC: ${ac}`, "#aaddff");
    addLine(`To-Hit: ${toHit >= 0 ? "+" : ""}${toHit}`, "#aaddff");
    addLine(`Proficiency: +${profBonus}`, "#aaddff");

    if (p.pendingStatPoints > 0) {
      cy += 6;
      addLine(`★ ${p.pendingStatPoints} Stat Pts`, "#ffd700");
    }

    // Mount
    if (p.mountId && !p.position.inDungeon && !p.position.inCity) {
      cy += 6;
      const mount = getMount(p.mountId);
      addLine(`🐴 ${mount?.name ?? "Mount"}`, "#88ff88");
    }
  }

  /** Gear page: header stats, ability scores, equipment slots, mounts. */
  private buildEquipGearPage(player: PlayerState, px: number, py: number, panelW: number, _panelH: number): void {
    const p = player;
    const ac = getArmorClass(p);
    let cy = py + 6;

    // Header stats
    const xpNeeded = getNextLevelXP(p);
    const header = this.scene.add.text(px + 14, cy, [
      `${p.name}  Lv.${p.level}`,
      `HP: ${p.hp}/${p.maxHp}   MP: ${p.mp}/${p.maxMp}   AC: ${ac}`,
      `EXP: ${p.xp}/${xpNeeded ?? "MAX"}${xpNeeded === null ? "" : ` (${xpNeeded - p.xp} to next)`}`,
    ].join("\n"), {
      fontSize: "11px", fontFamily: "monospace", color: "#ccc", lineSpacing: 4,
    });
    this.equipOverlay!.add(header);
    cy += 48;

    // Ability scores
    const fmtStat = (label: string, val: number): string => {
      const mod = abilityModifier(val);
      const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
      const padVal = val < 10 ? ` ${val}` : `${val}`;
      return `${label} ${padVal} (${modStr})`;
    };
    const toHit = getAttackModifier(p);
    const toHitStr = toHit >= 0 ? `+${toHit}` : `${toHit}`;
    const statsBlock = this.scene.add.text(px + 14, cy, [
      `― Stats ―  To-Hit: ${toHitStr}`,
      `${fmtStat("STR", p.stats.strength)}  ${fmtStat("DEX", p.stats.dexterity)}`,
      `${fmtStat("CON", p.stats.constitution)}  ${fmtStat("INT", p.stats.intelligence)}`,
      `${fmtStat("WIS", p.stats.wisdom)}  ${fmtStat("CHA", p.stats.charisma)}`,
    ].join("\n"), {
      fontSize: "11px", fontFamily: "monospace", color: "#ccc", lineSpacing: 4,
    });
    this.equipOverlay!.add(statsBlock);
    cy += 68;

    const MAX_SLOT_VISIBLE = 3;

    // Weapon slot — exclude the off-hand equipped weapon so it only appears in the off-hand section
    const mainHandWeapons = p.inventory.filter(
      (i) => i.type === "weapon" && i.id !== p.equippedOffHand?.id,
    );
    cy = this.renderGearSlot(player, px, cy, panelW, "Weapon", "weapon",
      p.equippedWeapon, (item) => {
        p.equippedWeapon = item;
        if (item?.twoHanded) { p.equippedShield = null; p.equippedOffHand = null; }
        if (!isLightWeapon(item)) { p.equippedOffHand = null; }
        this.callbacks.refreshPlayerSprite(); this.buildEquipOverlay(player);
      },
      () => { p.equippedWeapon = null; p.equippedOffHand = null; this.callbacks.refreshPlayerSprite(); this.buildEquipOverlay(player); },
      this.gearWeaponPage, MAX_SLOT_VISIBLE,
      (dir) => { this.gearWeaponPage += dir; this.buildEquipOverlay(player); },
      "dmg",
      mainHandWeapons);
    cy += 4;

    // Off-hand weapon slot (conditional) — only light weapons not equipped in main hand
    const canShowOffHand = isLightWeapon(p.equippedWeapon) && !p.equippedWeapon?.twoHanded;
    if (canShowOffHand) {
      const offHandWeapons = p.inventory.filter(
        (i) => i.type === "weapon" && i.light && !i.twoHanded && i.id !== p.equippedWeapon?.id,
      );
      if (offHandWeapons.length > 0 || p.equippedOffHand) {
        cy = this.renderGearSlot(player, px, cy, panelW, "Off-Hand", "weapon",
          p.equippedOffHand,
          (item) => {
            if (item) {
              const result = equipOffHand(p, item);
              if (!result.success) {
                this.callbacks.showMessage(result.message, "#ff6666");
              }
            }
            this.callbacks.refreshPlayerSprite(); this.buildEquipOverlay(player);
          },
          () => { p.equippedOffHand = null; this.callbacks.refreshPlayerSprite(); this.buildEquipOverlay(player); },
          this.gearOffHandPage, MAX_SLOT_VISIBLE,
          (dir) => { this.gearOffHandPage += dir; this.buildEquipOverlay(player); },
          "dmg",
          offHandWeapons);
        cy += 4;
      }
    }

    // Armor slot
    cy = this.renderGearSlot(player, px, cy, panelW, "Armor", "armor",
      p.equippedArmor, (item) => { p.equippedArmor = item; this.buildEquipOverlay(player); },
      () => { p.equippedArmor = null; this.buildEquipOverlay(player); },
      this.gearArmorPage, MAX_SLOT_VISIBLE,
      (dir) => { this.gearArmorPage += dir; this.buildEquipOverlay(player); },
      "AC");
    cy += 4;

    // Shield slot
    const isTwoHanded = p.equippedWeapon?.twoHanded === true;
    if (isTwoHanded) {
      const shieldLabel = this.scene.add.text(px + 14, cy, "Shield:", { fontSize: "11px", fontFamily: "monospace", color: "#c0a060" });
      this.equipOverlay!.add(shieldLabel);
      cy += 16;
      const note = this.scene.add.text(px + 20, cy, "(two-handed weapon)", { fontSize: "11px", fontFamily: "monospace", color: "#666" });
      this.equipOverlay!.add(note);
      cy += 16;
    } else {
      cy = this.renderGearSlot(player, px, cy, panelW, "Shield", "shield",
        p.equippedShield, (item) => { p.equippedShield = item; if (item) p.equippedOffHand = null; this.callbacks.refreshPlayerSprite(); this.buildEquipOverlay(player); },
        () => { p.equippedShield = null; this.callbacks.refreshPlayerSprite(); this.buildEquipOverlay(player); },
        this.gearShieldPage, MAX_SLOT_VISIBLE,
        (dir) => { this.gearShieldPage += dir; this.buildEquipOverlay(player); },
        "AC");
    }
    cy += 4;

    // Mount controls are introduced only after the first owned mount.
    if (isFeatureAvailable(p, "mounts")) {
      const mountLabel = this.scene.add.text(px + 14, cy, "Mount:", {
      fontSize: "11px", fontFamily: "monospace", color: "#c0a060",
      });
      this.equipOverlay!.add(mountLabel);
      cy += 16;

      const ownedMounts = p.inventory.filter((i) => i.type === "mount");
      const currentMount = p.mountId ? getMount(p.mountId) : undefined;
      const MAX_MOUNT_VISIBLE = 3;

      if (ownedMounts.length === 0 && !currentMount) {
        const none = this.scene.add.text(px + 20, cy, "On Foot", {
          fontSize: "11px", fontFamily: "monospace", color: "#666",
        });
        this.equipOverlay!.add(none);
        cy += 16;
      } else {
        const mountEntries: { mountId: string; name: string; speed: number; isActive: boolean }[] = [];
        if (currentMount) {
          mountEntries.push({ mountId: currentMount.id, name: currentMount.name, speed: currentMount.speedMultiplier, isActive: true });
        }
        for (const mi of ownedMounts) {
          if (mi.mountId && mi.mountId !== p.mountId) {
            const md = getMount(mi.mountId);
            if (md) mountEntries.push({ mountId: md.id, name: md.name, speed: md.speedMultiplier, isActive: false });
          }
        }
        if (currentMount) {
          mountEntries.push({ mountId: "", name: "Dismount (on foot)", speed: 0, isActive: false });
        }

        const mountTotalPages = Math.max(1, Math.ceil(mountEntries.length / MAX_MOUNT_VISIBLE));
        const mountPage = Math.min(this.gearMountPage, mountTotalPages - 1);
        const mountStart = mountPage * MAX_MOUNT_VISIBLE;
        const visibleMounts = mountEntries.slice(mountStart, mountStart + MAX_MOUNT_VISIBLE);

        for (const me of visibleMounts) {
          if (me.mountId === "" && me.speed === 0) {
            const dismountTxt = this.scene.add.text(px + 20, cy, "  Dismount (on foot)", {
              fontSize: "11px", fontFamily: "monospace", color: "#aaddff",
            }).setInteractive({ useHandCursor: true });
            dismountTxt.on("pointerover", () => dismountTxt.setColor("#ffd700"));
            dismountTxt.on("pointerout", () => dismountTxt.setColor("#aaddff"));
            dismountTxt.on("pointerdown", () => { p.mountId = ""; this.buildEquipOverlay(player); });
            this.equipOverlay!.add(dismountTxt);
          } else {
            const prefix = me.isActive ? "► " : "  ";
            const color = me.isActive ? "#88ff88" : "#aaddff";
            const txt = this.scene.add.text(px + 20, cy,
              `${prefix}${me.name} (×${me.speed} speed)${me.isActive ? " [riding]" : ""}`,
              { fontSize: "11px", fontFamily: "monospace", color },
            ).setInteractive({ useHandCursor: true });
            if (me.isActive) {
              txt.on("pointerover", () => txt.setColor("#ff6666"));
              txt.on("pointerout", () => txt.setColor(color));
              txt.on("pointerdown", () => { p.mountId = ""; this.buildEquipOverlay(player); });
            } else {
              txt.on("pointerover", () => txt.setColor("#ffd700"));
              txt.on("pointerout", () => txt.setColor(color));
              txt.on("pointerdown", () => { p.mountId = me.mountId; this.buildEquipOverlay(player); });
            }
            this.equipOverlay!.add(txt);
          }
          cy += 14;
        }

        if (mountTotalPages > 1) {
          const nav = this.scene.add.text(px + 20, cy, `◄ ${mountPage + 1}/${mountTotalPages} ►`, {
            fontSize: "10px", fontFamily: "monospace", color: "#888",
          }).setInteractive({ useHandCursor: true });
          nav.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
            const mid = nav.x + nav.width / 2;
            this.gearMountPage += pointer.x < mid ? -1 : 1;
            this.gearMountPage = Math.max(0, Math.min(this.gearMountPage, mountTotalPages - 1));
            this.buildEquipOverlay(player);
          });
          this.equipOverlay!.add(nav);
          cy += 14;
        }
      }
    }
  }

  /** Render a paginated gear slot and return the new cy position. */
  private renderGearSlot(
    player: PlayerState,
    px: number, cy: number, _panelW: number,
    slotLabel: string, slotType: string,
    equipped: Item | null,
    onEquip: (item: Item | null) => void,
    onUnequip: () => void,
    page: number, maxVisible: number,
    onPageChange: (dir: number) => void,
    effectLabel: string,
    customItems?: Item[],
  ): number {
    const p = player;
    const label = this.scene.add.text(px + 14, cy, `${slotLabel}:`, {
      fontSize: "11px", fontFamily: "monospace", color: "#c0a060",
    });
    this.equipOverlay!.add(label);
    cy += 16;

    const ownedItems = customItems ?? p.inventory.filter((i) => i.type === slotType);
    if (ownedItems.length === 0 && !equipped) {
      const none = this.scene.add.text(px + 20, cy, slotType === "weapon" ? "Bare Hands" : `No ${slotLabel}`, {
        fontSize: "11px", fontFamily: "monospace", color: "#666",
      });
      this.equipOverlay!.add(none);
      cy += 16;
      return cy;
    }

    const allItems = equipped
      ? [equipped, ...ownedItems.filter((i) => i.id !== equipped.id)]
      : ownedItems;

    const totalPages = Math.ceil(allItems.length / maxVisible);
    const safePage = Math.min(page, totalPages - 1);
    const start = safePage * maxVisible;
    const visible = allItems.slice(start, start + maxVisible);

    for (const item of visible) {
      const isEquipped = equipped?.id === item.id;
      const prefix = isEquipped ? "► " : "  ";
      const color = isEquipped ? "#88ff88" : "#aaddff";
      const txt = this.scene.add.text(px + 20, cy,
        `${prefix}${item.name} (+${item.effect} ${effectLabel})${isEquipped ? " [eq]" : ""}`,
        { fontSize: "11px", fontFamily: "monospace", color },
      ).setInteractive({ useHandCursor: true });
      if (isEquipped) {
        txt.on("pointerover", () => txt.setColor("#ff6666"));
        txt.on("pointerout", () => txt.setColor(color));
        txt.on("pointerdown", () => onUnequip());
      } else {
        txt.on("pointerover", () => txt.setColor("#ffd700"));
        txt.on("pointerout", () => txt.setColor(color));
        txt.on("pointerdown", () => onEquip(item));
      }
      this.equipOverlay!.add(txt);
      cy += 14;
    }

    if (totalPages > 1) {
      const pg = safePage;
      const nav = this.scene.add.text(px + 20, cy, `◄ ${pg + 1}/${totalPages} ►`, {
        fontSize: "10px", fontFamily: "monospace", color: "#888",
      }).setInteractive({ useHandCursor: true });
      nav.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        const mid = nav.x + nav.width / 2;
        onPageChange(pointer.x < mid ? -1 : 1);
      });
      this.equipOverlay!.add(nav);
      cy += 14;
    }

    return cy;
  }

  /** Items page: grouped consumables and key items with pagination. */
  private buildEquipItemsPage(player: PlayerState, px: number, py: number, panelW: number, _panelH: number): void {
    const p = player;
    let cy = py + 6;
    const MAX_ITEMS_VISIBLE = 10;

    const consumables = p.inventory.filter((i) => i.type === "consumable");
    const grouped = new Map<string, { item: typeof consumables[0]; count: number }>();
    for (const item of consumables) {
      const existing = grouped.get(item.id);
      if (existing) { existing.count++; } else { grouped.set(item.id, { item, count: 1 }); }
    }
    const keyItems = p.inventory.filter((i) => i.type === "key");

    type ItemEntry = { label: string; desc: string; color: string; itemId?: string };
    const allEntries: ItemEntry[] = [];
    for (const [, { item, count }] of grouped) {
      allEntries.push({ label: `${item.name} ×${count}`, desc: getItemDescription(item), color: "#aaddff", itemId: item.id });
    }
    for (const ki of keyItems) {
      allEntries.push({ label: ki.name, desc: ki.description, color: "#ffdd88" });
    }

    const totalPages = Math.max(1, Math.ceil(allEntries.length / MAX_ITEMS_VISIBLE));
    const safePage = Math.min(this.itemsPage, totalPages - 1);
    const visible = allEntries.slice(safePage * MAX_ITEMS_VISIBLE, (safePage + 1) * MAX_ITEMS_VISIBLE);

    const header = this.scene.add.text(px + 14, cy, `― Items (${allEntries.length}) ―`, {
      fontSize: "12px", fontFamily: "monospace", color: "#c0a060",
    });
    this.equipOverlay!.add(header);
    cy += 18;

    if (allEntries.length === 0) {
      const none = this.scene.add.text(px + 20, cy, "No items.", {
        fontSize: "11px", fontFamily: "monospace", color: "#666",
      });
      this.equipOverlay!.add(none);
      cy += 16;
    } else {
      for (const entry of visible) {
        const isConsumable = !!entry.itemId;
        const txt = this.scene.add.text(px + 20, cy, entry.label, {
          fontSize: "11px", fontFamily: "monospace", color: entry.color,
        });
        if (isConsumable) {
          txt.setInteractive({ useHandCursor: true });
          txt.on("pointerover", () => txt.setColor("#ffd700"));
          txt.on("pointerout", () => txt.setColor(entry.color));
          txt.on("pointerdown", () => {
            const idx = p.inventory.findIndex((i) => i.id === entry.itemId && i.type === "consumable");
            if (idx >= 0) {
              const result = useItem(p, idx);
              if (result.used) {
                if (result.teleport) {
                  this.pendingTeleportCost = 0;
                  this.toggleEquipOverlay(player);
                  this.showTownPicker(player);
                  if (audioEngine.initialized) audioEngine.playTeleportSFX();
                  return;
                }
                if (audioEngine.initialized) audioEngine.playPotionSFX();
                this.callbacks.updateHUD();
              } else {
                this.callbacks.showMessage(result.message, "#ff6666");
              }
              this.buildEquipOverlay(player);
            }
          });
        }
        this.equipOverlay!.add(txt);
        const desc = this.scene.add.text(px + 30, cy + 13, entry.desc, {
          fontSize: "9px", fontFamily: "monospace", color: "#888",
          wordWrap: { width: panelW - 50 },
        });
        this.equipOverlay!.add(desc);
        cy += 28;
      }
    }

    if (totalPages > 1) {
      cy += 4;
      const nav = this.scene.add.text(px + 20, cy, `◄ ${safePage + 1}/${totalPages} ►`, {
        fontSize: "10px", fontFamily: "monospace", color: "#888",
      }).setInteractive({ useHandCursor: true });
      nav.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        const mid = nav.x + nav.width / 2;
        this.itemsPage += pointer.x < mid ? -1 : 1;
        this.itemsPage = Math.max(0, Math.min(this.itemsPage, totalPages - 1));
        this.buildEquipOverlay(player);
      });
      this.equipOverlay!.add(nav);
    }
  }

  /** Skills page: paginated spells and abilities. */
  private buildEquipSkillsPage(player: PlayerState, px: number, py: number, panelW: number, _panelH: number): void {
    const p = player;
    let cy = py + 6;
    const MAX_SPELL_VISIBLE = 5;
    const MAX_ABILITY_VISIBLE = 5;

    // Spells
    const spellTotalPages = Math.max(1, Math.ceil(p.knownSpells.length / MAX_SPELL_VISIBLE));
    const spellPage = Math.min(this.spellsPage, spellTotalPages - 1);
    const spellStart = spellPage * MAX_SPELL_VISIBLE;
    const visibleSpells = p.knownSpells.slice(spellStart, spellStart + MAX_SPELL_VISIBLE);

    const spellsHeader = this.scene.add.text(px + 14, cy, `― Spells (${p.knownSpells.length}) ―`, {
      fontSize: "12px", fontFamily: "monospace", color: "#c0a060",
    });
    this.equipOverlay!.add(spellsHeader);
    cy += 18;

    if (p.knownSpells.length === 0) {
      const none = this.scene.add.text(px + 20, cy, "No spells learned yet.", {
        fontSize: "11px", fontFamily: "monospace", color: "#666",
      });
      this.equipOverlay!.add(none);
      cy += 16;
    } else {
      for (const spellId of visibleSpells) {
        const spell = getSpell(spellId);
        if (!spell) continue;
        const dmgOrHeal = spell.type === "heal" ? "heal" : "dmg";
        const hasDice = spell.damageDie > 0 && spell.damageCount > 0;
        const diceStr = hasDice ? `${spell.damageCount}d${spell.damageDie}` : "";
        const diceInfo = hasDice ? `  ${diceStr} base ${dmgOrHeal}` : "";
        const isUsable = spell.type === "heal" || spell.type === "utility";
        let canCast = false;
        if (isUsable) {
          canCast = p.mp >= spell.mpCost && (spell.type !== "heal" || p.hp < p.maxHp);
          // Block teleport in dungeons
          if (spell.id === "teleport" && p.position.inDungeon) {
            canCast = false;
          }
        }
        const baseColor = isUsable ? (canCast ? "#ccffcc" : "#666") : "#aaddff";
        const txt = this.scene.add.text(px + 20, cy,
          `${spell.name}  ${spell.mpCost} MP${diceInfo}`,
          { fontSize: "11px", fontFamily: "monospace", color: baseColor },
        );
        if (isUsable) {
          txt.setInteractive({ useHandCursor: canCast });
          if (canCast) {
            txt.on("pointerover", () => txt.setColor("#ffd700"));
            txt.on("pointerout", () => txt.setColor(baseColor));
            txt.on("pointerdown", () => {
              const result = castSpellOutsideCombat(p, spell.id);
              if (result.healingRoll) {
                debugLog("[dice] receipt", {
                  kind: "healing", actorId: "party:hero", targetId: "party:hero",
                  actionId: spell.id, healing: result,
                });
                presentDiceResult(this.scene, createEffectDicePresentation(result.healingRoll, {
                  category: "healing", label: `${p.name} ${spell.name}`,
                  actorId: "party:hero", targetId: "party:hero", actionId: spell.id, outcome: "success",
                }), result);
              }
              if (result.teleport) {
                this.pendingTeleportCost = spell.mpCost;
                this.toggleEquipOverlay(player);
                this.showTownPicker(player);
                return;
              }
              this.callbacks.showMessage(result.message);
              audioEngine.playPotionSFX();
              this.buildEquipOverlay(player);
              this.callbacks.updateHUD();
            });
          }
        }
        if (spell.type === "heal" && canCast) this.addMeasuredAction(txt, `equip-spell-${spell.id}`);
        else this.equipOverlay!.add(txt);
        const desc = this.scene.add.text(px + 30, cy + 14,
          spell.description,
          { fontSize: "9px", fontFamily: "monospace", color: "#888", wordWrap: { width: panelW - 50 } },
        );
        this.equipOverlay!.add(desc);
        cy += 16 + Math.max(14, desc.height) + 4;
      }
      if (spellTotalPages > 1) {
        const nav = this.scene.add.text(px + 20, cy, `◄ ${spellPage + 1}/${spellTotalPages} ►`, {
          fontSize: "10px", fontFamily: "monospace", color: "#888",
        }).setInteractive({ useHandCursor: true });
        nav.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
          const mid = nav.x + nav.width / 2;
          this.spellsPage += pointer.x < mid ? -1 : 1;
          this.spellsPage = Math.max(0, Math.min(this.spellsPage, spellTotalPages - 1));
          this.buildEquipOverlay(player);
        });
        this.equipOverlay!.add(nav);
        cy += 16;
      }
    }
    cy += 8;

    // Abilities
    const knownAbilities = p.knownAbilities ?? [];
    const abilityTotalPages = Math.max(1, Math.ceil(knownAbilities.length / MAX_ABILITY_VISIBLE));
    const abilityPage = Math.min(this.abilitiesPage, abilityTotalPages - 1);
    const abilityStart = abilityPage * MAX_ABILITY_VISIBLE;
    const visibleAbilities = knownAbilities.slice(abilityStart, abilityStart + MAX_ABILITY_VISIBLE);

    const abilitiesHeader = this.scene.add.text(px + 14, cy, `― Abilities (${knownAbilities.length}) ―`, {
      fontSize: "12px", fontFamily: "monospace", color: "#c0a060",
    });
    this.equipOverlay!.add(abilitiesHeader);
    cy += 18;

    if (knownAbilities.length === 0) {
      const none = this.scene.add.text(px + 20, cy, "No abilities learned yet.", {
        fontSize: "11px", fontFamily: "monospace", color: "#666",
      });
      this.equipOverlay!.add(none);
      cy += 16;
    } else {
      for (const abilityId of visibleAbilities) {
        const ability = getAbility(abilityId);
        if (!ability) continue;
        const dmgOrHeal = ability.type === "heal" ? "heal" : "dmg";
        const hasDice = ability.damageDie > 0 && ability.damageCount > 0;
        const diceStr = hasDice ? `${ability.damageCount}d${ability.damageDie}` : "";
        const bonusTag = ability.bonusAction ? " [bonus]" : "";
        const diceInfo = hasDice ? `  ${diceStr} base ${dmgOrHeal}` : "";
        const isUsable = ability.type === "heal" || ability.type === "utility";
        let canUse = isUsable && p.mp >= ability.mpCost && (ability.type !== "heal" || p.hp < p.maxHp);
        // Special usability checks for shortRest and evac
        if (ability.id === "shortRest") {
          const inWilds = !p.position.inDungeon && !p.position.inCity;
          canUse = inWilds && p.shortRestsRemaining > 0 && (p.hp < p.maxHp || p.mp < p.maxMp || (p.pendingLevelUps ?? 0) > 0);
        }
        if (ability.id === "evac") {
          canUse = p.position.inDungeon && p.mp >= ability.mpCost;
        }
        if (ability.id === "fastTravel") {
          canUse = !p.position.inDungeon && p.mp >= ability.mpCost;
        }
        const baseColor = isUsable ? (canUse ? "#ccffcc" : "#666") : "#aaddff";
        const txt = this.scene.add.text(px + 20, cy,
          `${ability.name}  ${ability.mpCost} MP${diceInfo}${bonusTag}`,
          { fontSize: "11px", fontFamily: "monospace", color: baseColor },
        );
        if (isUsable) {
          txt.setInteractive({ useHandCursor: canUse });
          if (canUse) {
            txt.on("pointerover", () => txt.setColor("#ffd700"));
            txt.on("pointerout", () => txt.setColor(baseColor));
            txt.on("pointerdown", () => {
              const result = useAbilityOutsideCombat(p, ability.id, true);
              if (result.healingRoll) {
                debugLog("[dice] receipt", {
                  kind: "healing", actorId: "party:hero", targetId: "party:hero",
                  actionId: ability.id, healing: result,
                });
                presentDiceResult(this.scene, createEffectDicePresentation(result.healingRoll, {
                  category: "healing", label: `${p.name} ${ability.name}`,
                  actorId: "party:hero", targetId: "party:hero", actionId: ability.id, outcome: "success",
                }), result);
              }
              if (result.teleport) {
                this.pendingTeleportCost = ability.mpCost;
                this.toggleEquipOverlay(player);
                this.showTownPicker(player);
                return;
              }
              if (result.evac) {
                this.toggleEquipOverlay(player);
                this.callbacks.showMessage(result.message, "#88ff88");
                this.callbacks.evacuateDungeon();
                return;
              }
              this.callbacks.showMessage(result.message);
              if (ability.id === "shortRest") {
                audioEngine.playCampfireSFX();
                if (result.success && p.pendingLevelUps > 0) {
                  this.showLevelUpOverlay(player);
                  return;
                }
                if (p.pendingStatPoints > 0) {
                  this.toggleEquipOverlay(player);
                  this.showStatOverlay(player);
                  return;
                }
              } else {
                audioEngine.playPotionSFX();
              }
              this.buildEquipOverlay(player);
              this.callbacks.updateHUD();
            });
          }
        }
        if (ability.id === "shortRest") this.addMeasuredAction(txt, "hero-short-rest");
        else if (ability.type === "heal" && canUse) this.addMeasuredAction(txt, `equip-ability-${ability.id}`);
        else this.equipOverlay!.add(txt);
        const desc = this.scene.add.text(px + 30, cy + 14,
          ability.description,
          { fontSize: "9px", fontFamily: "monospace", color: "#888", wordWrap: { width: panelW - 50 } },
        );
        this.equipOverlay!.add(desc);
        cy += 16 + Math.max(14, desc.height) + 4;
      }
      if (abilityTotalPages > 1) {
        const nav = this.scene.add.text(px + 20, cy, `◄ ${abilityPage + 1}/${abilityTotalPages} ►`, {
          fontSize: "10px", fontFamily: "monospace", color: "#888",
        }).setInteractive({ useHandCursor: true });
        nav.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
          const mid = nav.x + nav.width / 2;
          this.abilitiesPage += pointer.x < mid ? -1 : 1;
          this.abilitiesPage = Math.max(0, Math.min(this.abilitiesPage, abilityTotalPages - 1));
          this.buildEquipOverlay(player);
        });
        this.equipOverlay!.add(nav);
      }
    }
  }

  // ── Rolled Stats Overlay ───────────────────────────────────────────

  /** Show the initial stat overview after character creation. */
  showRolledStatsOverlay(player: PlayerState): void {
    if (this.statOverlay) {
      this.statOverlay.destroy();
      this.statOverlay = null;
    }

    const { w, h, px, py, panelW, panelH } = calcPanelLayout(this.scene, 260, 240, -20);

    this.statOverlay = this.scene.add.container(0, 0).setDepth(60);

    const dim = createDimGraphics(this.scene, w, h);
    this.statOverlay.add(dim);

    const bg = createPanelGraphics(this.scene, px, py, panelW, panelH);
    this.statOverlay.add(bg);

    const title = this.scene.add.text(px + panelW / 2, py + 12, "📊 Your Stats", {
      fontSize: "15px", fontFamily: "monospace", color: "#ffd700",
    }).setOrigin(0.5, 0);
    this.statOverlay.add(title);

    const p = player;
    const statNames: { key: keyof PlayerStats; label: string }[] = [
      { key: "strength", label: "STR" },
      { key: "dexterity", label: "DEX" },
      { key: "constitution", label: "CON" },
      { key: "intelligence", label: "INT" },
      { key: "wisdom", label: "WIS" },
      { key: "charisma", label: "CHA" },
    ];

    let cy = py + 40;
    for (const { key, label } of statNames) {
      const val = p.stats[key];
      const mod = abilityModifier(val);
      const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
      const txt = this.scene.add.text(px + 30, cy, `${label}:  ${val}  (${modStr})`, {
        fontSize: "13px", fontFamily: "monospace", color: "#ddd",
      });
      this.statOverlay.add(txt);
      cy += 22;
    }

    cy += 8;
    const hpMp = this.scene.add.text(px + 30, cy, `HP: ${p.maxHp}   MP: ${p.maxMp}`, {
      fontSize: "12px", fontFamily: "monospace", color: "#88cc88",
    });
    this.statOverlay.add(hpMp);

    const closeHint = this.scene.add.text(px + panelW / 2, py + panelH - 14, "Press SPACE to continue", {
      fontSize: "11px", fontFamily: "monospace", color: "#888",
    }).setOrigin(0.5, 1);
    this.statOverlay.add(closeHint);

    if (!isReducedMotionEnabled()) {
      this.scene.tweens.add({
        targets: closeHint,
        alpha: 0.3,
        duration: 700,
        yoyo: true,
        repeat: -1,
      });
    }

    const handler = (): void => {
      if (this.statOverlay) {
        this.statOverlay.destroy();
        this.statOverlay = null;
      }
    };
    this.scene.input.keyboard!.once("keydown-SPACE", handler);
  }

  // ── Menu Overlay ───────────────────────────────────────────────────

  /** Toggle the in-game menu. */
  toggleMenuOverlay(player: PlayerState, defeatedBosses: Set<string>, codex: CodexData): void {
    if (this.menuOverlay) {
      this.clearMenuInput();
      this.menuOverlay.destroy();
      this.menuOverlay = null;
      return;
    }
    this.showMenuOverlay(player, defeatedBosses, codex);
  }

  /** Show the menu overlay with campaign and settings actions. */
  showMenuOverlay(player: PlayerState, defeatedBosses: Set<string>, codex: CodexData): void {
    this.closeOverlays("equipOverlay", "statOverlay");
    const previousAction = this.menuEntries[this.menuSelectedIndex]?.action;
    const entries = getEscapeMenuEntries(player);
    this.menuEntries = entries;
    this.menuSelectedIndex = restoreLayoutFocus(
      entries.map((entry) => ({
        id: entry.action,
        visible: true,
        enabled: true,
      })),
      previousAction,
      this.menuSelectedIndex,
    ).index;
    this.menuPlayer = player;
    this.menuDefeatedBosses = defeatedBosses;
    this.menuCodex = codex;
    const menu = renderEscapeMenu(this.scene, entries, {
      selected: () => this.menuSelectedIndex,
      select: (index) => {
        this.menuSelectedIndex = index;
        this.updateMenuSelection();
      },
      activate: (entry) => this.activateMenuAction(entry.action, player, defeatedBosses, codex),
      close: () => this.toggleMenuOverlay(player, defeatedBosses, codex),
    });
    this.menuOverlay = menu.container;
    this.menuButtons = menu.buttons;
    this.reflowMenu = menu.reflow;
    this.scene.input.keyboard?.on("keydown", this.handleMenuKeyDown, this);
    this.updateMenuSelection();

  }

  private readonly handleMenuKeyDown = (event: KeyboardEvent): void => {
    if (!this.menuOverlay || this.menuEntries.length === 0) return;
    const directions: Readonly<Record<string, GridNavigationDirection | undefined>> = {
      ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down",
      ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right",
    };
    const direction = directions[event.key];
    if (direction) {
      this.menuSelectedIndex = moveGridSelection(this.menuSelectedIndex, this.menuEntries.length, 2, direction);
      this.updateMenuSelection();
      event.preventDefault();
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    const entry = this.menuEntries[this.menuSelectedIndex];
    if (
      entry
      && this.menuPlayer
      && this.menuDefeatedBosses
      && this.menuCodex
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const player = this.menuPlayer;
      const defeatedBosses = this.menuDefeatedBosses;
      const codex = this.menuCodex;
      const activate = (): void => {
        this.activateMenuAction(entry.action, player, defeatedBosses, codex);
      };
      const keyboard = this.scene.input.keyboard;
      if (keyboard) {
        keyboard.once(event.key === " " ? "keyup-SPACE" : "keyup-ENTER", activate);
      } else {
        this.scene.time.delayedCall(200, activate);
      }
    }
  };

  private updateMenuSelection(): void {
    this.menuButtons.forEach((button, index) => {
      const entry = this.menuEntries[index]!;
      button.setText(
        `${index === this.menuSelectedIndex ? "▶ " : "  "}${entry.label}`,
      );
      button.setColor(
        index === this.menuSelectedIndex ? UI_CSS.gold : UI_CSS.text,
      );
      button.setBackgroundColor(index === this.menuSelectedIndex ? UI_CSS.selected : UI_CSS.raised);
    });
    this.reflowMenu?.();
  }

  private clearMenuInput(): void {
    this.scene.input.keyboard?.off("keydown", this.handleMenuKeyDown, this);
    this.menuEntries = [];
    this.menuButtons = [];
    this.reflowMenu = null;
    this.menuPlayer = null;
    this.menuDefeatedBosses = null;
    this.menuCodex = null;
  }

  private activateMenuAction(
    action: EscapeMenuAction,
    player: PlayerState,
    defeatedBosses: Set<string>,
    codex: CodexData,
  ): void {
    if (action === "quit") {
      this.callbacks.saveAndReturnToTitle();
      return;
    }
    this.toggleMenuOverlay(player, defeatedBosses, codex);
    switch (action) {
      case "resume":
        return;
      case "inventory":
        this.callbacks.openInventory();
        return;
      case "party":
        this.callbacks.openParty();
        return;
      case "questJournal":
        this.callbacks.openQuestJournal();
        return;
      case "chronicle":
        this.callbacks.openChronicle();
        return;
      case "codex":
        this.callbacks.openCodex();
        return;
      case "achievements":
        this.callbacks.openAchievements();
        return;
      case "gathering":
        this.callbacks.openGathering();
        return;
      case "crafting":
        this.callbacks.openCrafting();
        return;
      case "minigames":
        this.callbacks.openMinigames();
        return;
      case "devotion":
        this.callbacks.openDevotion();
        return;
      case "tips":
        this.callbacks.openTips();
        return;
      case "save":
        this.callbacks.openSaveSlots();
        return;
      case "settings":
        this.showSettingsOverlay(player);
        return;
    }
  }

  // ── Settings Overlay ───────────────────────────────────────────────

  /** Toggle the settings overlay. */
  toggleSettingsOverlay(player: PlayerState): void {
    if (this.settingsOverlay) {
      this.settingsOverlay.destroy();
      this.settingsOverlay = null;
      return;
    }
    this.showSettingsOverlay(player);
  }

  /** Show the shared audio and accessibility settings. */
  showSettingsOverlay(player: PlayerState): void {
    this.closeOverlays("menuOverlay", "equipOverlay", "statOverlay", "settingsOverlay");

    const { w, h, px, py, panelW, panelH } = calcPanelLayout(
      this.scene,
      SETTINGS_PANEL_WIDTH,
      SETTINGS_PANEL_HEIGHT,
    );

    this.settingsOverlay = createOverlayContainer(
      this.scene,
      "settings",
      75,
      { x: px, y: py, width: panelW, height: panelH },
    );

    const dim = createDimGraphics(this.scene, w, h);
    dim.setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), Phaser.Geom.Rectangle.Contains);
    dim.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (pointer.x < px || pointer.x > px + panelW || pointer.y < py || pointer.y > py + panelH) {
        this.toggleSettingsOverlay(player);
      }
    });
    this.settingsOverlay.add(dim);

    const bg = createPanelGraphics(this.scene, px, py, panelW, panelH);
    bg.setInteractive(new Phaser.Geom.Rectangle(px, py, panelW, panelH), Phaser.Geom.Rectangle.Contains);
    this.settingsOverlay.add(bg);

    addSettingsControls(
      this.scene,
      this.settingsOverlay,
      px,
      py,
      panelW,
      panelH,
      {
        player,
        openCampaignRules: () => this.showDifficultyOverlay(player, true),
        openBattleTiming: () => {
          this.settingsOverlay?.destroy();
          this.settingsOverlay = createBattleTimingSettingsOverlay(
            this.scene, player, () => this.callbacks.autoSave(),
            () => this.showSettingsOverlay(player),
          );
        },
      },
    );

    const hint = this.scene.add.text(px + panelW / 2, py + panelH - 10, formatControlPrompt("Click outside or press Esc to close"), {
      fontSize: "10px", fontFamily: "monospace", color: "#666",
    }).setOrigin(0.5, 1);
    this.settingsOverlay.add(hint);
    this.callbacks.onStateChange?.();
  }

  isDifficultyOpen(): boolean { return this.difficultyManager.isOpen(); }

  closeDifficultyOverlay(): void { this.difficultyManager.close(); }

  showDifficultyOverlay(player: PlayerState, returnToSettings = false): void {
    if (this.difficultyManager.isOpen()) return;
    this.closeOverlays("menuOverlay", "equipOverlay", "statOverlay", "settingsOverlay");
    const changeRules = this.callbacks.changeCampaignRules;
    this.difficultyManager.open({
      selection: player.difficulty.selection,
      campaign: player,
      apply: changeRules
        ? (selection) => changeRules(selection)
        : undefined,
      onClose: () => {
        if (returnToSettings) this.showSettingsOverlay(player);
      },
      onStateChange: () => this.callbacks.onStateChange?.(),
    });
  }

  // ── ASI Stat Allocation Overlay ────────────────────────────────────

  /** Show the ASI (Ability Score Improvement) overlay for stat allocation. */
  showStatOverlay(player: PlayerState): void {
    this.destroyAll();
    this.progression.open(player, "stats");
  }

  showProgressionOverlay(player: PlayerState): void {
    this.destroyAll();
    this.progression.open(player);
  }

  isProgressionOpen(): boolean {
    return this.progression.isOpen();
  }

  showLevelUpOverlay(player: PlayerState, rested = true): void {
    const prepared = rested ? prepareHeroLevelUp(player) : prepareNextHeroLevelUp(player);
    if (!prepared.ok) {
      this.callbacks.showMessage(prepared.message, "#ffaaaa");
      return;
    }
    this.callbacks.autoSave();
    this.destroyAll();
    this.progression.open(player, "level");
  }

  // ── Inn Confirmation Overlay ───────────────────────────────────────

  /** Show the inn rest confirmation with Sleep/Wait/Cancel options. */
  showInnConfirmation(player: PlayerState): void {
    if (this.innConfirmOverlay) return;
    const innCost = scaleCost(getInnCost(player.position.cityId), getCampaignDifficultyRules(player));
    const container = this.scene.add.container(0, 0).setDepth(55);
    const boxW = 280;
    const boxH = 120;
    const boxX = (MAP_WIDTH * TILE_SIZE - boxW) / 2;
    const boxY = (MAP_HEIGHT * TILE_SIZE - boxH) / 2;

    const bg = this.scene.add.graphics();
    bg.fillStyle(UI_COLORS.panel, 0.94);
    bg.fillRoundedRect(boxX, boxY, boxW, boxH, 8);
    bg.lineStyle(2, 0xc0a060, 1);
    bg.strokeRoundedRect(boxX, boxY, boxW, boxH, 8);
    container.add(bg);

    const prompt = this.scene.add.text(boxX + boxW / 2, boxY + 10, `Rest at the inn for ${innCost}g?`, {
      fontSize: "12px", fontFamily: "monospace", color: "#ffd700",
    }).setOrigin(0.5, 0);
    container.add(prompt);

    const DAWN_STEP = 0;
    const NIGHT_STEP = 265;

    const sleepBtn = this.scene.add.text(boxX + boxW / 2, boxY + 32, "🌅 Sleep Until Morning", {
      fontSize: "12px", fontFamily: "monospace", color: "#88ff88",
      backgroundColor: "#2a2a4e", padding: { x: 10, y: 4 },
    }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    sleepBtn.on("pointerover", () => sleepBtn.setColor("#ffd700"));
    sleepBtn.on("pointerout", () => sleepBtn.setColor("#88ff88"));
    sleepBtn.on("pointerdown", () => {
      const timeStep = this.callbacks.getTimeStep();
      const currentCycle = Math.floor(timeStep / CYCLE_LENGTH);
      const targetStep = (currentCycle + 1) * CYCLE_LENGTH + DAWN_STEP;
      this.executeInnRest(player, targetStep, "You sleep soundly at the inn. Good morning! HP and MP restored.");
    });
    container.add(sleepBtn);

    const waitBtn = this.scene.add.text(boxX + boxW / 2, boxY + 58, "🌙 Wait Until Night", {
      fontSize: "12px", fontFamily: "monospace", color: "#aaaaff",
      backgroundColor: "#2a2a4e", padding: { x: 10, y: 4 },
    }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    waitBtn.on("pointerover", () => waitBtn.setColor("#ffd700"));
    waitBtn.on("pointerout", () => waitBtn.setColor("#aaaaff"));
    waitBtn.on("pointerdown", () => {
      const timeStep = this.callbacks.getTimeStep();
      const currentPos = ((timeStep % CYCLE_LENGTH) + CYCLE_LENGTH) % CYCLE_LENGTH;
      const currentCycle = Math.floor(timeStep / CYCLE_LENGTH);
      const targetStep = currentPos < NIGHT_STEP
        ? currentCycle * CYCLE_LENGTH + NIGHT_STEP
        : (currentCycle + 1) * CYCLE_LENGTH + NIGHT_STEP;
      this.executeInnRest(player, targetStep, "You rest at the inn and wait for nightfall. HP and MP restored.");
    });
    container.add(waitBtn);

    const cancelBtn = this.scene.add.text(boxX + boxW / 2, boxY + 86, "Cancel", {
      fontSize: "12px", fontFamily: "monospace", color: "#ff8888",
      backgroundColor: "#2a2a4e", padding: { x: 12, y: 4 },
    }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    cancelBtn.on("pointerover", () => cancelBtn.setColor("#ffd700"));
    cancelBtn.on("pointerout", () => cancelBtn.setColor("#ff8888"));
    cancelBtn.on("pointerdown", () => this.dismissInnConfirmation());
    container.add(cancelBtn);

    this.innConfirmOverlay = container;
  }

  /** Execute inn rest: deduct gold, heal, advance time, process level-ups. */
  private executeInnRest(player: PlayerState, targetTimeStep: number, message: string): void {
    this.dismissInnConfirmation();
    const innCost = scaleCost(getInnCost(player.position.cityId), getCampaignDifficultyRules(player));
    if (player.gold < innCost) {
      this.callbacks.showMessage(`Not enough gold to rest! (Need ${innCost}g)`, "#ff6666");
      return;
    }

    const started = this.callbacks.fadeOutAndIn(() => {
      player.gold -= innCost;
      this.callbacks.setTimeStep(targetTimeStep);

      const partyRest = restPartyAtInn(player, true);
      let fullMsg = message;
      for (const actor of partyRest.actors) {
        const levelResult = actor.result;
        if (levelResult.leveledUp) {
          fullMsg += ` 🎉 ${actor.name} reached Lv.${levelResult.newLevel}!`;
          for (const spell of levelResult.newSpells) {
            fullMsg += ` ✦ ${spell.name}!`;
          }
          for (const ability of levelResult.newAbilities) {
            fullMsg += ` ⚡ ${ability.name}!`;
          }
          if (levelResult.asiGained > 0) {
            fullMsg += ` ★ +${levelResult.asiGained} stat points!`;
          }
        }
      }

      this.callbacks.applyDayNightTint();
      this.callbacks.respawnCityNpcs();
      this.callbacks.updateHUD();
      this.callbacks.autoSave();

      this.callbacks.showMessage(fullMsg, "#88ff88");

      if (player.pendingLevelUps > 0) this.showLevelUpOverlay(player);
      else if (player.pendingStatPoints > 0) this.showStatOverlay(player);
    }, 800);
    if (!started) {
      this.callbacks.showMessage("Please wait for the current transition.", "#ffcc66");
    }
  }

  /** Dismiss inn confirmation overlay. */
  dismissInnConfirmation(): void {
    if (this.innConfirmOverlay) {
      this.innConfirmOverlay.destroy();
      this.innConfirmOverlay = null;
    }
  }

  // ── Town Picker Overlay ────────────────────────────────────────────

  /** Show a town picker for fast travel / teleport. */
  showTownPicker(player: PlayerState): void {
    if (this.townPickerOverlay) return;

    const w = MAP_WIDTH * TILE_SIZE;
    const h = MAP_HEIGHT * TILE_SIZE;

    const visitedCityIds = new Set<string>(player.progression.discoveredCities);

    const visitedCities = CITIES.filter((c) =>
      visitedCityIds.has(c.id) && isIslandCityAvailable(c.id, player.newGamePlus)
      && getIslandForCity(c.id)?.minimumNewGamePlusCycle === undefined,
    );

    const container = this.scene.add.container(0, 0).setDepth(56);

    const dim = createDimGraphics(this.scene, w, h);
    dim.setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), Phaser.Geom.Rectangle.Contains);
    dim.on("pointerdown", () => this.dismissTownPicker());
    container.add(dim);

    const panelW = 240;
    const panelH = Math.min(60 + visitedCities.length * 22, h - 40);
    const px = (w - panelW) / 2;
    const py = (h - panelH) / 2;

    const bg = this.scene.add.graphics();
    bg.fillStyle(UI_COLORS.panel, 0.94);
    bg.fillRoundedRect(px, py, panelW, panelH, 8);
    bg.lineStyle(2, 0xffd700, 1);
    bg.strokeRoundedRect(px, py, panelW, panelH, 8);
    container.add(bg);

    const title = this.scene.add.text(px + panelW / 2, py + 10, "🗺 Travel to...", {
      fontSize: "13px", fontFamily: "monospace", color: "#ffd700",
    }).setOrigin(0.5, 0);
    container.add(title);

    if (visitedCities.length === 0) {
      const noTowns = this.scene.add.text(px + panelW / 2, py + 36, "No towns visited yet!", {
        fontSize: "11px", fontFamily: "monospace", color: "#ff8888",
      }).setOrigin(0.5, 0);
      container.add(noTowns);
    } else {
      let cy = py + 34;
      for (const city of visitedCities) {
        const isCurrent = player.position.inCity && player.position.cityId === city.id;
        const isCurrentChunk = !player.position.inCity && !player.position.inDungeon
          && player.position.chunkX === city.chunkX && player.position.chunkY === city.chunkY
          && player.position.x === city.tileX && player.position.y === city.tileY;
        const here = isCurrent || isCurrentChunk;
        const access = getQuestAccessDecision(player, {
          type: "city",
          id: city.id,
        });
        const danger = getQuestDangerState(player, {
          type: "city",
          id: city.id,
        });
        const locked = !access.allowed;
        const color = here || locked ? "#666" : "#ccffcc";
        const label = here
          ? `${city.name} (here)`
          : locked
            ? `${city.name} (sealed)`
            : danger
              ? `${city.name} (!)`
              : city.name;
        const btn = this.scene.add.text(px + panelW / 2, cy, label, {
          fontSize: "11px", fontFamily: "monospace", color,
        }).setOrigin(0.5, 0).setInteractive({ useHandCursor: !here });

        if (!here) {
          btn.on("pointerover", () => btn.setColor("#ffd700"));
          btn.on("pointerout", () => btn.setColor(color));
          let dangerConfirmed = danger?.seen ?? true;
          btn.on("pointerdown", () => {
            if (locked) {
              this.callbacks.showMessage(
                access.message ?? `${city.name} is sealed by quest progression.`,
                "#ff6f91",
              );
              return;
            }
            if (danger && !dangerConfirmed) {
              dangerConfirmed = true;
              markQuestWarningSeen(player, danger.id);
              this.callbacks.autoSave();
              this.callbacks.showMessage(
                `${danger.warning} Select ${city.name} again to confirm travel.`,
                "#ffb74d",
              );
              return;
            }
            player.mp -= this.pendingTeleportCost;
            player.position.chunkX = city.chunkX;
            player.position.chunkY = city.chunkY;
            player.position.x = city.tileX;
            player.position.y = city.tileY;
            if (player.position.inDungeon) {
              player.position.inDungeon = false;
              player.position.dungeonId = "";
              player.position.dungeonLevel = 0;
            }
            if (player.position.inCity) { player.position.inCity = false; player.position.cityId = ""; player.position.cityChunkIndex = 0; }
            this.dismissTownPicker();
            audioEngine.playTeleportSFX();
            this.callbacks.showMessage(`Teleported to ${city.name}!`, "#88ff88");
            this.callbacks.renderMap();
            this.callbacks.applyDayNightTint();
            this.callbacks.createPlayer();
            this.callbacks.updateHUD();
            this.callbacks.autoSave();
          });
        }
        container.add(btn);
        cy += 20;
      }
    }

    const hint = this.scene.add.text(px + panelW / 2, py + panelH - 14, "Click outside to cancel", {
      fontSize: "9px", fontFamily: "monospace", color: "#666",
    }).setOrigin(0.5, 1);
    container.add(hint);

    this.townPickerOverlay = container;
  }

  /** Dismiss the town picker overlay. */
  dismissTownPicker(): void {
    if (this.townPickerOverlay) {
      this.townPickerOverlay.destroy();
      this.townPickerOverlay = null;
    }
    this.pendingTeleportCost = 0;
  }

  // ── Bank Overlay ───────────────────────────────────────────────────

  /** Show the bank deposit/withdraw overlay. */
  showBankOverlay(player: PlayerState): void {
    if (this.bankOverlay) return;

    const currentDay = Math.floor(this.callbacks.getTimeStep() / CYCLE_LENGTH);
    const interest = applyBankInterest(player, currentDay);

    const container = this.scene.add.container(0, 0).setDepth(55);
    const boxW = 280;
    const boxH = 200;
    const boxX = (MAP_WIDTH * TILE_SIZE - boxW) / 2;
    const boxY = (MAP_HEIGHT * TILE_SIZE - boxH) / 2;

    const bg = this.scene.add.graphics();
    bg.fillStyle(UI_COLORS.panel, 0.94);
    bg.fillRoundedRect(boxX, boxY, boxW, boxH, 8);
    bg.lineStyle(2, 0xc0a060, 1);
    bg.strokeRoundedRect(boxX, boxY, boxW, boxH, 8);
    container.add(bg);

    const bankTitle = this.scene.add.text(boxX + boxW / 2, boxY + 12, "🏦 Bank", {
      fontSize: "14px", fontFamily: "monospace", color: "#ffd700",
    }).setOrigin(0.5, 0).setDepth(56);
    container.add(bankTitle);

    let statusText = `Balance: ${player.bankBalance}g  |  Gold: ${player.gold}g`;
    if (interest > 0) {
      statusText += `\n+${interest}g interest earned!`;
    }
    statusText += "\n2% daily interest on deposits";

    const info = this.scene.add.text(boxX + boxW / 2, boxY + 34, statusText, {
      fontSize: "10px", fontFamily: "monospace", color: "#ccc", align: "center", lineSpacing: 3,
    }).setOrigin(0.5, 0);
    container.add(info);

    // Deposit row
    const row1Y = boxY + 90;
    const depositBtn = this.scene.add.text(boxX + boxW / 2 - 70, row1Y, "Deposit 10g", {
      fontSize: "12px", fontFamily: "monospace", color: "#88ff88",
      backgroundColor: "#2a2a4e", padding: { x: 6, y: 4 },
    }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    depositBtn.on("pointerover", () => depositBtn.setColor("#ffd700"));
    depositBtn.on("pointerout", () => depositBtn.setColor("#88ff88"));
    depositBtn.on("pointerdown", () => {
      const amount = Math.min(10, player.gold);
      if (amount > 0) {
        player.gold -= amount;
        player.bankBalance += amount;
        if (player.lastBankDay === 0) player.lastBankDay = currentDay;
        this.dismissBankOverlay();
        this.showBankOverlay(player);
        this.callbacks.updateHUD();
        this.callbacks.autoSave();
      }
    });
    container.add(depositBtn);

    const depositAllBtn = this.scene.add.text(boxX + boxW / 2 + 70, row1Y, "Deposit All", {
      fontSize: "12px", fontFamily: "monospace", color: "#66dd66",
      backgroundColor: "#2a2a4e", padding: { x: 6, y: 4 },
    }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    depositAllBtn.on("pointerover", () => depositAllBtn.setColor("#ffd700"));
    depositAllBtn.on("pointerout", () => depositAllBtn.setColor("#66dd66"));
    depositAllBtn.on("pointerdown", () => {
      if (player.gold > 0) {
        player.bankBalance += player.gold;
        player.gold = 0;
        if (player.lastBankDay === 0) player.lastBankDay = currentDay;
        this.dismissBankOverlay();
        this.showBankOverlay(player);
        this.callbacks.updateHUD();
        this.callbacks.autoSave();
      }
    });
    container.add(depositAllBtn);

    // Withdraw row
    const row2Y = row1Y + 30;
    const withdrawBtn = this.scene.add.text(boxX + boxW / 2 - 70, row2Y, "Withdraw 10g", {
      fontSize: "12px", fontFamily: "monospace", color: "#ffaa66",
      backgroundColor: "#2a2a4e", padding: { x: 6, y: 4 },
    }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    withdrawBtn.on("pointerover", () => withdrawBtn.setColor("#ffd700"));
    withdrawBtn.on("pointerout", () => withdrawBtn.setColor("#ffaa66"));
    withdrawBtn.on("pointerdown", () => {
      const amount = Math.min(10, player.bankBalance);
      if (amount > 0) {
        player.bankBalance -= amount;
        player.gold += amount;
        this.dismissBankOverlay();
        this.showBankOverlay(player);
        this.callbacks.updateHUD();
        this.callbacks.autoSave();
      }
    });
    container.add(withdrawBtn);

    const withdrawAllBtn = this.scene.add.text(boxX + boxW / 2 + 70, row2Y, "Withdraw All", {
      fontSize: "12px", fontFamily: "monospace", color: "#dd8844",
      backgroundColor: "#2a2a4e", padding: { x: 6, y: 4 },
    }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    withdrawAllBtn.on("pointerover", () => withdrawAllBtn.setColor("#ffd700"));
    withdrawAllBtn.on("pointerout", () => withdrawAllBtn.setColor("#dd8844"));
    withdrawAllBtn.on("pointerdown", () => {
      if (player.bankBalance > 0) {
        player.gold += player.bankBalance;
        player.bankBalance = 0;
        this.dismissBankOverlay();
        this.showBankOverlay(player);
        this.callbacks.updateHUD();
        this.callbacks.autoSave();
      }
    });
    container.add(withdrawAllBtn);

    // Close button
    const closeBtn = this.scene.add.text(boxX + boxW / 2, row2Y + 34, "Close", {
      fontSize: "12px", fontFamily: "monospace", color: "#ff8888",
      backgroundColor: "#2a2a4e", padding: { x: 12, y: 4 },
    }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    closeBtn.on("pointerover", () => closeBtn.setColor("#ffd700"));
    closeBtn.on("pointerout", () => closeBtn.setColor("#ff8888"));
    closeBtn.on("pointerdown", () => this.dismissBankOverlay());
    container.add(closeBtn);

    this.bankOverlay = container;
  }

  /** Dismiss bank overlay. */
  dismissBankOverlay(): void {
    if (this.bankOverlay) {
      this.bankOverlay.destroy();
      this.bankOverlay = null;
    }
  }

  // ── City Map Overlay ───────────────────────────────────────────────

  /** Toggle the city map overlay (shows all chunks in the current city). */
  toggleCityMap(player: PlayerState): void {
    if (this.cityMapOverlay) {
      this.dismissCityMap();
      return;
    }
    this.showCityMap(player);
  }

  /** Dismiss the city map overlay. */
  dismissCityMap(): void {
    if (this.cityMapOverlay) {
      this.cityMapOverlay.destroy();
      this.cityMapOverlay = null;
    }
  }

  /** Show the city map overlay with chunk navigation. */
  showCityMap(player: PlayerState): void {
    if (this.cityMapOverlay) return;
    if (!player.position.inCity) return;

    const city = getCity(player.position.cityId);
    if (!city) return;

    this.closeOverlays("equipOverlay", "statOverlay", "menuOverlay");

    const w = MAP_WIDTH * TILE_SIZE;
    const h = MAP_HEIGHT * TILE_SIZE;

    const container = createOverlayContainer(this.scene, "city-map", 70, { x: 0, y: 0, width: w, height: h });

    const dim = createDimGraphics(this.scene, w, h);
    dim.setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), Phaser.Geom.Rectangle.Contains);
    dim.on("pointerdown", () => this.dismissCityMap());
    container.add(dim);

    const chunkNames = getCityChunkNames(city);
    const chunkIndices = Array.from({ length: getCityChunkCount(city) }, (_, index) => index)
      .filter((index) => !getCityChunk(city, index)?.interior || index === player.position.cityChunkIndex);
    const chunkCount = chunkIndices.length;

    const panelW = 400;
    const panelH = Math.min(112 + chunkCount * 70, h - 40);
    const px = (w - panelW) / 2;
    const py = (h - panelH) / 2;

    const bg = createPanelGraphics(this.scene, px, py, panelW, panelH);
    bg.setInteractive(new Phaser.Geom.Rectangle(px, py, panelW, panelH), Phaser.Geom.Rectangle.Contains);
    container.add(bg);

    const title = this.scene.add.text(px + panelW / 2, py + 12, `🏘 ${city.name}`, {
      fontSize: "14px", fontFamily: "monospace", color: "#ffd700",
    }).setOrigin(0.5, 0);
    container.add(title);

    const subtitle = this.scene.add.text(px + panelW / 2, py + 42, "Districts and current building", {
      fontSize: "10px", fontFamily: "monospace", color: "#aaa",
    }).setOrigin(0.5, 0);
    container.add(subtitle);

    for (const [rowIndex, i] of chunkIndices.entries()) {
      const cy = py + 72 + rowIndex * 70;
      const name = chunkNames[i];
      const isCurrent = player.position.cityChunkIndex === i;

      // Check if this chunk has been discovered (any tile explored).
      // Primary chunk (index 0) is always discovered upon city entry.
      // Extra chunks (index 1+) use key format "c:cityId,chunkIdx,x,y".
      const spawn = getCityChunkSpawn(city, i);
      let discovered = false;
      if (i === 0 || isCurrent) {
        discovered = true;
      } else {
        // Check spawn point and a few nearby positions for explored keys
        const samplePoints = [
          [spawn.x, spawn.y],
          [spawn.x - 1, spawn.y], [spawn.x + 1, spawn.y],
          [spawn.x, spawn.y + 1], [spawn.x, spawn.y - 1],
        ];
        for (const [sx, sy] of samplePoints) {
          const k = `c:${city.id},${i},${sx},${sy}`;
          if (player.progression.exploredTiles[k]) { discovered = true; break; }
        }
      }

      // Chunk box
      const boxX = px + 12;
      const boxW = panelW - 24;
      const boxH = 64;

      const chunkBg = this.scene.add.graphics();
      if (isCurrent) {
        chunkBg.fillStyle(0x2a4a2e, 0.9);
        chunkBg.lineStyle(2, 0x88ff88, 1);
      } else if (discovered) {
        chunkBg.fillStyle(UI_COLORS.raised, 0.8);
        chunkBg.lineStyle(1, 0x6666aa, 0.8);
      } else {
        chunkBg.fillStyle(UI_COLORS.panel, 0.6);
        chunkBg.lineStyle(1, 0x444444, 0.6);
      }
      chunkBg.fillRoundedRect(boxX, cy, boxW, boxH, 6);
      chunkBg.strokeRoundedRect(boxX, cy, boxW, boxH, 6);
      container.add(chunkBg);

      const icon = i === 0 ? "🏘" : "🏠";
      const displayName = isCurrent ? `${icon} ${name} (here)` : discovered ? `${icon} ${name}` : "??? Unknown";
      const color = isCurrent ? "#88ff88" : discovered ? "#ccccff" : "#666666";

      const label = this.scene.add.text(boxX + boxW / 2, cy + 8, displayName, {
        fontSize: "12px", fontFamily: "monospace", color,
        wordWrap: { width: boxW - 20 },
      }).setOrigin(0.5, 0).setData("layoutId", `city-map-${i}-name`);
      container.add(label);

      // Shop count info (uses getCityChunkShops helper for consistent indexing)
      if (discovered) {
        const shops = getCityChunkShops(city, i);
        const shopInfo = this.scene.add.text(boxX + boxW / 2, cy + 40, `${shops.length} shop${shops.length !== 1 ? "s" : ""}`, {
          fontSize: "9px", fontFamily: "monospace", color: "#888",
        }).setOrigin(0.5, 0).setData("layoutId", `city-map-${i}-shops`);
        container.add(shopInfo);
      }

      // Make clickable for discovered chunks that aren't current
      if (discovered && !isCurrent) {
        chunkBg.setData("layoutId", `city-map-${i}`);
        chunkBg.setData("layoutBounds", { x: boxX, y: cy, width: boxW, height: boxH });
        chunkBg.setData("layoutAllowOverlapWith", [`city-map-${i}-name`, `city-map-${i}-shops`]);
        chunkBg.setInteractive(
          new Phaser.Geom.Rectangle(boxX, cy, boxW, boxH),
          Phaser.Geom.Rectangle.Contains,
        );
        chunkBg.on("pointerover", () => {
          chunkBg.clear();
          chunkBg.fillStyle(0x3a3a6e, 0.9);
          chunkBg.lineStyle(2, 0xffd700, 1);
          chunkBg.fillRoundedRect(boxX, cy, boxW, boxH, 6);
          chunkBg.strokeRoundedRect(boxX, cy, boxW, boxH, 6);
        });
        chunkBg.on("pointerout", () => {
          chunkBg.clear();
          chunkBg.fillStyle(UI_COLORS.raised, 0.8);
          chunkBg.lineStyle(1, 0x6666aa, 0.8);
          chunkBg.fillRoundedRect(boxX, cy, boxW, boxH, 6);
          chunkBg.strokeRoundedRect(boxX, cy, boxW, boxH, 6);
        });
        chunkBg.on("pointerdown", () => {
          const targetSpawn = getCityChunkSpawn(city, i);
          player.position.cityChunkIndex = i;
          player.position.x = targetSpawn.x;
          player.position.y = targetSpawn.y;
          this.dismissCityMap();
          audioEngine.playTeleportSFX();
          this.callbacks.showMessage(`Moved to ${name}`, "#88ff88");
          this.callbacks.renderMap();
          this.callbacks.applyDayNightTint();
          this.callbacks.createPlayer();
          this.callbacks.updateHUD();
          this.callbacks.autoSave();
        });
      }

    }

    const hint = this.scene.add.text(px + panelW / 2, py + panelH - 14, "M to close · Click district to travel", {
      fontSize: "9px", fontFamily: "monospace", color: "#666",
    }).setOrigin(0.5, 1);
    container.add(hint);

    this.cityMapOverlay = container;
  }

  // ── World Map Overlay ──────────────────────────────────────────────

  /** Toggle the world map overlay. */
  toggleWorldMap(player: PlayerState, defeatedBosses: Set<string>): void {
    if (this.worldMapOverlay) {
      this.worldMapOverlay.destroy();
      this.worldMapOverlay = null;
      return;
    }
    this.showWorldMap(player, defeatedBosses);
  }

  /** Refresh the world map overlay if currently open. */
  refreshWorldMap(player: PlayerState, defeatedBosses: Set<string>): void {
    if (!this.worldMapOverlay) return;
    this.worldMapOverlay.destroy();
    this.worldMapOverlay = null;
    this.showWorldMap(player, defeatedBosses);
  }

  /** Show the zoomable, pannable world map with overview and detail views. */
  showWorldMap(player: PlayerState, defeatedBosses: Set<string>): void {
    this.closeOverlays("equipOverlay", "statOverlay", "menuOverlay");

    const w = this.scene.cameras.main.width;
    const h = this.scene.cameras.main.height;

    this.worldMapOverlay = createOverlayContainer(this.scene, "world-map", 80,
      { x: 10, y: 10, width: w - 20, height: h - 20 });
    const overlay = this.worldMapOverlay;

    const dim = createDimGraphics(this.scene, w, h);
    dim.setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), Phaser.Geom.Rectangle.Contains);
    dim.on("pointerdown", () => this.toggleWorldMap(player, defeatedBosses));
    this.worldMapOverlay.add(dim);

    const panelPad = 12;
    const panelW = w - 20;
    const panelH = h - 20;
    const px = 10;
    const py = 10;

    const bg = createPanelGraphics(this.scene, px, py, panelW, panelH);
    bg.setInteractive(new Phaser.Geom.Rectangle(px, py, panelW, panelH), Phaser.Geom.Rectangle.Contains);
    this.worldMapOverlay.add(bg);

    const title = this.scene.add.text(px + panelW / 2, py + 6, "World Map", {
      fontSize: "16px", color: "#efd594", fontStyle: "bold",
    }).setOrigin(0.5, 0);
    this.worldMapOverlay.add(title);
    const boat = player.progression.nautical.ownedBoats.find(
      (owned) => owned.id === player.progression.nautical.activeBoatId,
    );
    const routeLabels = MERCHANT_ROUTES
      .filter((route) =>
        player.progression.nautical.discoveredRouteIds.includes(route.id)
      )
      .map((route) =>
        `${route.name}: ${scaleCost(route.fee, getCampaignDifficultyRules(player))}g`
        + ("questGate" in route ? " · quest required" : "")
      );
    const nauticalParts: string[] = [];
    if (isFeatureAvailable(player, "nauticalBoat")) {
      nauticalParts.push(`Boat: ${boat ? `${boat.id} ${boat.condition}%` : "none"}`);
    }
    if (isFeatureAvailable(player, "nauticalHarbors")) {
      nauticalParts.push(
        `Ports ${player.progression.nautical.discoveredPortIds.length}/${PORTS.length}`,
      );
    }
    if (isFeatureAvailable(player, "nauticalRoutes") && routeLabels.length > 0) {
      nauticalParts.push(
        routeLabels.slice(0, 2).join(" | ")
        + (routeLabels.length > 2 ? ` +${routeLabels.length - 2}` : ""),
      );
    }
    let nauticalStatus: Phaser.GameObjects.Text | null = null;
    if (nauticalParts.length > 0) {
      nauticalStatus = this.scene.add.text(
        px + panelW / 2,
        py + 23,
        nauticalParts.join(" · "),
        {
          fontSize: "7px",
          fontFamily: "monospace",
          color: "#b0bec5",
          align: "center",
          wordWrap: { width: panelW - 24 },
        },
      ).setOrigin(0.5, 0);
      this.worldMapOverlay.add(nauticalStatus);
    }

    const contentX = px + panelPad;
    let contentY = py + 60;
    const contentW = panelW - panelPad * 2;
    let contentH = panelH - 120;

    const mapContainer = this.scene.add.container(0, 0);
    this.worldMapOverlay.add(mapContainer);

    const maskShape = this.scene.make.graphics({ x: 0, y: 0 });
    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(contentX, contentY, contentW, contentH);
    let maskFilter: Phaser.Filters.Mask | null = null;
    let canvasMask: Phaser.Display.Masks.GeometryMask | null = null;
    if (this.scene.renderer.type === Phaser.WEBGL) {
      mapContainer.enableFilters();
      if (!mapContainer.filters) throw new Error("[world-map] Mask filters are unavailable.");
      maskFilter = mapContainer.filters.external.addMask(maskShape, false, this.scene.cameras.main);
      maskFilter.autoUpdate = false;
    } else {
      canvasMask = maskShape.createGeometryMask();
      mapContainer.setMask(canvasMask);
    }

    let zoomLevel = 1;
    const minZoom = 0.5;
    const maxZoom = 3;
    let panX = 0;
    let panY = 0;
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let panStartX = 0;
    let panStartY = 0;
    let detailChunk: { cx: number; cy: number } | null = null;
    let pressedChunk: { cx: number; cy: number } | null = null;
    const back = this.scene.add.text(px + panelPad, py + 9, "Back to World", {
      fontSize: "11px", color: "#c5e0c3", backgroundColor: "#182b31", padding: { x: 6, y: 3 },
    }).setData("layoutId", "world-map-back").setInteractive({ useHandCursor: true }).setVisible(false);
    back.on("pointerover", () => back.setColor("#ffd700"));
    back.on("pointerout", () => back.setColor("#c5e0c3"));
    back.on("pointerdown", () => { detailChunk = null; redraw(); });
    overlay.add(back);

    const baseTilePixel = 4;
    const gap = 3;

    const redraw = (): void => {
      mapContainer.removeAll(true);
      back.setVisible(detailChunk !== null);
      zoomIn.setAlpha(detailChunk ? 0.35 : 1);
      zoomOut.setAlpha(detailChunk ? 0.35 : 1);
      if (detailChunk) { zoomIn.disableInteractive(); zoomOut.disableInteractive(); }
      else { zoomIn.setInteractive({ useHandCursor: true }); zoomOut.setInteractive({ useHandCursor: true }); }
      const islands = getSecretIslands(player.newGamePlus);

      if (detailChunk) {
        const { cx: dcx, cy: dcy } = detailChunk;
        const chunk = getChunk(dcx, dcy);
        if (!chunk) return;

        const detailTile = Math.min(
          Math.floor(contentW / MAP_WIDTH),
          Math.floor(contentH / MAP_HEIGHT),
        );
        const mapW = MAP_WIDTH * detailTile;
        const mapH = MAP_HEIGHT * detailTile;
        const ox = contentX + Math.floor((contentW - mapW) / 2);
        const oy = contentY + Math.floor((contentH - mapH) / 2);

        const gfx = this.scene.add.graphics();
        for (let ty = 0; ty < MAP_HEIGHT; ty++) {
          for (let tx = 0; tx < MAP_WIDTH; tx++) {
            const terrain = islands.some((island) =>
              island.location.chunkX === dcx && island.location.chunkY === dcy
              && island.location.tileX === tx && island.location.tileY === ty,
            ) ? Terrain.Town : chunk.mapData[ty][tx];
            const exploredKey = `${dcx},${dcy},${tx},${ty}`;
            const explored = !!player.progression.exploredTiles[exploredKey];
            const color = explored ? WORLD_ART_COLORS[terrain] : 0x0a0a0a;
            gfx.fillStyle(color, 1);
            gfx.fillRect(ox + tx * detailTile, oy + ty * detailTile, detailTile, detailTile);
            if (detailTile >= 6) {
              gfx.lineStyle(1, 0x000000, 0.15);
              gfx.strokeRect(ox + tx * detailTile, oy + ty * detailTile, detailTile, detailTile);
            }
          }
        }
        mapContainer.add(gfx);

        const landmarks = [...chunk.towns, ...islands.filter((island) =>
          island.location.chunkX === dcx && island.location.chunkY === dcy,
        ).map((island) => ({ name: island.name, x: island.location.tileX, y: island.location.tileY }))];
        for (const town of landmarks) {
          const eKey = `${dcx},${dcy},${town.x},${town.y}`;
          if (!player.progression.exploredTiles[eKey]) continue;
          const mx = ox + town.x * detailTile + detailTile / 2;
          const my = oy + town.y * detailTile + detailTile / 2;
          const city = getCityForTown(dcx, dcy, town.x, town.y);
          if (!city) throw new Error(`[world-map] Missing city landmark ${town.name}.`);
          drawWorldCityLandmark(this.scene, mapContainer, city,
            (x, y) => Boolean(player.progression.exploredTiles[`${dcx},${dcy},${x},${y}`]), detailTile, ox, oy);
          const label = this.scene.add.text(mx, my - (getWorldCityArtProfile(city.id).rows - 0.5) * detailTile - 2, town.name, {
            fontSize: "9px", fontFamily: "monospace", color: "#fff",
            stroke: "#000", strokeThickness: 2,
          }).setOrigin(0.5, 1);
          mapContainer.add(label);
        }

        for (const boss of chunk.bosses) {
          const eKey = `${dcx},${dcy},${boss.x},${boss.y}`;
          if (!player.progression.exploredTiles[eKey]) continue;
          if (defeatedBosses.has(boss.monsterId)) continue;
          const mx = ox + boss.x * detailTile + detailTile / 2;
          const my = oy + boss.y * detailTile + detailTile / 2;
          const marker = this.scene.add.graphics();
          marker.fillStyle(0xff0000, 1);
          marker.fillCircle(mx, my, Math.max(4, detailTile / 3));
          marker.lineStyle(1, 0xffffff, 1);
          marker.strokeCircle(mx, my, Math.max(4, detailTile / 3));
          mapContainer.add(marker);
          const label = this.scene.add.text(mx, my - detailTile / 2 - 2, "☠ " + boss.name, {
            fontSize: "8px", fontFamily: "monospace", color: "#ff4444",
            stroke: "#000", strokeThickness: 2,
          }).setOrigin(0.5, 1);
          mapContainer.add(label);
        }

        if (dcx === player.position.chunkX && dcy === player.position.chunkY) {
          const pmx = ox + player.position.x * detailTile + detailTile / 2;
          const pmy = oy + player.position.y * detailTile + detailTile / 2;
          const pm = this.scene.add.graphics();
          pm.fillStyle(0x00ff00, 1);
          pm.fillCircle(pmx, pmy, Math.max(4, detailTile / 3));
          pm.lineStyle(1, 0xffffff, 1);
          pm.strokeCircle(pmx, pmy, Math.max(4, detailTile / 3));
          mapContainer.add(pm);
        }

        const labels = mapContainer.list.filter((object): object is Phaser.GameObjects.Text =>
          object instanceof Phaser.GameObjects.Text);
        const layout = layoutAnchoredLabels(labels.map((label, index) => ({
          id: `world-map-landmark-${index}`, bounds: getScaledBounds(label),
        })), { x: contentX, y: contentY, width: contentW, height: contentH });
        layout.forEach((item, index) => {
          const label = labels[index]!;
          const before = getScaledBounds(label);
          label.setPosition(label.x + item.bounds.x - before.x, label.y + item.bounds.y - before.y);
        });
        return;
      }

      // Overview
      const tp = baseTilePixel * zoomLevel;
      const chunkW = MAP_WIDTH * tp;
      const chunkH = MAP_HEIGHT * tp;
      const gapZ = gap * zoomLevel;
      const gridW = WORLD_WIDTH * chunkW + (WORLD_WIDTH - 1) * gapZ;
      const gridH = WORLD_HEIGHT * chunkH + (WORLD_HEIGHT - 1) * gapZ;

      const baseX = contentX + (contentW - gridW) / 2 + panX;
      const baseY = contentY + (contentH - gridH) / 2 + panY;

      for (let cy = 0; cy < WORLD_HEIGHT; cy++) {
        for (let cx = 0; cx < WORLD_WIDTH; cx++) {
          const chunk = getChunk(cx, cy);
          if (!chunk) continue;

          const ox = baseX + cx * (chunkW + gapZ);
          const oy = baseY + cy * (chunkH + gapZ);

          const miniGfx = this.scene.add.graphics();
          let hasExplored = false;
          for (let ty = 0; ty < MAP_HEIGHT; ty++) {
            for (let tx = 0; tx < MAP_WIDTH; tx++) {
              const terrain = islands.some((island) =>
                island.location.chunkX === cx && island.location.chunkY === cy
                && island.location.tileX === tx && island.location.tileY === ty,
              ) ? Terrain.Town : chunk.mapData[ty][tx];
              const exploredKey = `${cx},${cy},${tx},${ty}`;
              const explored = !!player.progression.exploredTiles[exploredKey];
              if (explored) hasExplored = true;
              let color: number;
              if (!explored) {
                color = 0x0a0a0a;
              } else if (hasSparkleAt(cx, cy, tx, ty) && !player.progression.collectedTreasures.includes(exploredKey)) {
                color = 0xe5c781;
              } else {
                color = WORLD_ART_COLORS[terrain];
              }
              miniGfx.fillStyle(color, 1);
              miniGfx.fillRect(ox + tx * tp, oy + ty * tp, tp, tp);
            }
          }
          mapContainer.add(miniGfx);

          const border = this.scene.add.graphics();
          const isCurrent = cx === player.position.chunkX && cy === player.position.chunkY;
          border.lineStyle(isCurrent ? 2 : 1, isCurrent ? 0xffd700 : 0x333333, 1);
          border.strokeRect(ox, oy, chunkW, chunkH);
          mapContainer.add(border);

          const visibleChunk = intersectRects({ x: ox, y: oy, width: chunkW, height: chunkH },
            { x: contentX, y: contentY, width: contentW, height: contentH });
          if (visibleChunk) {
            const clickZone = this.scene.add.zone(visibleChunk.x + visibleChunk.width / 2,
              visibleChunk.y + visibleChunk.height / 2, visibleChunk.width, visibleChunk.height)
              .setData("layoutId", `world-map-chunk-${cx}-${cy}`).setData("layoutBounds", visibleChunk)
              .setInteractive({ useHandCursor: true });
            clickZone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
              pressedChunk = { cx, cy };
              startPan(pointer);
            });
            mapContainer.add(clickZone);
          }

          const landmarks = [...chunk.towns, ...islands.filter((island) =>
            island.location.chunkX === cx && island.location.chunkY === cy,
          ).map((island) => ({ name: island.name, x: island.location.tileX, y: island.location.tileY }))];
          for (const town of landmarks) {
            const tKey = `${cx},${cy},${town.x},${town.y}`;
            if (!player.progression.exploredTiles[tKey]) continue;
            const city = getCityForTown(cx, cy, town.x, town.y);
            if (!city) throw new Error(`[world-map] Missing city landmark ${town.name}.`);
            drawWorldCityLandmark(this.scene, mapContainer, city,
              (x, y) => Boolean(player.progression.exploredTiles[`${cx},${cy},${x},${y}`]), tp, ox, oy);
          }

          for (const boss of chunk.bosses) {
            const bKey = `${cx},${cy},${boss.x},${boss.y}`;
            if (!player.progression.exploredTiles[bKey] || defeatedBosses.has(boss.monsterId)) continue;
            const mx = ox + boss.x * tp + tp / 2;
            const my = oy + boss.y * tp + tp / 2;
            const m = this.scene.add.graphics();
            m.fillStyle(0xff0000, 1);
            m.fillCircle(mx, my, Math.max(2, 3 * zoomLevel));
            m.lineStyle(1, 0xffffff, 1);
            m.strokeCircle(mx, my, Math.max(2, 3 * zoomLevel));
            mapContainer.add(m);
          }

          if (isCurrent) {
            const pmx = ox + player.position.x * tp + tp / 2;
            const pmy = oy + player.position.y * tp + tp / 2;
            const pm = this.scene.add.graphics();
            pm.fillStyle(0x00ff00, 1);
            pm.fillCircle(pmx, pmy, Math.max(2, 3 * zoomLevel));
            pm.lineStyle(1, 0xffffff, 1);
            pm.strokeCircle(pmx, pmy, Math.max(2, 3 * zoomLevel));
            mapContainer.add(pm);
          }
        }
      }

      const currentPort = PORTS.find((port) =>
        player.position.inCity
          ? port.cityId === player.position.cityId
          : port.location.chunkX === player.position.chunkX
            && port.location.chunkY === player.position.chunkY
            && port.location.tileX === player.position.x
            && port.location.tileY === player.position.y
      );
      for (const continent of CONTINENTS) {
        if (!player.progression.nautical.discoveredContinentIds.includes(
          continent.id,
        )) continue;
        const chunk = continent.chunks[Math.floor(continent.chunks.length / 2)];
        if (!chunk) continue;
        const label = this.scene.add.text(
          baseX + chunk.chunkX * (chunkW + gapZ) + chunkW / 2,
          baseY + chunk.chunkY * (chunkH + gapZ) + chunkH / 2,
          continent.name,
          {
            fontSize: "8px",
            fontFamily: "monospace",
            color: "#d7ccc8",
            stroke: "#000000",
            strokeThickness: 2,
          },
        ).setOrigin(0.5).setAlpha(0.8);
        mapContainer.add(label);
      }
      for (const route of MERCHANT_ROUTES) {
        if (!player.progression.nautical.discoveredRouteIds.includes(route.id)) {
          continue;
        }
        const from = PORTS.find((port) => port.id === route.portIds[0]);
        const to = PORTS.find((port) => port.id === route.portIds[1]);
        if (!from || !to) continue;
        const routeLine = this.scene.add.graphics();
        routeLine.lineStyle(2, 0x80cbc4, 0.75);
        routeLine.lineBetween(
          baseX + from.location.chunkX * (chunkW + gapZ)
            + from.location.tileX * tp,
          baseY + from.location.chunkY * (chunkH + gapZ)
            + from.location.tileY * tp,
          baseX + to.location.chunkX * (chunkW + gapZ)
            + to.location.tileX * tp,
          baseY + to.location.chunkY * (chunkH + gapZ)
            + to.location.tileY * tp,
        );
        mapContainer.add(routeLine);
      }
      for (const port of PORTS) {
        const discovered = player.progression.nautical.discoveredPortIds.includes(
          port.id,
        );
        const knownByRoute = MERCHANT_ROUTES.some((route) =>
          player.progression.nautical.discoveredRouteIds.includes(route.id)
          && (route.portIds as readonly PortId[]).includes(port.id)
        );
        if (!discovered && !knownByRoute) {
          continue;
        }
        const marker = this.scene.add.text(
          baseX + port.location.chunkX * (chunkW + gapZ)
            + port.location.tileX * tp,
          baseY + port.location.chunkY * (chunkH + gapZ)
            + port.location.tileY * tp,
          discovered ? "⚓" : "◇",
          {
            fontSize: "11px",
            fontFamily: "monospace",
            color: discovered ? "#80cbc4" : "#b0bec5",
            stroke: "#000000",
            strokeThickness: 2,
          },
        ).setOrigin(0.5);
        const route = currentPort
          ? MERCHANT_ROUTES.find((candidate) =>
            (candidate.portIds as readonly PortId[]).includes(currentPort.id)
            && (candidate.portIds as readonly PortId[]).includes(port.id)
            && player.progression.nautical.discoveredRouteIds.includes(
              candidate.id,
            )
          )
          : undefined;
        const portBounds = getScaledBounds(marker);
        const visiblePort = portBounds.x >= contentX && portBounds.y >= contentY
          && portBounds.x + portBounds.width <= contentX + contentW
          && portBounds.y + portBounds.height <= contentY + contentH;
        if (route && currentPort && port.id !== currentPort.id && visiblePort) {
          marker.setInteractive({ useHandCursor: true });
          marker.on("pointerdown", () => {
            this.callbacks.travelMerchantRoute(route.id, currentPort.id);
          });
        }
        mapContainer.add(marker);
      }
      for (const object of mapContainer.list) {
        if (object instanceof Phaser.GameObjects.Text) object.setData("layoutAuditIgnore", true);
      }
    };

    // Mouse wheel zoom
    const onWheel = (_pointer: Phaser.Input.Pointer, _gameObjects: Phaser.GameObjects.GameObject[], _deltaX: number, deltaY: number): void => {
      if (!this.worldMapOverlay || detailChunk) return;
      const oldZoom = zoomLevel;
      zoomLevel = Phaser.Math.Clamp(zoomLevel - deltaY * 0.001, minZoom, maxZoom);
      if (zoomLevel !== oldZoom) {
        panX = panX * (zoomLevel / oldZoom);
        panY = panY * (zoomLevel / oldZoom);
        redraw();
      }
    };
    this.scene.input.on("wheel", onWheel);

    // Drag to pan
    const startPan = (pointer: Phaser.Input.Pointer): void => {
      if (detailChunk) return;
      isDragging = true;
      dragStartX = pointer.x;
      dragStartY = pointer.y;
      panStartX = panX;
      panStartY = panY;
    };
    bg.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      pressedChunk = null;
      startPan(pointer);
    });
    const onPointerMove = (pointer: Phaser.Input.Pointer): void => {
      if (!isDragging || !this.worldMapOverlay) return;
      panX = panStartX + (pointer.x - dragStartX);
      panY = panStartY + (pointer.y - dragStartY);
      redraw();
    };
    const onPointerUp = (pointer: Phaser.Input.Pointer): void => {
      isDragging = false;
      const chunk = pressedChunk;
      pressedChunk = null;
      if (chunk && this.worldMapOverlay && !detailChunk && pointer.getDistance() < 5) {
        detailChunk = chunk;
        redraw();
      }
    };
    this.scene.input.on("pointermove", onPointerMove);
    this.scene.input.on("pointerup", onPointerUp);

    // Legend
    const legendParts: { text: string; color: string }[] = [
      { text: "● ", color: "#00ff00" }, { text: "You  ", color: "#aaa" },
      { text: "● ", color: "#ff4444" }, { text: "Boss  ", color: "#aaa" },
      { text: "⌂ ", color: "#efd594" }, { text: "City  ", color: "#aaa" },
      { text: "⚓ ", color: "#80cbc4" }, { text: "Known port/route  ", color: "#aaa" },
    ];
    let legendCursorX = 0;
    const legendContainer = this.scene.add.container(0, 0);
    for (const part of legendParts) {
      const t = this.scene.add.text(legendCursorX, 0, part.text, {
        fontSize: "10px", fontFamily: "monospace", color: part.color,
      });
      legendContainer.add(t);
      legendCursorX += t.width;
    }
    legendContainer.setX(px + panelW / 2 - legendCursorX / 2);
    this.worldMapOverlay.add(legendContainer);
    const legendHint = this.scene.add.text(contentX, 0,
      formatControlPrompt("Scroll / +/- zoom · Drag to pan · Click a region for detail · M / Esc close"), {
        fontSize: "9px", color: "#b7c8c3", wordWrap: { width: contentW, useAdvancedWrap: true },
      });
    this.worldMapOverlay.add(legendHint);

    // Zoom controls
    const zoomIn = this.scene.add.text(0, 0,
      "[+]", { fontSize: "12px", fontFamily: "monospace", color: "#88ff88" })
      .setOrigin(1, 0).setData("layoutId", "world-map-zoom-in").setInteractive({ useHandCursor: true });
    zoomIn.on("pointerdown", () => {
      if (detailChunk) return;
      zoomLevel = Phaser.Math.Clamp(zoomLevel + 0.3, minZoom, maxZoom);
      redraw();
    });
    this.worldMapOverlay.add(zoomIn);

    const zoomOut = this.scene.add.text(0, 0,
      "[-]", { fontSize: "12px", fontFamily: "monospace", color: "#88ff88" })
      .setOrigin(1, 0).setData("layoutId", "world-map-zoom-out").setInteractive({ useHandCursor: true });
    zoomOut.on("pointerdown", () => {
      if (detailChunk) return;
      zoomLevel = Phaser.Math.Clamp(zoomLevel - 0.3, minZoom, maxZoom);
      redraw();
    });
    this.worldMapOverlay.add(zoomOut);
    const reflow = (): void => {
      let headerBottom = title.y + getScaledBounds(title).height;
      if (nauticalStatus) {
        nauticalStatus.setY(headerBottom + 5);
        headerBottom = nauticalStatus.y + getScaledBounds(nauticalStatus).height;
      }
      let legendX = contentX;
      for (const object of legendContainer.list) {
        if (!(object instanceof Phaser.GameObjects.Text)) continue;
        object.setX(legendX - contentX);
        legendX += getScaledBounds(object).width;
      }
      const rowHeight = Math.max(legendContainer.getBounds().height, getScaledBounds(zoomIn).height);
      const legendY = py + panelH - panelPad - rowHeight - 6 - getScaledBounds(legendHint).height;
      legendContainer.setPosition(contentX, legendY);
      legendHint.setY(legendY + rowHeight + 6);
      zoomOut.setPosition(contentX + contentW, legendY);
      zoomIn.setPosition(zoomOut.x - getScaledBounds(zoomOut).width - 10, legendY);
      syncInteractiveHitArea(zoomIn);
      syncInteractiveHitArea(zoomOut);
      syncInteractiveHitArea(back);
      contentY = headerBottom + panelPad;
      contentH = legendY - contentY - panelPad;
      maskShape.clear().fillStyle(0xffffff).fillRect(contentX, contentY, contentW, contentH);
      if (maskFilter) maskFilter.needsUpdate = true;
      redraw();
    };
    const unsubscribe = subscribeOverlayReflow(this.scene, reflow);
    overlay.once(Phaser.GameObjects.Events.DESTROY, () => {
      unsubscribe();
      this.scene.input.off("wheel", onWheel);
      this.scene.input.off("pointermove", onPointerMove);
      this.scene.input.off("pointerup", onPointerUp);
      canvasMask?.destroy();
      maskShape.destroy();
    });
    reflow();
  }
}
