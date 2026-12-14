import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const cache = new Map<string, Promise<string[]>>();

/** One change per line, without the store's language tags or bullet marks. */
export function parseReleaseNotes(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !/^<\/?[a-z-]+>$/i.test(line))
    .map((line) => line.replace(/^[•*-]\s*/, ''));
}

export function releaseNotes(dir: string, version: string): Promise<string[]> {
  const key = join(dir, `${version}.txt`);
  let notes = cache.get(key);
  if (!notes) {
    notes = readFile(key, 'utf8').then(parseReleaseNotes, () => []);
    cache.set(key, notes);
  }
  return notes;
}
