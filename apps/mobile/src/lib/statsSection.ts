import { useCallback, useEffect, useState } from 'react';
import { readPref, writePref } from './devicePrefs';

/**
 * Whether the Spending stats section is open (rules §2 · 05 · Spending stats): one choice on this
 * phone for every trip and both tabs, collapsed until it's known. Storage can fail; then it just
 * stays collapsed.
 */
const KEY = 'nislope.spendingStats';

const loadOpen = async () => (await readPref(KEY)) === 'open';
const saveOpen = (open: boolean) => writePref(KEY, open ? 'open' : 'closed');

/** `startOpen` (a link's `?stats=open`) opens it without changing the remembered choice. */
export function useStatsOpen(startOpen: boolean): [boolean, () => void] {
  const [open, setOpen] = useState(startOpen);
  const [touched, setTouched] = useState(startOpen);
  useEffect(() => {
    if (touched) return;
    let live = true;
    void loadOpen().then((stored) => {
      if (live) setOpen((now) => now || stored);
    });
    return () => {
      live = false;
    };
  }, [touched]);
  const toggle = useCallback(() => {
    setTouched(true);
    setOpen(!open);
    void saveOpen(!open).catch(() => undefined);
  }, [open]);
  return [open, toggle];
}
