import { describe, expect, it } from 'vitest';
import { phoneZone, tripDays, zoneName } from './zones';

describe('zones', () => {
  it('names a zone, or falls back to its id', () => {
    expect(zoneName('Europe/Lisbon')).toMatch(/European|Lisbon/);
    expect(zoneName('Not/AZone')).toBe('Not/AZone');
  });

  it("knows the phone's own zone", () => {
    expect(phoneZone()).toMatch(/\w/);
  });

  it('counts both the first and last day', () => {
    expect(tripDays('2026-12-01', '2026-12-01')).toBe(1);
    expect(tripDays('2026-12-30', '2027-01-02')).toBe(4);
  });
});
