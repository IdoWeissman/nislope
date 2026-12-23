import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Locale } from '../i18n/locale.js';

/** Google Play's language tags. Play still uses the old code for Hebrew. */
const STORE_TAG: Record<Locale, string> = { en: 'en-US', he: 'iw-IL' };

const cache = new Map<string, Promise<string | null>>();

function section(text: string, tag: string): string | undefined {
  return new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i').exec(text)?.[1];
}

/**
 * One change per line in the reader's language, without the store's language tags or bullet marks.
 * Releases without notes in that language give the English ones.
 */
export function parseReleaseNotes(text: string, locale: Locale): string[] {
  const notes = section(text, STORE_TAG[locale]) ?? section(text, STORE_TAG.en) ?? '';
  return notes
    .split('\n')
    .map((line) => line.trim().replace(/^[•*-]\s*/, ''))
    .filter((line) => line !== '');
}

export async function releaseNotes(
  dir: string,
  version: string,
  locale: Locale,
): Promise<string[]> {
  const key = join(dir, `${version}.txt`);
  let file = cache.get(key);
  if (!file) {
    file = readFile(key, 'utf8').catch(() => null);
    cache.set(key, file);
  }
  const text = await file;
  return text === null ? [] : parseReleaseNotes(text, locale);
}

const byVersion = new Intl.Collator('en', { numeric: true }).compare;

/** The notes of the first release after `version` that has any (see `whatsNewAfter` in the schema). */
export async function releaseNotesAfter(
  dir: string,
  version: string,
  locale: Locale,
): Promise<string[]> {
  if (!/^\d+\.\d+\.\d+$/.test(version)) return [];
  const files = await readdir(dir).catch(() => []);
  const next = files
    .flatMap((file) => /^(\d+\.\d+\.\d+)\.txt$/.exec(file)?.[1] ?? [])
    .filter((release) => byVersion(release, version) > 0)
    .sort(byVersion)[0];
  return next ? releaseNotes(dir, next, locale) : [];
}
