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
const ROW_HEIGHT = 25;
const HEADER_HEIGHT = 6;
const FOOTER_HEIGHT = 16;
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

/** Sits in the top corner the minimap does not use so both panels stay readable. */
export function getPartyCardBounds(viewport: LayoutRect, minimap: LayoutRect, rowCount: number): LayoutRect {
  if (!Number.isInteger(rowCount) || rowCount < 1) throw new RangeError(`[partyCard] Invalid row count: ${rowCount}`);
  const height = HEADER_HEIGHT + rowCount * ROW_HEIGHT + FOOTER_HEIGHT;
  const minimapOnRight = minimap.x + minimap.width / 2 > viewport.x + viewport.width / 2;
  const x = minimapOnRight ? viewport.x + MARGIN : viewport.x + viewport.width - PARTY_CARD_WIDTH - MARGIN;
  return { x, y: viewport.y + MARGIN, width: PARTY_CARD_WIDTH, height };
}

export function getPartyCardRowTop(bounds: LayoutRect, index: number): number {
  return bounds.y + HEADER_HEIGHT + index * ROW_HEIGHT;
}

export function getPartyCardFooterTop(bounds: LayoutRect): number {
  return bounds.y + bounds.height - FOOTER_HEIGHT;
}

/** The card fades out of the way when the hero walks underneath it. */
export function isTileUnderRect(tileX: number, tileY: number, tileSize: number, rect: LayoutRect): boolean {
  const left = tileX * tileSize;
  const top = tileY * tileSize;
  return left < rect.x + rect.width && left + tileSize > rect.x && top < rect.y + rect.height && top + tileSize > rect.y;
}
