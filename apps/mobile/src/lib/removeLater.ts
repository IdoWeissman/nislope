/**
 * "Not a trip expense" and Skip in To review (rules §2 · 05 · To review): one tap hides the
 * captured payment at once, but it is only removed from the phone after the Undo toast's time, so
 * a mis-tap loses nothing. Kept outside any screen, so leaving Mine still removes it on time.
 */

import { undoTime } from './undoTime';

/** How long Undo can bring a dismissed payment back (the Undo toast shows as long); 10s with a
 * screen reader on (undoTime). */
export const REMOVE_DELAY = 5000;

interface Pending {
  timer: ReturnType<typeof setTimeout>;
  /** Its time is up and it's being removed: too late for Undo. */
  fired: boolean;
}
const pending = new Map<string, Pending>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

/** Whether a payment is dismissed and waiting out its Undo time (To review hides it). */
export function isRemoving(id: string): boolean {
  return pending.has(id);
}

/** Called whenever a payment starts or stops waiting to be removed; returns the unsubscribe. */
export function subscribeRemovals(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/**
 * Hides a payment now and runs `remove` once Undo's time is up (undoTime). Returns Undo: true when it was in
 * time (nothing is removed and the payment shows again), false once it's gone.
 */
export function removeLater(id: string, remove: () => Promise<void>): () => boolean {
  const earlier = pending.get(id);
  if (earlier) clearTimeout(earlier.timer);
  const entry: Pending = {
    fired: false,
    timer: setTimeout(() => {
      entry.fired = true;
      void remove()
        .catch(() => undefined)
        .finally(() => {
          if (pending.get(id) !== entry) return;
          pending.delete(id);
          changed();
        });
    }, undoTime()),
  };
  pending.set(id, entry);
  changed();
  return () => {
    if (pending.get(id) !== entry || entry.fired) return false;
    clearTimeout(entry.timer);
    pending.delete(id);
    changed();
    return true;
  };
}
