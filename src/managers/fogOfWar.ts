/**
 * Fog of war system: manages tile exploration and visibility.
 * Handles dungeon, city, and overworld exploration separately.
 */

import {
  MAP_WIDTH, MAP_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT, DUNGEONS, CITIES,
  getCity, getCityChunk, getCityChunkCount,
} from "../data/map";
import type { CityData } from "../data/map";
import type { PlayerState } from "../systems/player";
import { getSeaZoneAt } from "../data/nautical";
import { getTilesInView } from "../systems/worldShot";
import { seaFogKey } from "../systems/nautical";

export class FogOfWar {
  private exploredTiles: Record<string, boolean> = {};
  private debugFogDisabled = false;
  
  /**
   * Build the explored-tiles key for a position (respects dungeon/city vs overworld).
   * Level/chunk zero preserve the legacy key format for existing saves.
   */
  exploredKey(x: number, y: number, player: PlayerState): string {
    if (player.position.inDungeon) {
      const level = player.position.dungeonLevel;
      if (level > 0) {
        return `d:${player.position.dungeonId},${level},${x},${y}`;
      }
      return `d:${player.position.dungeonId},${x},${y}`;
    }
    if (player.position.inCity) {
      return this.cityKey(player.position.cityId, player.position.cityChunkIndex, x, y);
    }
    if (player.progression.nautical.sailing) {
      const sea = getSeaZoneAt(
        player.position.chunkX,
        player.position.chunkY,
        x,
        y,
      );
      if (sea) {
        return seaFogKey(
          sea.zoneId,
          player.position.chunkX,
          player.position.chunkY,
          x,
          y,
        );
      }
    }
    return `${player.position.chunkX},${player.position.chunkY},${x},${y}`;
  }
  
  /**
   * Check if a tile has been explored.
   */
  isExplored(x: number, y: number, player: PlayerState): boolean {
    if (this.debugFogDisabled) return true;
    if (this.isBuildingInterior(player)) return x >= 0 && x < MAP_WIDTH && y >= 0 && y < MAP_HEIGHT;
    return !!this.exploredTiles[this.exploredKey(x, y, player)];
  }
  
  /**
   * Reveal tiles in a radius around a given position.
   */
  revealAround(centerX: number, centerY: number, radius: number, player: PlayerState): void {
    if (this.isBuildingInterior(player)) return;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const nx = centerX + dx;
        const ny = centerY + dy;
        if (nx >= 0 && nx < MAP_WIDTH && ny >= 0 && ny < MAP_HEIGHT) {
          this.exploredTiles[this.exploredKey(nx, ny, player)] = true;
        }
      }
    }
  }

  /** Whatever the camera shows counts as discovered. */
  revealView(player: PlayerState): void {
    if (this.isBuildingInterior(player)) return;
    const { x, y, inDungeon, inCity } = player.position;
    for (const tile of getTilesInView(inDungeon ? "dungeon" : inCity ? "city" : "world", x, y)) {
      this.exploredTiles[this.exploredKey(tile.x, tile.y, player)] = true;
    }
  }

  /** Preserve street fog keys; fully visible building rooms need no redundant saved tile map. */
  revealCity(city: CityData): void {
    for (let district = 0; district < getCityChunkCount(city); district++) {
      if (getCityChunk(city, district)?.interior) continue;
      for (let y = 0; y < MAP_HEIGHT; y++) {
        for (let x = 0; x < MAP_WIDTH; x++) {
          this.exploredTiles[this.cityKey(city.id, district, x, y)] = true;
        }

      }
    }
  }

  private isBuildingInterior(player: PlayerState): boolean {
    if (!player.position.inCity || player.position.inDungeon) return false;
    const city = getCity(player.position.cityId);
    return !!city && !!getCityChunk(city, player.position.cityChunkIndex)?.interior;
  }

  private cityKey(cityId: string, district: number, x: number, y: number): string {
    return district === 0 ? `c:${cityId},${x},${y}` : `c:${cityId},${district},${x},${y}`;
  }
  
  /**
   * Reveal every tile in every overworld chunk, dungeon, and city (debug command).
   */
  revealEntireWorld(): void {
    // Reveal all overworld chunks
    for (let cy = 0; cy < WORLD_HEIGHT; cy++) {
      for (let cx = 0; cx < WORLD_WIDTH; cx++) {
        for (let ty = 0; ty < MAP_HEIGHT; ty++) {
          for (let tx = 0; tx < MAP_WIDTH; tx++) {
            this.exploredTiles[`${cx},${cy},${tx},${ty}`] = true;
          }
        }
      }
    }
    // Reveal all dungeons (all levels)
    for (const d of DUNGEONS) {
      const totalLevels = 1 + (d.levels?.length ?? 0);
      for (let lvl = 0; lvl < totalLevels; lvl++) {
        for (let ty = 0; ty < MAP_HEIGHT; ty++) {
          for (let tx = 0; tx < MAP_WIDTH; tx++) {
            const key = lvl === 0
              ? `d:${d.id},${tx},${ty}`
              : `d:${d.id},${lvl},${tx},${ty}`;
            this.exploredTiles[key] = true;
          }
        }
      }
    }
    // Reveal all city chunks (primary + extra districts)
    for (const city of CITIES) {
      this.revealCity(city);
    }
  }
  
  /**
   * Enable or disable fog of war (debug mode).
   */
  setFogDisabled(disabled: boolean): void {
    this.debugFogDisabled = disabled;
  }
  
  /**
   * Check if fog is disabled.
   */
  isFogDisabled(): boolean {
    return this.debugFogDisabled;
  }
  
  /**
   * Get the explored tiles record.
   */
  getExploredTiles(): Record<string, boolean> {
    return this.exploredTiles;
  }
  
  /**
   * Set the explored tiles record (for loading from player state).
   */
  setExploredTiles(tiles: Record<string, boolean>): void {
    this.exploredTiles = tiles;
  }
}
