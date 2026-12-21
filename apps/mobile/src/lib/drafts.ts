import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { BOOKING_TYPES, type BookingDraft } from './shared';

/** What the importer found, in words: "Found 2 flights · 4 people" (the web's wording). */
export function foundLabel(drafts: BookingDraft[], kind: string): string {
  const t = messagesFor().bookings.add;
  if (drafts.length === 0) return kind === 'IMAGE' ? t.app.savedAsPhoto : t.app.noneFound;
  const counts = new Map<string, number>();
  for (const d of drafts) counts.set(d.type, (counts.get(d.type) ?? 0) + 1);
  const parts = [...counts].map(([type, n]) =>
    t.typeCount(n, BOOKING_TYPES[type as BookingDraft['type']].label),
  );
  return t.found(parts, drafts[0]?.travellers);
}
