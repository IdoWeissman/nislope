/** The languages Nislope speaks. Matches the web and app catalogs (apps/web/src/lib/i18n). */
export type Locale = 'en' | 'he';

/**
 * The language of a request: the web and the app send their own language in Accept-Language
 * ("he" or "en"); anything else (AI assistants, curl) gets English.
 */
export function localeFromHeader(header: string | string[] | null | undefined): Locale {
  const value = Array.isArray(header) ? header[0] : header;
  return /^\s*he\b/i.test(value ?? '') ? 'he' : 'en';
}

/** The language saved on an account, for what's sent outside a request (emails). */
export const localeOfUser = (language: 'EN' | 'HE' | null | undefined): Locale =>
  language === 'HE' ? 'he' : 'en';

/** An account's saved language, or the request's when the account follows the device. */
export const accountLocale = (
  language: 'EN' | 'HE' | null | undefined,
  fallback: Locale,
): Locale => (language ? localeOfUser(language) : fallback);

/** Intl locale tag for dates in a language. */
export const intlTag = (locale: Locale) => (locale === 'he' ? 'he-IL' : 'en-US');

/** A Hebrew prefix letter joined to a word: "בליסבון", but "ב-Lisbon" (with a maqaf). */
export const prefixed = (letter: string, word: string) =>
  /^[\u0590-\u05FF]/.test(word) ? `${letter}${word}` : `${letter}-${word}`;
