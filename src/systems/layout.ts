export interface LayoutSize {
  width: number;
  height: number;
}

export interface LayoutPoint {
  x: number;
  y: number;
}

export interface LayoutRect extends LayoutPoint, LayoutSize {}

export const BATTLE_VITALS_WIDTH = 182;
export const BATTLE_SIDEBAR_WIDTH = BATTLE_VITALS_WIDTH + 16;

export interface LayoutInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface StackItem {
  id: string;
  width: number;
  height: number;
}

export interface PositionedStackItem extends StackItem, LayoutPoint {}

export interface StackLayout {
  items: PositionedStackItem[];
  width: number;
  height: number;
}

export interface GridLayoutOptions {
  availableWidth: number;
  minColumnWidth: number;
  columnGap: number;
  rowGap: number;
  itemHeights: number[];
  maxColumns?: number;
}

export interface GridCell extends LayoutRect {
  index: number;
  row: number;
  column: number;
}

export interface GridLayout {
  cells: GridCell[];
  columns: number;
  rows: number;
  width: number;
  height: number;
}

export type GridNavigationDirection = "up" | "down" | "left" | "right";

export interface LayoutAuditItem {
  id: string;
  bounds: LayoutRect;
  contentBounds?: LayoutRect;
  allowOverlapWith?: readonly string[];
  containedBy?: string;
}

export interface LayoutOverlap {
  firstId: string;
  secondId: string;
  intersection: LayoutRect;
}

export interface LayoutClipping {
  id: string;
  bounds: LayoutRect;
  viewport: LayoutRect;
  reason?: "content";
}

export interface LayoutAuditResult {
  overlaps: LayoutOverlap[];
  clipping: LayoutClipping[];
}

export interface FocusableLayoutItem {
  id: string;
  visible: boolean;
  enabled: boolean;
}

export interface SpatialFocusableLayoutItem extends FocusableLayoutItem {
  bounds: LayoutRect;
}

export const ZERO_INSETS: LayoutInsets = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};

function finiteNonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function insetRect(
  rect: LayoutRect,
  insets: Partial<LayoutInsets>,
): LayoutRect {
  const top = finiteNonNegative(insets.top ?? 0);
  const right = finiteNonNegative(insets.right ?? 0);
  const bottom = finiteNonNegative(insets.bottom ?? 0);
  const left = finiteNonNegative(insets.left ?? 0);
  return {
    x: rect.x + left,
    y: rect.y + top,
    width: Math.max(0, rect.width - left - right),
    height: Math.max(0, rect.height - top - bottom),
  };
}

export function clampRectToViewport(
  rect: LayoutRect,
  viewport: LayoutRect,
): LayoutRect {
  const width = Math.min(finiteNonNegative(rect.width), viewport.width);
  const height = Math.min(finiteNonNegative(rect.height), viewport.height);
  return {
    x: Math.min(
      Math.max(rect.x, viewport.x),
      viewport.x + viewport.width - width,
    ),
    y: Math.min(
      Math.max(rect.y, viewport.y),
      viewport.y + viewport.height - height,
    ),
    width,
    height,
  };
}

export function centeredRect(
  viewport: LayoutRect,
  requestedSize: LayoutSize,
  padding: Partial<LayoutInsets> = ZERO_INSETS,
): LayoutRect {
  const available = insetRect(viewport, padding);
  const width = Math.min(finiteNonNegative(requestedSize.width), available.width);
  const height = Math.min(
    finiteNonNegative(requestedSize.height),
    available.height,
  );
  return {
    x: available.x + Math.floor((available.width - width) / 2),
    y: available.y + Math.floor((available.height - height) / 2),
    width,
    height,
  };
}

