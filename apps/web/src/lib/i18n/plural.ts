import type { Locale } from './locale';

/**
 * Picks the form for a count. English has one/other; Hebrew also has a "two" form (יומיים,
 * שבועיים) that falls back to `other` when left out.
 */
export function plural(
  locale: Locale,
  n: number,
  forms: { one: string; two?: string; other: string },
): string {
  if (n === 1) return forms.one;
  if (locale === 'he' && n === 2 && forms.two) return forms.two;
  return forms.other;
}
