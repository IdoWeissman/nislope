/** The category an expense falls back to (none given, or its trip category was deleted). */
export const OTHER_CATEGORY = 'Other';
export const MAX_CATEGORY_NAME = 30;
/** Enough for any trip, and few enough that the picker stays a list you can read. */
export const MAX_TRIP_CATEGORIES = 30;

/**
 * Names a trip category can't take: the usual categories and recorded payments, as stored and as
 * the apps show them in each language, so two choices never read the same.
 */
const TAKEN = new Set(
  [
    ...['Food', 'Stay', 'Transport', 'Activities', 'Other', 'Settlement', 'Payments'],
    ...['אוכל', 'לינה', 'תחבורה', 'פעילויות', 'אחר', 'תשלומים'],
  ].map(categoryKey),
);

/** A name folded for comparing, so "Gifts" and " gifts" are the same category. */
export function categoryKey(name: string) {
  return name.trim().normalize('NFC').toLowerCase();
}

export const USUAL_CATEGORIES = ['Food', 'Stay', 'Transport', 'Activities', OTHER_CATEGORY];

/**
 * The category an expense is saved under: the usual or trip category (`own`) with that name when
 * only its case or spacing differs ("groceries" from an AI assistant), else the name as given.
 */
export function savedCategory(typed: string | null | undefined, own: readonly { name: string }[]) {
  const name = typed?.trim();
  if (!name) return OTHER_CATEGORY;
  const key = categoryKey(cleanCategoryName(name));
  return (
    [...USUAL_CATEGORIES, ...own.map((c) => c.name)].find((c) => categoryKey(c) === key) ?? name
  );
}

export const isUsualCategory = (name: string) => TAKEN.has(categoryKey(name));

/** A typed name as it's stored: trimmed, with single spaces. */
export const cleanCategoryName = (name: string) => name.trim().replace(/\s+/g, ' ');
