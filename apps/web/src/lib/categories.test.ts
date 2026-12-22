import { describe, expect, it } from 'vitest';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  categoryChoices,
  categoryLook,
  firstFew,
  followCategory,
  nextColor,
  sameLook,
  suggestIcon,
  takenName,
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

  it('follows a renamed category, and to what the caller asks for when it is deleted', () => {
    const renamed = [{ ...own[0]!, name: 'Scuba' }];
    expect(followCategory('Diving', own, renamed, 'Other')).toBe('Scuba');
    expect(followCategory('Diving', own, [], 'Other')).toBe('Other');
    expect(followCategory('Diving', own, [], '')).toBe('');
    expect(followCategory('Food', own, [], 'Other')).toBe('Food');
    expect(followCategory('', own, [], 'Other')).toBe('');
  });

  it('starts a new one with the colour used least, the usual five’s counted too', () => {
    const added: TripCategory[] = [];
    for (let i = 0; i < 4; i++)
      added.push({ id: String(i), name: `n${i}`, icon: 'TAG', color: nextColor(added) });
    expect(added.map((c) => c.color)).toEqual(['PLUM', 'OLIVE', 'BROWN', 'PLUM']);
  });

  it.each([
    ['Groceries', 'GROCERIES'],
    ['Ferry to Capri', 'BOAT'],
    ['Bus tickets', 'BUS'],
    ['Business', null],
    ['Barcelona', null],
    ['Scuba diving', 'BEACH'],
    ['Museum tickets', 'MUSEUM'],
    ['Washington', null],
    ['סופר-פארם', 'HEALTH'],
    ['חופשה', null],
    ['Dry cleaning', 'LAUNDRY'],
    ['Scooter rental', 'CAR'],
    ['Tuk tuk', 'CAR'],
    ['Bike rental', null],
    ['Gelato', 'FOOD'],
    ['Bakery', 'FOOD'],
    ['Spa day', 'HEALTH'],
    ['Spanish class', null],
    ['Nightclub', 'MUSIC'],
    ['טוק טוק', 'CAR'],
    ['ג׳לטו', 'FOOD'],
    ['כביסה', 'LAUNDRY'],
    ['מזכרות', 'GIFT'],
    ['בית קפה', 'COFFEE'],
    ['', null],
  ])('suggests an icon for “%s”: %s', (name, icon) => {
    expect(suggestIcon(name)).toBe(icon);
  });

  it('says which category has the same icon and colour', () => {
    expect(sameLook({ icon: 'CAR', color: 'CYAN' }, own)).toBe('Transport');
    expect(sameLook({ icon: 'BEACH', color: 'PLUM' }, own)).toBe('Diving');
    expect(sameLook({ icon: 'BEACH', color: 'PLUM' }, own, 'c1')).toBeNull();
    expect(sameLook({ icon: 'CAR', color: 'PLUM' }, own)).toBeNull();
  });

  it('says what a name clashes with, whatever its case, spacing or language', () => {
    expect(takenName(' food ', own)).toEqual({ name: 'Food', usual: true });
    expect(takenName('אוכל', own)).toEqual({ name: 'אוכל', usual: true });
    expect(takenName('settlement', own)?.usual).toBe(true);
    expect(takenName('DIVING', own)).toEqual({ name: 'Diving', usual: false });
    expect(takenName('diving', own, 'c1')).toBeNull();
    expect(takenName('Taxis', own)).toBeNull();
    expect(takenName(' ', own)).toBeNull();
  });

  it('folds a long list, keeps the chosen one and never hides just one', () => {
    const list = [1, 2, 3, 4, 5];
    expect(firstFew(list, 4, () => false)).toEqual({ first: list, more: 0 });
    expect(firstFew(list, 3, () => false)).toEqual({ first: [1, 2, 3], more: 2 });
    expect(firstFew(list, 3, (n) => n === 5)).toEqual({ first: list, more: 0 });
    expect(firstFew(list, 2, (n) => n === 5)).toEqual({ first: [1, 2, 5], more: 2 });
  });

  it('names every icon and colour in both languages, and never offers Other’s or the payment icon', () => {
    expect(CATEGORY_ICONS).not.toContain('PAYMENT');
    expect(CATEGORY_ICONS).not.toContain('MORE');
    for (const locale of ['en', 'he'] as const) {
      const t = messagesFor(locale).categories;
      expect(CATEGORY_ICONS.filter((i) => !t.icons[i])).toEqual([]);
      expect(CATEGORY_COLORS.filter((c) => !t.colors[c])).toEqual([]);
    }
  });
});
