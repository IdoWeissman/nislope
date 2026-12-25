import { expect, it } from 'vitest';
import { legEnds } from './legEnds';

const place = (lat: number) => ({ lat, lng: 0 });
const stop = (over: object) => ({
  start: '10:00',
  end: '11:00',
  travel: {},
  activity: {},
  ...over,
});
const [stay, a, b] = [place(1), place(2), place(3)];

it('starts at the stay, then at the stop before', () => {
  const ends = legEnds([stop({ activity: { place: a } }), stop({ activity: { place: b } })], stay);
  expect(ends).toEqual({ from: [stay, a], last: b });
});

it('knows no start after a stop without a place', () => {
  expect(legEnds([stop({}), stop({ activity: { place: b } })], stay)).toEqual({
    from: [stay, null],
    last: b,
  });
});

it('passes over a plan its part of the day has no room for', () => {
  const noRoom = stop({
    start: '12:00',
    end: '12:00',
    travel: null,
    activity: { place: a, partOfDay: 'MORNING' },
  });
  expect(legEnds([noRoom, stop({ activity: { place: b } })], stay).from).toEqual([stay, stay]);
});