/** Find the nearest unoccluded position without shrinking measured content. */
export function findUnobscuredRect(
  rect: LayoutRect,
  viewport: LayoutRect,
  obstructions: readonly LayoutRect[],
  gap = 6,
): LayoutRect | undefined {
  if (rect.width > viewport.width || rect.height > viewport.height) return undefined;
  const preferred = clampRectToViewport(rect, viewport);
  const padding = finiteNonNegative(gap);
  const blockers = obstructions.map((bounds) => ({
    x: bounds.x - padding, y: bounds.y - padding,
    width: bounds.width + padding * 2, height: bounds.height + padding * 2,
  }));
  const xs = [preferred.x, viewport.x, viewport.x + viewport.width - rect.width];
  const ys = [preferred.y, viewport.y, viewport.y + viewport.height - rect.height];
  for (const bounds of blockers) {
    xs.push(bounds.x - rect.width, bounds.x + bounds.width);
    ys.push(bounds.y - rect.height, bounds.y + bounds.height);
  }
  const candidates = ys.flatMap((y) => xs.map((x) => ({ ...preferred, x, y })));
  return candidates.filter((candidate) => containsRect(viewport, candidate)
    && blockers.every((bounds) => !intersectRects(candidate, bounds)))
    .sort((a, b) => (a.x - preferred.x) ** 2 + (a.y - preferred.y) ** 2
      - (b.x - preferred.x) ** 2 - (b.y - preferred.y) ** 2)[0];
}

/** Keep map labels near their anchor without covering each other or the map edges. */
export function layoutAnchoredLabels(
  items: readonly { id: string; bounds: LayoutRect }[],
  viewport: LayoutRect,
  gap = 4,
): Array<{ id: string; bounds: LayoutRect }> {
  const placed: Array<{ id: string; bounds: LayoutRect }> = [];
  for (const item of items) {
    const bounds = findUnobscuredRect(
      item.bounds, viewport, placed.map((other) => other.bounds), gap,
    );
    if (!bounds) throw new RangeError(`Map label ${item.id} cannot fit its viewport without overlap`);
    placed.push({ id: item.id, bounds });
  }
  return placed;
}

export function layoutVerticalStack(
  items: readonly StackItem[],
  options: {
    x?: number;
    y?: number;
    gap?: number;
    align?: "start" | "center" | "end";
    width?: number;
  } = {},
): StackLayout {
  const x = options.x ?? 0;
  const y = options.y ?? 0;
  const gap = finiteNonNegative(options.gap ?? 0);
  const naturalWidth = items.reduce(
    (max, item) => Math.max(max, finiteNonNegative(item.width)),
    0,
  );
  const width = Math.max(naturalWidth, finiteNonNegative(options.width ?? 0));
  const align = options.align ?? "start";
  let cursorY = y;
  const positioned = items.map((item) => {
    const itemWidth = finiteNonNegative(item.width);
    const itemHeight = finiteNonNegative(item.height);
    const offsetX = align === "center"
      ? (width - itemWidth) / 2
      : align === "end"
      ? width - itemWidth
      : 0;
    const result = {
      ...item,
      width: itemWidth,
      height: itemHeight,
      x: x + offsetX,
      y: cursorY,
    };
    cursorY += itemHeight + gap;
    return result;
  });
  return {
    items: positioned,
    width,
    height: items.length === 0 ? 0 : cursorY - y - gap,
  };
}

export function layoutHorizontalStack(
  items: readonly StackItem[],
  options: {
    x?: number;
    y?: number;
    gap?: number;
    width?: number;
    justify?: "start" | "center" | "end";
  } = {},
): StackLayout {
  const gap = finiteNonNegative(options.gap ?? 0);
  const naturalWidth = items.reduce((sum, item) => sum + finiteNonNegative(item.width), 0)
    + Math.max(0, items.length - 1) * gap;
  const width = Math.max(naturalWidth, finiteNonNegative(options.width ?? 0));
  let cursorX = (options.x ?? 0) + (options.justify === "end"
    ? width - naturalWidth
    : options.justify === "center" ? (width - naturalWidth) / 2 : 0);
  const positioned = items.map((item) => {
    const size = { width: finiteNonNegative(item.width), height: finiteNonNegative(item.height) };
    const result = { ...item, ...size, x: cursorX, y: options.y ?? 0 };
    cursorX += size.width + gap;
    return result;
  });
  return {
    items: positioned,
    width,
    height: positioned.reduce((max, item) => Math.max(max, item.height), 0),
  };
}

