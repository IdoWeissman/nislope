/**
 * How long an Undo lasts (rules §1.5 Toast with action): 5s, or 10s while a screen reader is on,
 * since finding the toast's Undo by swiping takes longer. The app tells it when the screen reader
 * turns on or off (Toast.tsx); plain TypeScript, so removeLater stays testable without React Native.
 */
const UNDO_TIME = 5000;
const UNDO_TIME_SCREEN_READER = 10_000;

let screenReaderOn = false;

/** The screen reader turned on or off. */
export function screenReaderChanged(on: boolean): void {
  screenReaderOn = on;
}

/** How long Undo works now, in ms. */
export const undoTime = (): number => (screenReaderOn ? UNDO_TIME_SCREEN_READER : UNDO_TIME);
