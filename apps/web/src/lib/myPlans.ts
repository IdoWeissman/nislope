/**
 * Whether My plans was left on for a trip, kept in this browser. Storage can be missing or full
 * (private windows), so every access is best-effort.
 */
const key = (tripId: string) => `nislope:my-plans:${tripId}`;

export function keptMine(tripId: string): boolean {
  try {
    return localStorage.getItem(key(tripId)) === '1';
  } catch {
    return false;
  }
}

export function keepMine(tripId: string, on: boolean): void {
  try {
    if (on) localStorage.setItem(key(tripId), '1');
    else localStorage.removeItem(key(tripId));
  } catch {
    /* not remembered: the filter still works */
  }
}