export function layoutResponsiveGrid(
  options: GridLayoutOptions,
): GridLayout {
  const availableWidth = finiteNonNegative(options.availableWidth);
  const minColumnWidth = Math.max(1, finiteNonNegative(options.minColumnWidth));
  const columnGap = finiteNonNegative(options.columnGap);
  const rowGap = finiteNonNegative(options.rowGap);
  const fittingColumns = Math.max(
    1,
    Math.floor((availableWidth + columnGap) / (minColumnWidth + columnGap)),
  );
  const columns = Math.max(
    1,
    Math.min(options.maxColumns ?? fittingColumns, fittingColumns),
  );
  const columnWidth = Math.max(
    0,
    (availableWidth - columnGap * (columns - 1)) / columns,
  );
  const rows = Math.ceil(options.itemHeights.length / columns);
  const rowHeights = Array.from({ length: rows }, () => 0);
  options.itemHeights.forEach((height, index) => {
    const row = Math.floor(index / columns);
    rowHeights[row] = Math.max(rowHeights[row], finiteNonNegative(height));
  });
  const rowOffsets: number[] = [];
  let cursorY = 0;
  for (const height of rowHeights) {
    rowOffsets.push(cursorY);
    cursorY += height + rowGap;
  }
  const cells = options.itemHeights.map((height, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    return {
      index,
      row,
      column,
      x: column * (columnWidth + columnGap),
      y: rowOffsets[row],
      width: columnWidth,
      height: finiteNonNegative(height),
    };
  });
  return {
    cells,
    columns,
    rows,
    width: availableWidth,
    height: rows === 0 ? 0 : cursorY - rowGap,
  };
}

export function moveGridSelection(
  index: number,
  itemCount: number,
  columns: number,
  direction: GridNavigationDirection,
): number {
  const count = Number.isFinite(itemCount) ? Math.max(0, Math.floor(itemCount)) : 0;
  if (count === 0) return -1;
  const columnCount = Number.isFinite(columns)
    ? Math.max(1, Math.floor(columns))
    : 1;
  const current = Number.isFinite(index)
    ? Math.min(Math.max(0, Math.floor(index)), count - 1)
    : 0;
  const row = Math.floor(current / columnCount);
  const column = current % columnCount;

  if (direction === "left" || direction === "right") {
    const rowStart = row * columnCount;
    const rowLength = Math.min(columnCount, count - rowStart);
    const offset = direction === "left" ? -1 : 1;
    const nextColumn = (column + offset + rowLength) % rowLength;
    return rowStart + nextColumn;
  }

  const rowCount = Math.ceil(count / columnCount);
  const offset = direction === "up" ? -1 : 1;
  for (let distance = 1; distance <= rowCount; distance += 1) {
    const nextRow = (row + offset * distance + rowCount) % rowCount;
    const candidate = nextRow * columnCount + column;
    if (candidate < count) return candidate;
  }
  return current;
}

export function paginateMeasuredItems(
  itemHeights: readonly number[],
  availableHeight: number,
  gap = 0,
  maximumItems = Number.MAX_SAFE_INTEGER,
): number[][] {
  if (!Number.isSafeInteger(maximumItems) || maximumItems < 1) {
    throw new RangeError("A measured page must allow at least one item.");
  }
  const heightLimit = finiteNonNegative(availableHeight);
  const safeGap = finiteNonNegative(gap);
  const pages: number[][] = [];
  let current: number[] = [];
  let usedHeight = 0;
  itemHeights.forEach((rawHeight, index) => {
    const height = finiteNonNegative(rawHeight);
    const nextHeight = current.length === 0
      ? height
      : usedHeight + safeGap + height;
    if (current.length > 0 && (nextHeight > heightLimit || current.length >= maximumItems)) {
      pages.push(current);
      current = [index];
      usedHeight = height;
      return;
    }
    current.push(index);
    usedHeight = nextHeight;
  });
  if (current.length > 0) pages.push(current);
  return pages;
}

export function getFocusableLayoutItems<T extends FocusableLayoutItem>(
  items: readonly T[],
): T[] {
  return items.filter((item) => item.visible && item.enabled);
}

export function restoreLayoutFocus<T extends FocusableLayoutItem>(
  items: readonly T[],
  previousId?: string,
  fallbackIndex = 0,
): { items: T[]; index: number } {
  const focusable = getFocusableLayoutItems(items);
  if (focusable.length === 0) return { items: focusable, index: -1 };
  const previousIndex = previousId
    ? focusable.findIndex((item) => item.id === previousId)
    : -1;
  return {
    items: focusable,
    index: previousIndex >= 0
      ? previousIndex
      : Math.min(Math.max(0, fallbackIndex), focusable.length - 1),
  };
}

