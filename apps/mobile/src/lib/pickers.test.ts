import { describe, expect, it } from 'vitest';
import { foundLabel } from './drafts';
import { dateOptions, timeOptions } from './pickers';
import type { BookingDraft } from './shared';

describe('timeOptions', () => {
  it('lists 15-minute steps after the empty choice', () => {
    const t = timeOptions('');
    expect(t[0]).toEqual({ value: '', label: 'Any time' });
    expect(t).toHaveLength(97);
    expect(t[1]!.value).toBe('00:00');
    expect(t.at(-1)!.value).toBe('23:45');
  });

  it('keeps a time read from a file in its place', () => {
    const values = timeOptions('06:10', 'No time').map((o) => o.value);
    expect(values[0]).toBe('');
    expect(values.slice(values.indexOf('06:00'), values.indexOf('06:15') + 1)).toEqual([
      '06:00',
      '06:10',
      '06:15',
    ]);
  });
});

describe('dateOptions', () => {
  it('spans a month either side of the trip, with the trip days numbered', () => {
    const d = dateOptions('2026-11-29', '2026-12-04', '');
    expect(d[0]!.value).toBe('2026-10-30');
    expect(d.at(-1)!.value).toBe('2027-01-03');
    expect(d.find((o) => o.value === '2026-11-29')!.label).toBe('Sun, Nov 29 · Day 1');
    expect(d.find((o) => o.value === '2026-11-28')!.label).toBe('Sat, Nov 28');
  });

  it('keeps a date outside the range, and offers "not set" when asked', () => {
    const d = dateOptions('2026-11-29', '2026-12-04', '2026-06-01', 'Not set');
    expect(d[0]).toEqual({ value: '', label: 'Not set' });
    expect(d[1]!.value).toBe('2026-06-01');
  });
});

describe('foundLabel', () => {
  const draft = (type: BookingDraft['type'], travellers?: number) =>
    ({ type, title: 'x', segments: [], travellers }) as unknown as BookingDraft;

  it('counts what was found by type', () => {
    expect(foundLabel([draft('FLIGHT', 4), draft('FLIGHT', 4)], 'PDF')).toBe(
      'Found 2 flights · 4 people',
    );
    expect(foundLabel([draft('STAY')], 'EMAIL')).toBe('Found 1 stay');
  });

  it('says what to do when nothing was read', () => {
    expect(foundLabel([], 'IMAGE')).toBe('Saved as a photo. Add the details.');
    expect(foundLabel([], 'PDF')).toBe('No booking found. Add the details.');
  });
});
