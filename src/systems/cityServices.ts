import { getCityChunk, getCityConnectionAt } from "../data/cities";
import { Terrain } from "../data/mapTypes";
import type { CityChunk, CityData, CityShopData, InteriorPropData } from "../data/mapTypes";
import { getTimePeriod, TimePeriod } from "./daynight";

export type CityServiceId = CityShopData["type"] | "shipwright";

const SERVICE_LABELS: Readonly<Record<CityServiceId, string>> = {
  weapon: "WEAPONS",
  armor: "ARMOR",
  magic: "MAGIC / POTIONS",
  inn: "INN 24H",
  bank: "BANK",
  general: "GENERAL",
  stable: "MOUNTS",
  shipwright: "SHIPWRIGHT",
};

/** Service hours apply equally to doorways, clerks and special shipwright work. */
export function isCityShopOpen(shop: Pick<CityShopData, "type">, timeStep: number): boolean {
  return shop.type === "inn" || getTimePeriod(timeStep) !== TimePeriod.Night;
}

export function getCityServiceId(shop: CityShopData): CityServiceId {
  return shop.name === "Tidehaven Shipwright" ? "shipwright" : shop.type;
}

export function getCityShopSignLabel(shop: CityShopData): string {
  return SERVICE_LABELS[getCityServiceId(shop)];
}

/** Provide text alternatives for explored pictograms without exposing hidden services. */
export function getVisibleCityServiceDescriptions(
  shops: readonly CityShopData[], isExplored: (x: number, y: number) => boolean,
): string[] {
  return shops.filter((shop) => isExplored(shop.x, shop.y)).map((shop) =>
    `${getCityShopSignLabel(shop)}: ${shop.name} at tile ${shop.x + 1}, ${shop.y + 1}`);
}

/** Only an actual service-room connection owns a doorway's opening hours. */
export function getCityShopForEntrance(
  city: CityData, chunkIndex: number, x: number, y: number,
): CityShopData | undefined {
  const connection = getCityConnectionAt(city, chunkIndex, x, y);
  const destination = connection ? getCityChunk(city, connection.toChunkIndex) : undefined;
  if (destination?.interior?.kind !== "shop") return undefined;
  return destination.shops.find((shop) => shop.type === "inn") ?? destination.shops[0];
}

/** Wording for a passage, shared by gates, stairways, ore carts and gondolas. */
export function getCityPassageVerb(
  terrain: Terrain | undefined, from: Pick<CityChunk, "interior">, to: Pick<CityChunk, "interior">,
): string {
  if (terrain === Terrain.MineCart) return "Ride the ore cart";
  if (terrain === Terrain.Gondola) return "Take the gondola";
  if (terrain === Terrain.CityStairs) return (to.interior?.floor ?? 0) > (from.interior?.floor ?? 0) ? "Go up" : "Go down";
  return from.interior ? "Leave" : to.interior ? "Enter" : "Enter District";
}

/** Each counter in a room belongs to the shop at the same position in its list. */
export function getInteriorCounters(
  chunk: Pick<CityChunk, "interior" | "shops">,
): readonly { readonly counter: InteriorPropData; readonly shop: CityShopData; readonly shopIndex: number }[] {
  const counters = chunk.interior?.props.filter((prop) => prop.kind === "counter") ?? [];
  if (counters.length !== chunk.shops.length && chunk.interior?.kind === "shop") {
    throw new Error(`[interiors] ${chunk.interior.id} has ${counters.length} counters for ${chunk.shops.length} shops.`);
  }
  return counters.map((counter, shopIndex) => ({ counter, shop: chunk.shops[shopIndex]!, shopIndex }));
}

/** Market vendors stand behind the stall; customers may use any open side of it. */
export function getStallVendorTile(shop: Pick<CityShopData, "x" | "y">): { readonly x: number; readonly y: number } {
  return { x: shop.x, y: shop.y - 2 };
}

export function getAdjacentMarketStall(
  shops: readonly CityShopData[], x: number, y: number,
): CityShopData | undefined {
  return shops.find((shop) => shop.venue === "stall"
    && Math.abs(x - shop.x) + Math.abs(y - (shop.y - 1)) <= 1);
}
