/**
 * Whether the Spending stats section is open (rules §2 · 05 · Spending stats): one choice on this
 * device for every trip and both tabs. Browser storage can be missing or full, so every access is
 * best-effort and a failure just means "collapsed".
 */
const KEY = 'nislope:spending-stats';

export function loadStatsOpen(): boolean {
  try {
    return localStorage.getItem(KEY) === 'open';
  } catch {
    return false;
  }
}

export function saveStatsOpen(open: boolean): void {
  try {
    localStorage.setItem(KEY, open ? 'open' : 'closed');
  } catch {
    /* storage unavailable: it stays as it is for this visit */
  }
}