/** Navigate irregular measured rows without treating hidden controls as grid cells. */
export function moveSpatialLayoutFocus(
  items: readonly SpatialFocusableLayoutItem[],
  currentId: string | undefined,
  direction: GridNavigationDirection,
): string | undefined {
  const available = getFocusableLayoutItems(items);
  const current = available.find((item) => item.id === currentId);
  if (!current) return available[0]?.id;
  const center = (item: SpatialFocusableLayoutItem): LayoutPoint => ({
    x: item.bounds.x + item.bounds.width / 2,
    y: item.bounds.y + item.bounds.height / 2,
  });
  const origin = center(current);
  let selected = current.id;
  let bestScore = Infinity;
  for (const item of available) {
    if (item.id === current.id) continue;
    const point = center(item);
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    const forward = direction === "left" ? -dx : direction === "right" ? dx
      : direction === "up" ? -dy : dy;
    if (forward <= 0.5) continue;
    const lateral = direction === "left" || direction === "right" ? Math.abs(dy) : Math.abs(dx);
    const score = forward + lateral * 2;
    if (score < bestScore) {
      selected = item.id;
      bestScore = score;
    }
  }
  return selected;
}
export function getVisibleMeasuredRange(
  itemHeights: readonly number[],
  scrollOffset: number,
  viewportHeight: number,
  gap = 0,
): { start: number; end: number } {
  const safeOffset = finiteNonNegative(scrollOffset);
  const safeHeight = finiteNonNegative(viewportHeight);
  const safeGap = finiteNonNegative(gap);
  let cursor = 0;
  let start = itemHeights.length;
  let end = itemHeights.length;
  for (let index = 0; index < itemHeights.length; index += 1) {
    const height = finiteNonNegative(itemHeights[index]);
    const itemEnd = cursor + height;
    if (start === itemHeights.length && itemEnd > safeOffset) start = index;
    if (cursor < safeOffset + safeHeight) end = index + 1;
    cursor = itemEnd + safeGap;
  }
  return { start, end: Math.max(start, end) };
}

export function wrapMeasuredText(
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
): string[] {
  const width = finiteNonNegative(maxWidth);
  if (text.length === 0) return [""];
  const result: string[] = [];
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      result.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const candidate = line.length === 0 ? word : `${line} ${word}`;
      if (measure(candidate) <= width) {
        line = candidate;
        continue;
      }
      if (line.length > 0) result.push(line);
      if (measure(word) <= width) {
        line = word;
        continue;
      }
      let fragment = "";
      for (const char of word) {
        if (fragment.length > 0 && measure(`${fragment}${char}`) > width) {
          result.push(fragment);
          fragment = char;
        } else {
          fragment += char;
        }
      }
      line = fragment;
    }
    if (line.length > 0) result.push(line);
  }
  return result;
}

export function intersectRects(
  first: LayoutRect,
  second: LayoutRect,
): LayoutRect | null {
  const x = Math.max(first.x, second.x);
  const y = Math.max(first.y, second.y);
  const right = Math.min(first.x + first.width, second.x + second.width);
  const bottom = Math.min(first.y + first.height, second.y + second.height);
  if (right <= x || bottom <= y) return null;
  return { x, y, width: right - x, height: bottom - y };
}

export function containsRect(container: LayoutRect, item: LayoutRect): boolean {
  return item.x >= container.x
    && item.y >= container.y
    && item.x + item.width <= container.x + container.width
    && item.y + item.height <= container.y + container.height;
}

export function auditLayout(
  items: readonly LayoutAuditItem[],
  viewport?: LayoutRect,
): LayoutAuditResult {
  const overlaps: LayoutOverlap[] = [];
  const clipping: LayoutClipping[] = [];
  items.forEach((item, index) => {
    if (viewport && !containsRect(viewport, item.bounds)) {
      clipping.push({ id: item.id, bounds: item.bounds, viewport });
    }
    if (item.contentBounds && !containsRect(item.bounds, item.contentBounds)) {
      clipping.push({
        id: item.id, bounds: item.contentBounds, viewport: item.bounds, reason: "content",
      });
    }
    for (let otherIndex = index + 1; otherIndex < items.length; otherIndex += 1) {
      const other = items[otherIndex];
      if (
        item.allowOverlapWith?.includes(other.id)
        || other.allowOverlapWith?.includes(item.id)
        || item.containedBy === other.id
        || other.containedBy === item.id
      ) {
        continue;
      }
      const intersection = intersectRects(item.bounds, other.bounds);
      if (intersection) {
        overlaps.push({
          firstId: item.id,
          secondId: other.id,
          intersection,
        });
      }
    }
  });
  return { overlaps, clipping };
}
