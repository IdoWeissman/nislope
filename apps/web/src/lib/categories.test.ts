import { describe, expect, it } from 'vitest';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  categoryChoices,
  categoryLook,
  followCategory,
  nextColor,
  type TripCategory,
} from './categories';
import { categoryLabel } from './expenseFilters';
import { messagesFor } from './i18n/messages';

const own: TripCategory[] = [{ id: 'c1', name: 'Diving', icon: 'BEACH', color: 'PLUM' }];

describe('categories', () => {
  it('finds a look for the usual ones, the trip’s own and any other name', () => {
    expect(categoryLook('Food', own)).toEqual({ icon: 'FOOD', color: 'ORANGE' });
    expect(categoryLook('Diving', own)).toMatchObject({ icon: 'BEACH', color: 'PLUM' });
    expect(categoryLook('Something an assistant typed', own)).toEqual({
      icon: 'TAG',
      color: 'SLATE',
    });
  });

  it('keeps an expense’s category choosable after it is gone from the trip', () => {
    expect(categoryChoices(own, 'Food')).toEqual([
      'Food',
      'Stay',
      'Transport',
      'Activities',
      'Diving',
      'Other',
    ]);
    expect(categoryChoices(own, 'Old one').at(-1)).toBe('Old one');
  });

  it('gives a category named like an object’s own method the plain look and its name', () => {
    expect(categoryLook('constructor', [])).toEqual({ icon: 'TAG', color: 'SLATE' });
    expect(categoryLabel('constructor')).toBe('constructor');
  });

  it('follows a renamed category, and to Other when it is deleted', () => {
    const renamed = [{ ...own[0]!, name: 'Scuba' }];
    expect(followCategory('Diving', own, renamed)).toBe('Scuba');
    expect(followCategory('Diving', own, [])).toBe('Other');
    expect(followCategory('Food', own, [])).toBe('Food');
    expect(followCategory('', own, [])).toBe('');
  });

  it('starts a new one with a colour the trip’s own don’t use', () => {
    expect(nextColor([])).toBe('PLUM');
    expect(nextColor(own)).toBe('OLIVE');
  });

  it('names every icon and colour in both languages, and never offers the payment icon', () => {
    expect(CATEGORY_ICONS).not.toContain('PAYMENT');
    for (const locale of ['en', 'he'] as const) {
      const t = messagesFor(locale).categories;
      expect(CATEGORY_ICONS.filter((i) => !t.icons[i])).toEqual([]);
      expect(CATEGORY_COLORS.filter((c) => !t.colors[c])).toEqual([]);
    }
  });
});
