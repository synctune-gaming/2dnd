import type * as Phaser from "phaser";
import { CITIES } from "../data/cities";
import { getChunk } from "../data/chunks";
import { STARFALL_ATOLL } from "../data/islands";
import { Terrain } from "../data/mapTypes";
import { debugLog } from "../config";
import { getCampaignDifficultyRules, scaleReward } from "../systems/difficulty";
import type { PlayerState } from "../systems/player";
import {
  createRegionCard, crossedChartThreshold, formatSignpost, getRegionChartProgress, getSignpostDirections,
  getSignpostTiles, REGION_CHARTED_GOLD, type RegionChartProgress,
} from "../systems/regions";
import { RegionCardRenderer } from "../renderers/regionCard";

/** Secret NG+ places are never named on a signpost. */
const HIDDEN_FROM_SIGNPOSTS: ReadonlySet<string> = new Set([STARFALL_ATOLL.id]);

export interface RegionDiscoveryCallbacks {
  showMessage(text: string, color?: string): void;
  autoSave(): void;
}

function isOnWorldMap(player: PlayerState): boolean {
  return !player.position.inCity && !player.position.inDungeon && !player.progression.nautical.sailing;
}

/** Region title cards, charting milestones and signpost directions; all derived from fog and map data. */
export class RegionDiscoveryManager {
  private readonly card: RegionCardRenderer;
  private pending: RegionChartProgress | null = null;

  constructor(scene: Phaser.Scene, private readonly callbacks: RegionDiscoveryCallbacks) {
    this.card = new RegionCardRenderer(scene);
  }

  /** Call before the scene's first reveal so a never-visited region is recognised as new. */
  captureBeforeReveal(player: PlayerState): void {
    this.pending = isOnWorldMap(player)
      ? getRegionChartProgress(player.progression.exploredTiles, player.position.chunkX, player.position.chunkY)
      : null;
  }

  /** Shows the card when the hero's region differs from the last one announced; returns the new key. */
  announce(player: PlayerState, lastRegionKey: string | null): string | null {
    if (!isOnWorldMap(player)) return lastRegionKey;
    const { chunkX, chunkY } = player.position;
    const key = `${chunkX},${chunkY}`;
    if (key === lastRegionKey) return key;
    const chunk = getChunk(chunkX, chunkY);
    if (!chunk) return key;
    const before = this.pending ?? getRegionChartProgress(player.progression.exploredTiles, chunkX, chunkY);
    const now = getRegionChartProgress(player.progression.exploredTiles, chunkX, chunkY);
    this.card.show(createRegionCard(chunk.name, chunk.mapData, now, before.explored === 0));
    debugLog("[region] announced", { key, percent: now.percent, firstVisit: before.explored === 0 });
    this.pending = null;
    return key;
  }

  /** Pays the cartographer's fee once, when this reveal pushes the region past the charted threshold. */
  settleReveal(player: PlayerState, before: RegionChartProgress | null): void {
    if (!before || !isOnWorldMap(player)) return;
    const { chunkX, chunkY } = player.position;
    const after = getRegionChartProgress(player.progression.exploredTiles, chunkX, chunkY);
    if (!crossedChartThreshold(before, after)) return;
    const gold = scaleReward(REGION_CHARTED_GOLD, "gold", getCampaignDifficultyRules(player));
    player.gold += gold;
    const name = getChunk(chunkX, chunkY)?.name ?? "This region";
    this.callbacks.showMessage(`${name} charted! Your map notes earn ${gold} gold.`, "#f7c948");
    this.callbacks.autoSave();
  }

  getProgress(player: PlayerState): RegionChartProgress | null {
    return isOnWorldMap(player)
      ? getRegionChartProgress(player.progression.exploredTiles, player.position.chunkX, player.position.chunkY)
      : null;
  }

  getSignpostText(player: PlayerState): string | null {
    if (!isOnWorldMap(player)) return null;
    const { chunkX, chunkY, x, y } = player.position;
    const chunk = getChunk(chunkX, chunkY);
    if (!chunk || chunk.mapData[y]?.[x] !== Terrain.Path) return null;
    if (!getSignpostTiles(chunk.mapData).some((tile) => tile.x === x && tile.y === y)) return null;
    const directions = getSignpostDirections(chunkX, chunkY, x, y, CITIES, HIDDEN_FROM_SIGNPOSTS);
    return directions.length > 0 ? formatSignpost(directions) : null;
  }
}
