import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isRemoving, removeLater, REMOVE_DELAY, subscribeRemovals } from './removeLater';
import { screenReaderChanged, undoTime } from './undoTime';

describe('removeLater (Not a trip expense, Skip)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('hides the payment at once and removes it once the Undo time has passed', async () => {
    const remove = vi.fn(async () => undefined);
    const changed = vi.fn();
    const stop = subscribeRemovals(changed);
    removeLater('cap-1', remove);
    expect(isRemoving('cap-1')).toBe(true);
    expect(changed).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(REMOVE_DELAY - 1);
    expect(remove).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(isRemoving('cap-1')).toBe(false);
    stop();
  });

  it('Undo keeps it: nothing is removed and it shows again', async () => {
    const remove = vi.fn(async () => undefined);
    const undo = removeLater('cap-2', remove);
    expect(undo()).toBe(true);
    expect(isRemoving('cap-2')).toBe(false);
    await vi.advanceTimersByTimeAsync(REMOVE_DELAY * 2);
    expect(remove).not.toHaveBeenCalled();
  });

  it('Undo too late does nothing', async () => {
    const undo = removeLater('cap-3', async () => undefined);
    await vi.advanceTimersByTimeAsync(REMOVE_DELAY);
    expect(undo()).toBe(false);
  });

  it('gives a screen reader user twice as long (10s)', async () => {
    screenReaderChanged(true);
    try {
      expect(undoTime()).toBe(10_000);
      const remove = vi.fn(async () => undefined);
      removeLater('cap-4', remove);
      await vi.advanceTimersByTimeAsync(REMOVE_DELAY);
      expect(remove).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(10_000 - REMOVE_DELAY);
      expect(remove).toHaveBeenCalledTimes(1);
    } finally {
      screenReaderChanged(false);
    }
  });
});
