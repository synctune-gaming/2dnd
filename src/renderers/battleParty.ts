import * as Phaser from "phaser";
import type { BattleActionSource } from "../systems/battleActions";
import type { PartyCombatant } from "../systems/groupCombat";
import { getActiveEffectNames } from "../systems/statusEffects";
import { BATTLE_DEPTH, getBattleBackdropLayout, getBattlePartyPlacement, type BattlePartySlot } from "./battleDepth";
import { createOverlayContainer } from "../utils/ui";
import { getHeroVisualTextureKey, resolveHeroVisualDescriptor } from "../systems/heroVisuals";
import { acquireHeroTexture, type HeroTextureLease } from "./heroTextures";

export class BattlePartyRenderer {
  private readonly scene: Phaser.Scene;
  private sprites = new Map<string, Phaser.GameObjects.Sprite>();
  private labels = new Map<string, Phaser.GameObjects.Text>();
  private statusGroup: Phaser.GameObjects.Container | null = null;
  private readonly leases = new Map<string, HeroTextureLease>();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  render(
    partyCombatants: PartyCombatant[],
    sources: BattleActionSource[],
  ): void {
    this.clear();
    const companions = partyCombatants.filter(
      (combatant) => combatant.actorKind === "companion",
    );
    const width = this.scene.cameras.main.width;
    const height = this.scene.cameras.main.height;
    const statusGroup = createOverlayContainer(this.scene, "battle-companion-effects", BATTLE_DEPTH.ui, {
      x: 0, y: 0, width: width * 0.45, height: height * 0.78 - 4,
    });
    this.statusGroup = statusGroup;
    companions.forEach((combatant, index) => {
      const source = sources.find(
        (candidate) => candidate.combatant.id === combatant.id,
      );
      if (!source) throw new Error(`[battle-party] Missing visual source ${combatant.id}.`);
      const lease = acquireHeroTexture(this.scene, resolveHeroVisualDescriptor(source.state), "side");
      this.leases.set(combatant.id, lease);
      const placement = getBattlePartyPlacement(getBattleBackdropLayout(width, height), `companion-${index % 3}` as BattlePartySlot);
      const x = placement.x;
      const sprite = this.scene.add.sprite(x, placement.footY, lease.key)
        .setOrigin(0.5, 1)
        .setScale(placement.scale)
        .setDepth(BATTLE_DEPTH.frontActors + (placement.footY > height * 0.68 ? 2 : 0));
      const label = this.scene.add.text(x, placement.footY + 2, "", {
        fontSize: "9px",
        fontFamily: "monospace",
        color: "#b8ddff",
        align: "center",
        backgroundColor: "#0a0a1acc",
        padding: { x: 3, y: 2 },
        wordWrap: { width: width * 0.13 - 6, useAdvancedWrap: true },
      }).setOrigin(0.5, 0).setData("layoutId", `battle-companion-${combatant.sourceId}-effects`)
        .setVisible(false);
      statusGroup.add(label);
      this.sprites.set(combatant.id, sprite);
      this.labels.set(combatant.id, label);
    });
    this.update(partyCombatants, sources);
  }

  update(
    partyCombatants: PartyCombatant[],
    sources: BattleActionSource[],
  ): void {
    for (const combatant of partyCombatants) {
      if (combatant.actorKind !== "companion") continue;
      const sprite = this.sprites.get(combatant.id);
      const label = this.labels.get(combatant.id);
      const source = sources.find(
        (candidate) => candidate.combatant.id === combatant.id,
      );
      if (!sprite || !label || !source) continue;
      const descriptor = resolveHeroVisualDescriptor(source.state);
      if (this.leases.get(combatant.id)?.key !== getHeroVisualTextureKey(descriptor, "side")) {
        const lease = acquireHeroTexture(this.scene, descriptor, "side");
        sprite.setTexture(lease.key);
        this.leases.get(combatant.id)?.release();
        this.leases.set(combatant.id, lease);
      }
      const effects = getActiveEffectNames(combatant.effects);
      label.setText(effects.length > 0
        ? `${effects[0]}${effects.length > 1 ? ` +${effects.length - 1}` : ""}` : "");
      label.setVisible(effects.length > 0);
      sprite.setAlpha(isFinite(combatant.currentHp) && combatant.currentHp > 0
        ? 1
        : 0.35);
      label.setAlpha(sprite.alpha);
    }
  }

  getSprite(combatantId: string): Phaser.GameObjects.Sprite | undefined {
    return this.sprites.get(combatantId);
  }

  getTextureKey(combatantId: string): string | undefined {
    return this.leases.get(combatantId)?.key;
  }

  clear(): void {
    for (const sprite of this.sprites.values()) sprite.destroy();
    for (const label of this.labels.values()) label.destroy();
    this.statusGroup?.destroy(true);
    this.statusGroup = null;
    this.sprites.clear();
    this.labels.clear();
    for (const lease of this.leases.values()) lease.release();
    this.leases.clear();
  }
}
