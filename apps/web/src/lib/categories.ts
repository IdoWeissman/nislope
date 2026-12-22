import type { CategoryColor, CategoryIcon } from '../gql/graphql';
import { CATEGORY_ICON_PATHS, type CategoryIconName } from './categoryIcons';
import { LANGUAGES } from './i18n/languages';
import { messagesFor } from './i18n/messages';

/**
 * Expense categories (rules §2 · 05 · Categories), shared with the phone app through
 * apps/mobile/src/lib/shared.ts: the usual five with their fixed look, and how a category's icon
 * and colour are found. An expense holds its category as a name.
 */

/** The usual categories, on every trip, in the order the forms offer them. */
export const USUAL_CATEGORIES = ['Food', 'Stay', 'Transport', 'Activities', 'Other'] as const;

export const MAX_CATEGORY_NAME = 30;

export interface CategoryLook {
  icon: CategoryIconName;
  color: CategoryColor;
}

/** One the trip added (`Trip.categories`). */
export interface TripCategory extends CategoryLook {
  id: string;
  name: string;
  icon: CategoryIcon;
  /** The expenses in it this viewer can see; only where it was asked for. */
  expenseCount?: number;
  /** How many of those are the viewer's own personal ones, which only they see. */
  personalCount?: number;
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
  (i): i is CategoryIcon => i !== 'PAYMENT' && i !== 'MORE',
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
 * A list filtered by one of the trip's own categories, or a form that chose it, follows it when
 * anyone renames it. `gone` is what it becomes when the category was deleted. `before` and `after`
 * are `Trip.categories`.
 */
export function followCategory(
  category: string,
  before: readonly TripCategory[],
  after: readonly TripCategory[],
  gone: string,
): string {
  const was = before.find((c) => c.name === category);
  if (!was) return category;
  return after.find((c) => c.id === was.id)?.name ?? gone;
}

/** The order a new category's colour is tried in: the ones the usual five leave free come first. */
const NEW_COLORS: readonly CategoryColor[] = [
  'PLUM',
  'OLIVE',
  'BROWN',
  'PINK',
  'CYAN',
  'INDIGO',
  'ORANGE',
  'SLATE',
];

/** A new category starts with the colour the trip uses least, so they stay easy to tell apart. */
export function nextColor(own: readonly TripCategory[]): CategoryColor {
  const used = [...Object.values(USUAL_LOOK), ...own].map((c) => c.color);
  const uses = (c: CategoryColor) => used.filter((u) => u === c).length;
  return NEW_COLORS.reduce((best, c) => (uses(c) < uses(best) ? c : best));
}

/**
 * Another category with the same icon and colour, a usual one or the trip's own, so the form can
 * say the two will be hard to tell apart. Null when the look is its own.
 */
export function sameLook(
  look: CategoryLook,
  own: readonly TripCategory[],
  except?: string,
): string | null {
  const same = (l: CategoryLook) => l.icon === look.icon && l.color === look.color;
  return (
    USUAL_CATEGORIES.find((c) => same(USUAL_LOOK[c]!)) ??
    own.find((c) => c.id !== except && same(c))?.name ??
    null
  );
}

/** Words that suggest an icon, by how they start; a trailing "$" is the whole word. */
const ICON_WORDS: Partial<Record<CategoryIcon, string>> = {
  HEALTH:
    'health doctor medic pharma insurance spa$ massage wellness ספא$ עיסוי מסאז בריאות רופא תרופ בית-מרקחת ביטוח סופר-פארם',
  COFFEE: 'coffee caf espresso tea$ breakfast קפה תה$ בית-קפה ארוחת-בוקר',
  DRINKS:
    'drink bar$ bars$ beer wine cocktail alcohol pub$ pubs$ nightlife שתי משקאות בר$ ברים$ בירה יין$ אלכוהול',
  GROCERIES: 'grocer supermarket market מכולת סופר שוק$ קניות-לבית',
  SHOPPING: 'shop cloth fashion קניות בגדים אופנה',
  GIFT: 'gift souvenir present מתנ מזכר',
  BED: 'hotel hostel airbnb room camping מלון הוסטל קמפינג',
  CAR: 'car$ cars$ taxi uber scooter moped tuk-tuk tuktuk parking toll רכב מונית מוניות קטנוע טוק-טוק טוקטוק חניה כביש',
  BUS: 'bus$ buses$ coach shuttle אוטובוס שאטל',
  TRAIN: 'train rail metro subway tram רכבת מטרו חשמלית',
  PLANE: 'flight plane airport luggage baggage טיס מטוס שדה-תעופה מזווד',
  BOAT: 'boat ferry cruise sail kayak סירה סירות מעבורת הפלגה שיט קיאק',
  FUEL: 'fuel gas$ petrol diesel דלק תדלוק',
  MUSEUM: 'museum gallery monument temple church castle palace מוזיאון גלריה מקדש כנסי טירה ארמון',
  TICKET: 'ticket event attraction tour$ tours$ show$ shows$ כרטיס אטרקצ אירוע סיור הצג',
  MUSIC: 'music concert festival club nightclub מוזיקה הופע פסטיבל מועדון',
  CAMERA: 'photo camera צילום מצלמה תמונ',
  BEACH:
    'beach pool$ pools$ dive diving snorkel surf swim חוף$ חופים$ ים$ בריכ צליל שנורק גליש שחי',
  MOUNTAIN: 'hik trek mountain ski climb nature park$ parks$ טרק הר$ הרים סקי טיפוס טבע מסלול',
  LAUNDRY: 'laundr wash$ washing$ dry-clean כביס מכבס ניקוי',
  PHONE: 'phone sim$ esim data$ internet wifi roaming טלפון סים$ אינטרנט גלישה-בחול',
  FOOD: 'food meal lunch dinner restaurant snack pizza ice-cream gelato baker pastr אוכל ארוח מסעד חטיף חטיפים פיצה גליד גלטו ג-לטו מאפי',
};

/** The icon a category's name suggests, in English or Hebrew; null when it suggests none. */
export function suggestIcon(name: string): CategoryIcon | null {
  // Joined with "-", so a two-word entry matches two words of the name in a row.
  const words = name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const starts = words.map((_, i) => words.slice(i).join('-'));
  const matches = (entry: string) =>
    entry.endsWith('$')
      ? words.includes(entry.slice(0, -1))
      : starts.some((from) => from.startsWith(entry));
  const found = Object.entries(ICON_WORDS).find(([, list]) => list.split(' ').some(matches));
  return found ? (found[0] as CategoryIcon) : null;
}

/** A name folded as the API compares them (apps/api/src/lib/categories.ts). */
const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').normalize('NFC').toLowerCase();

/**
 * What a typed name clashes with, as it is written there: a usual category (or recorded payments)
 * in any language, or another of the trip's own. Null when it is free.
 */
export function takenName(
  name: string,
  own: readonly TripCategory[],
  except?: string,
): { name: string; usual: boolean } | null {
  const key = nameKey(name);
  if (!key) return null;
  const usual = [
    ...USUAL_CATEGORIES,
    'Settlement',
    ...LANGUAGES.flatMap((l) => Object.values(messagesFor(l).expenses.categories)),
  ].find((n) => nameKey(n) === key);
  if (usual) return { name: usual, usual: true };
  const other = own.find((c) => c.id !== except && nameKey(c.name) === key);
  return other ? { name: other.name, usual: false } : null;
}

/** The first of a long list, and how many more: never "1 more", which takes the row it saves. */
export function firstFew<T>(all: readonly T[], few: number, keep: (item: T) => boolean) {
  const first = all.filter((item, i) => i < few || keep(item));
  return all.length - first.length === 1
    ? { first: [...all], more: 0 }
    : { first, more: all.length - first.length };
}
