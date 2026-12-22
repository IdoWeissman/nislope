import type { CategoryColor, CategoryIcon } from '../gql/graphql';
import { CATEGORY_ICON_PATHS } from './categoryIcons';

/**
 * Expense categories (rules §2 · 05 · Categories), shared with the phone app through
 * apps/mobile/src/lib/shared.ts: the usual five with their fixed look, and how a category's icon
 * and colour are found. An expense holds its category as a name.
 */

/** The usual categories, on every trip, in the order the forms offer them. */
export const USUAL_CATEGORIES = ['Food', 'Stay', 'Transport', 'Activities', 'Other'] as const;

export const MAX_CATEGORY_NAME = 30;

export interface CategoryLook {
  icon: CategoryIcon;
  color: CategoryColor;
}

/** One the trip added (`Trip.categories`). */
export interface TripCategory extends CategoryLook {
  id: string;
  name: string;
}

const USUAL_LOOK: Record<string, CategoryLook> = {
  Food: { icon: 'FOOD', color: 'ORANGE' },
  Stay: { icon: 'BED', color: 'INDIGO' },
  Transport: { icon: 'CAR', color: 'CYAN' },
  Activities: { icon: 'TICKET', color: 'PINK' },
  Other: { icon: 'MORE', color: 'SLATE' },
};

/** A category nobody gave a look, such as one an AI assistant typed. */
const PLAIN_LOOK: CategoryLook = { icon: 'TAG', color: 'SLATE' };

/** The icons a trip category can have, in the picker's order. */
export const CATEGORY_ICONS = Object.keys(CATEGORY_ICON_PATHS).filter(
  (i): i is CategoryIcon => i !== 'PAYMENT',
);
export const CATEGORY_COLORS: readonly CategoryColor[] = [
  'ORANGE',
  'PINK',
  'PLUM',
  'INDIGO',
  'CYAN',
  'OLIVE',
  'BROWN',
  'SLATE',
];

/** The icon and colour of an expense's category on a trip that added `own`. */
export function categoryLook(category: string, own: readonly TripCategory[]): CategoryLook {
  // hasOwn: a category can have any name, "constructor" too.
  const usual = Object.hasOwn(USUAL_LOOK, category) ? USUAL_LOOK[category] : undefined;
  return usual ?? own.find((c) => c.name === category) ?? PLAIN_LOOK;
}

/**
 * What the category field offers: the usual ones, then the trip's own by name, "Other" last. The
 * expense's `current` category stays choosable even when it is neither.
 */
export function categoryChoices(own: readonly TripCategory[], current: string): string[] {
  const names = [
    ...USUAL_CATEGORIES.filter((c) => c !== 'Other'),
    ...own.map((c) => c.name),
    'Other',
  ];
  return names.includes(current) ? names : [...names, current];
}

/**
 * A list filtered by one of the trip's own categories follows it when anyone renames it, and to
 * Other when it is deleted, as its expenses do. `before` and `after` are `Trip.categories`.
 */
export function followCategory(
  category: string,
  before: readonly TripCategory[],
  after: readonly TripCategory[],
): string {
  const was = before.find((c) => c.name === category);
  if (!was) return category;
  return after.find((c) => c.id === was.id)?.name ?? 'Other';
}

/** A new category starts with a colour the trip's own don't use yet, so they stay easy to tell apart. */
export function nextColor(own: readonly TripCategory[]): CategoryColor {
  return (
    (['PLUM', 'OLIVE', 'BROWN'] as const).find((c) => !own.some((o) => o.color === c)) ?? 'PLUM'
  );
}
