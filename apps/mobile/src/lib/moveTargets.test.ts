import { describe, expect, it } from 'vitest';
import { canMoveBooking, sortMoveTargets } from './moveTargets';

const t = (id: string, containsBooking: boolean) => ({ containsBooking, trip: { id } });

describe('sortMoveTargets', () => {
  it('puts trips whose dates fit first and keeps the order within each group', () => {
    const sorted = sortMoveTargets([t('a', false), t('b', true), t('c', false), t('d', true)]);
    expect(sorted.map((x) => x.trip.id)).toEqual(['b', 'd', 'a', 'c']);
  });

  it('does not change the list it is given', () => {
    const list = [t('a', false), t('b', true)];
    sortMoveTargets(list);
    expect(list.map((x) => x.trip.id)).toEqual(['a', 'b']);
  });
});

describe('canMoveBooking', () => {
  it('hides the action from viewers', () => {
    expect(canMoveBooking(false)).toBe(false);
    expect(canMoveBooking(true)).toBe(true);
  });
});
