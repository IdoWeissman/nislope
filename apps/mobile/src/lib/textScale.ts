/**
 * How far text may grow with the phone's font size setting. `Text` caps every variant at this, so
 * a column sized for 1× text can be widened by the same factor and still hold it.
 */
export const MAX_FONT_SCALE = 1.6;

/**
 * A fixed column width (in dp at 1× text) grown to the phone's font scale, up to the same cap as
 * `Text`. Columns that hold a timetable time use it so `05:30` never wraps, and every row keeps
 * the same width so the times still line up.
 */
export function scaledWidth(base: number, fontScale: number): number {
  const factor = Math.min(Math.max(fontScale, 1), MAX_FONT_SCALE);
  return Math.ceil(base * factor);
}

/**
 * Above this font scale a heading block with text beside a button stacks (button under the text)
 * and the Overview board puts its time above the title: side by side, neither has room (§1.6).
 */
export const LARGE_TEXT_SCALE = 1.3;

export function isLargeText(fontScale: number): boolean {
  return fontScale > LARGE_TEXT_SCALE;
}

/** A face's circle, grown when it's too small to hold its initial at the phone's font scale. */
export function faceSize(size: number, fontScale: number): number {
  return Math.max(size, scaledWidth(21, fontScale));
}
