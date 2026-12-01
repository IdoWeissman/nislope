import { BOOKING_TYPES, type BookingDraft } from './shared';

/** What the importer found, in words: "Found 2 flights · 4 people" (the web's wording). */
export function foundLabel(drafts: BookingDraft[], kind: string): string {
  if (drafts.length === 0) {
    return kind === 'IMAGE'
      ? 'Saved as a photo. Add the details.'
      : 'No booking found. Add the details.';
  }
  const counts = new Map<string, number>();
  for (const d of drafts) counts.set(d.type, (counts.get(d.type) ?? 0) + 1);
  const parts = [...counts].map(([type, n]) => {
    const label = BOOKING_TYPES[type as BookingDraft['type']].label.toLowerCase();
    return `${n} ${label}${n === 1 ? '' : 's'}`;
  });
  const people = drafts[0]?.travellers;
  return `Found ${parts.join(', ')}${people ? ` · ${people} ${people === 1 ? 'person' : 'people'}` : ''}`;
}
