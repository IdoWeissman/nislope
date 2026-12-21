import { intlLocale } from '../../../web/src/lib/i18n/locale';
/**
 * Time zones for a new trip, as the web's TripForm reads them: a picked place knows its zone,
 * free text falls back to the phone's own.
 */

/** "Western European Time" for Europe/Lisbon (the zone's id where the phone can't name it). */
export function zoneName(timeZone: string): string {
  try {
    const part = new Intl.DateTimeFormat(intlLocale(), { timeZone, timeZoneName: 'longGeneric' })
      .formatToParts(new Date())
      .find((p) => p.type === 'timeZoneName');
    return part?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

/** The phone's own zone: the best guess when the destination is free text. */
export function phoneZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Whole days from `start` to `end` ("YYYY-MM-DD"), counting both: a trip's length. */
export function tripDays(start: string, end: string): number {
  return (
    Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1
  );
}
