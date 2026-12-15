/** Base delay per revealed character, before punctuation pauses. */
export const TYPEWRITER_CHAR_MS = 22;

const SENTENCE_PAUSE_MS = 200;
const CLAUSE_PAUSE_MS = 90;
const LINE_PAUSE_MS = 110;

/**
 * Cumulative reveal times: entry i is when character i becomes visible.
 * Speech-like pacing: sentence ends, clauses, dashes and line breaks breathe.
 */
export function getTypewriterSchedule(text: string, charMs = TYPEWRITER_CHAR_MS): number[] {
  if (!Number.isFinite(charMs) || charMs < 0) throw new RangeError("Typewriter character delay must be a finite non-negative number.");
  const schedule: number[] = new Array(text.length);
  let elapsed = 0;
  for (let index = 0; index < text.length; index++) {
    const previous = index > 0 ? text[index - 1]! : "";
    const current = text[index]!;
    if (/[.!?]/.test(previous) && !/[.!?"')]/.test(current)) elapsed += SENTENCE_PAUSE_MS;
    else if (/[,;:]/.test(previous) || (previous === "-" && text[index - 2] === " " && current === " ")) {
      elapsed += CLAUSE_PAUSE_MS;
    }
    if (current === "\n") elapsed += LINE_PAUSE_MS;
    elapsed += /\s/.test(current) ? charMs * 0.5 : charMs;
    schedule[index] = Math.round(elapsed);
  }
  return schedule;
}

/** Number of characters visible after `elapsedMs`. */
export function getRevealedLength(schedule: readonly number[], elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  let low = 0;
  let high = schedule.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (schedule[middle]! <= elapsedMs) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** How long a fully revealed line stays up before an unattended box closes. */
export function getReadingTimeMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.min(9000, Math.max(2600, 1400 + words * 260));
}
