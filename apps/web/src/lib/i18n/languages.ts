import type { Locale } from './locale';

/** Each language in its own name, so it can be found whatever the app is showing. */
export const LANGUAGE_NAMES: Record<Locale, string> = { en: 'English', he: 'עברית' };
export const LANGUAGES = Object.keys(LANGUAGE_NAMES) as Locale[];
