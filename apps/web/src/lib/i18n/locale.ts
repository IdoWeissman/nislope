/**
 * The app language, shared by the web and phone app (rules §1.8). Plain TypeScript with no React or
 * browser APIs, so both apps import it; each app keeps its own hook and storage around it.
 */

export type Locale = 'en' | 'he';

/** The Settings choice, as the API stores it: null follows the device or browser. */
export type LanguageSetting = 'EN' | 'HE' | null;

let current: Locale = 'en';
const listeners = new Set<() => void>();

export const getLocale = (): Locale => current;

export function setLocale(next: Locale) {
  if (next === current) return;
  current = next;
  listeners.forEach((listener) => listener());
}

/** Calls `listener` whenever the language changes; returns the unsubscribe. */
export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Hebrew reads right to left. */
export const isRtl = (locale: Locale = current) => locale === 'he';

/** The BCP 47 tag `Intl` formats dates and numbers with. */
export const intlLocale = (locale: Locale = current) => (locale === 'he' ? 'he-IL' : 'en-US');

/** The app language for a device or browser language tag such as "he-IL" ("iw" is old Hebrew). */
export function localeFromTag(tag: string | null | undefined): Locale {
  const lang = tag?.toLowerCase().split(/[-_]/)[0];
  return lang === 'he' || lang === 'iw' ? 'he' : 'en';
}

/** The language to show: the Settings choice, else the first device language. */
export function resolveLocale(setting: LanguageSetting | undefined, deviceTags: readonly string[]) {
  if (setting === 'HE') return 'he';
  if (setting === 'EN') return 'en';
  return localeFromTag(deviceTags[0]);
}
