import { describe, expect, it } from 'vitest';
import { mapStops, type MapPlace } from './mapStops';

const at = (id: string): MapPlace => ({ id, googlePlaceId: `g-${id}`, lat: 38.7, lng: -9.1 });

describe('mapStops', () => {
  it('numbers the day in agenda order, booked events included, and keeps the stay and ideas apart', () => {
    const { stops, sections, offMap } = mapStops({
      dayLabel: 'Day 2 · Mon, Nov 30',
      stay: { id: 's1', title: 'Hotel Lisboa', place: at('hotel') },
      agenda: [
        { kind: 'CHECK_IN', time: '15:00', title: 'Hotel Lisboa', booking: null },
        {
          kind: 'ACTIVITY',
          time: '09:00',
          title: 'Tram 28',
          activity: { id: 'a1', place: at('tram') },
        },
        {
          kind: 'BOOKING',
          time: '10:30',
          title: 'Flight to Porto',
          booking: { id: 'f1', type: 'FLIGHT', place: null },
        },
        {
          kind: 'BOOKING',
          time: '20:00',
          title: 'Fado show',
          booking: { id: 'b1', type: 'EVENT', place: at('fado') },
        },
        { kind: 'ACTIVITY', time: null, title: 'Somewhere', activity: { id: 'a2', place: null } },
        {
          kind: 'ACTIVITY',
          time: '21:30',
          title: 'Dinner',
          activity: { id: 'a3', place: null, booking: { place: at('rest') } },
          booking: { id: 'r1', type: 'DINING' },
        },
      ],
      ideas: [
        { id: 'i1', title: 'Belém tower', place: at('belem') },
        { id: 'i2', title: 'No place yet', place: null },
      ],
    });

    expect(sections.map((s) => s.label)).toEqual([
      'Where you’re staying',
      'Day 2 · Mon, Nov 30',
      'Ideas without a day',
    ]);
    expect(stops.map((s) => [s.mark, s.title, s.code ?? ''])).toEqual([
      ['STAY', 'Hotel Lisboa', ''],
      ['1', 'Tram 28', ''],
      ['2', 'Fado show', 'SHOW'],
      ['3', 'Dinner', 'FOOD'],
      ['IDEA', 'Belém tower', ''],
    ]);
    expect(stops.find((s) => s.title === 'Dinner')?.place.id).toBe('rest');
    expect(offMap).toBe(2);
  });

  it('is empty when nothing has a place', () => {
    const r = mapStops({ dayLabel: 'Day 1', stay: null, agenda: [], ideas: [] });
    expect(r.stops).toEqual([]);
    expect(r.sections).toEqual([]);
  });
});
