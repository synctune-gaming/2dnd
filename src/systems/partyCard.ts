import type { LayoutRect } from "./layout";

export interface PartyCardMember {
  id: string;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
}

export interface PartyCardRow {
  id: string;
  label: string;
  hpRatio: number;
  mpRatio: number | null;
  vitals: string;
  tone: "healthy" | "wounded" | "critical" | "down";
}

export const PARTY_CARD_WIDTH = 150;
const NAME_LIMIT = 9;
export const PARTY_CARD_BAR_HEIGHT = 5;
const BAR_HEIGHT = PARTY_CARD_BAR_HEIGHT;
const HEADER_HEIGHT = 5;
const BAR_GAP = 1;
const ROW_GAP = 4;
const FOOTER_GAP = 2;
const FOOTER_PAD = 3;
const COLUMN_GAP = 8;
const PAD = 8;
const MARGIN = 8;

export function getVitalRatio(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.min(1, Math.max(0, value / max));
}

function shortName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  const label = first.length > 0 ? first : "Hero";
  return label.length > NAME_LIMIT ? `${label.slice(0, NAME_LIMIT - 1)}.` : label;
}

export function createPartyCardRows(members: readonly PartyCardMember[]): PartyCardRow[] {
  return members.map((member) => {
    const hpRatio = getVitalRatio(member.hp, member.maxHp);
    const tone = member.hp <= 0 ? "down" : hpRatio <= 0.25 ? "critical" : hpRatio <= 0.5 ? "wounded" : "healthy";
    const mpRatio = member.maxMp > 0 ? getVitalRatio(member.mp, member.maxMp) : null;
    return {
      id: member.id,
      label: `${shortName(member.name)} Lv ${member.level}`,
      hpRatio,
      mpRatio,
      vitals: `${Math.max(0, member.hp)}/${member.maxHp}`,
      tone,
    };
  });
}

export interface PartyCardTextSize {
  width: number;
  height: number;
}

export interface PartyCardMetrics {
  rows: readonly { name: PartyCardTextSize; hp: PartyCardTextSize }[];
  gold: PartyCardTextSize;
  time: PartyCardTextSize;
}

export interface PartyCardLayout {
  bounds: LayoutRect;
  rows: readonly { textY: number; barY: number }[];
  footerY: number;
}

/**
 * Sizes the card from measured text so supported text scales never collide, and
 * sits in the top corner the minimap does not use so both panels stay readable.
 */
export function layoutPartyCard(viewport: LayoutRect, minimap: LayoutRect | null, metrics: PartyCardMetrics): PartyCardLayout {
  if (metrics.rows.length < 1) throw new RangeError("[partyCard] The party card needs at least one member.");
  const rowWidth = Math.max(...metrics.rows.map(({ name, hp }) => name.width + hp.width + COLUMN_GAP));
  const footerWidth = metrics.gold.width + metrics.time.width + COLUMN_GAP;
  const maxWidth = Math.max(PARTY_CARD_WIDTH, viewport.width - (minimap ? minimap.width + MARGIN : 0) - MARGIN * 2);
  const width = Math.min(maxWidth, Math.ceil(Math.max(PARTY_CARD_WIDTH, rowWidth + PAD * 2, footerWidth + PAD * 2)));
  let y = viewport.y + MARGIN + HEADER_HEIGHT;
  const rows = metrics.rows.map(({ name, hp }) => {
    const textHeight = Math.max(name.height, hp.height);
    const row = { textY: y, barY: y + textHeight + BAR_GAP };
    y = row.barY + BAR_HEIGHT + ROW_GAP;
    return row;
  });
  const footerY = y + FOOTER_GAP;
  const height = Math.ceil(footerY + Math.max(metrics.gold.height, metrics.time.height) + FOOTER_PAD - viewport.y - MARGIN);
  const leftIsFree = !minimap || minimap.x + minimap.width / 2 > viewport.x + viewport.width / 2;
  const x = leftIsFree ? viewport.x + MARGIN : viewport.x + viewport.width - width - MARGIN;
  return { bounds: { x, y: viewport.y + MARGIN, width, height }, rows, footerY };
}

/** The card fades out of the way when the hero walks underneath it. */
export function isTileUnderRect(tileX: number, tileY: number, tileSize: number, rect: LayoutRect): boolean {
  const left = tileX * tileSize;
  const top = tileY * tileSize;
  return left < rect.x + rect.width && left + tileSize > rect.x && top < rect.y + rect.height && top + tileSize > rect.y;
}
