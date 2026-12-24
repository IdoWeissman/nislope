import { describe, expect, it } from 'vitest';
import {
  activityDirections,
  activityInput,
  checkActivity,
  durationsWith,
  isWebLink,
  linkText,
  firstFreeSlot,
  nextFreeTime,
  type ActivityValues,
} from './activityForm';

const values = (v: Partial<ActivityValues> = {}): ActivityValues => ({
  title: 'Museum',
  dayId: 'd1',
  when: '',
  durationMinutes: null,
  cost: '',
  location: '',
  notes: '',
  link: '',
  ...v,
});

describe('checkActivity', () => {
  it('accepts a bare title and every filled field', () => {
    expect(checkActivity(values())).toEqual({});
    expect(checkActivity(values({ cost: '12,50', link: 'museum.pt/tickets' }))).toEqual({});
    expect(checkActivity(values({ cost: '0' }))).toEqual({});
  });

  it('names each field that needs a look', () => {
    expect(checkActivity(values({ title: ' ', cost: 'about 20', link: 'ask Dana' }))).toEqual({
      title: 'needsTitle',
      cost: 'badCost',
      link: 'badLink',
    });
  });

  it('refuses links that are not web pages', () => {
    for (const bad of ['javascript:alert(1)', 'mailto:a@b.co', 'localhost', 'a b.com'])
      expect(isWebLink(bad), bad).toBe(false);
    for (const bad of ['a..b', '.....com', 'dana@mail.com'])
      expect(isWebLink(bad), bad).toBe(false);
    for (const good of ['https://a.co', 'a.co:8080/x', 'www.a.co'])
      expect(isWebLink(good)).toBe(true);
  });
});

it('sends empty fields as cleared', () => {
  expect(activityInput(values({ title: ' Museum ', cost: '12,5' }))).toEqual({
    title: 'Museum',
    dayId: 'd1',
    startTime: null,
    partOfDay: null,
    durationMinutes: null,
    costPerPerson: '12.5',
    description: null,
    link: null,
  });
});

it('sends a part of the day in place of a time', () => {
  expect(activityInput(values({ when: 'EVENING' }))).toMatchObject({
    startTime: null,
    partOfDay: 'EVENING',
  });
  expect(activityInput(values({ when: '20:00' }))).toMatchObject({
    startTime: '20:00',
    partOfDay: null,
  });
});

describe('nextFreeTime', () => {
  it('opens after the last timed thing, in quarter hours', () => {
    expect(nextFreeTime([{ start: '10:00', minutes: 90 }, { start: '09:00' }], null)).toBe('11:30');
    expect(nextFreeTime([{ start: '10:00', end: '12:50' }], null)).toBe('13:00');
  });
  it('opens at 09:00 on an empty day, from now on today, and never past 22:00', () => {
    expect(nextFreeTime([{ start: null }], null)).toBe('09:00');
    expect(nextFreeTime([{ start: '10:00' }], '15:05')).toBe('15:15');
    expect(nextFreeTime([{ start: '22:30', end: '01:00' }], null)).toBe('22:00');
  });
});

describe('firstFreeSlot', () => {
  const full = [
    { start: '12:00', minutes: 180 },
    { start: '15:00', minutes: 180 },
  ];
  it('goes on from the full part of the day', () => {
    expect(firstFreeSlot(full, { from: '12:00', minutes: 90 }, null)).toBe('18:00');
    expect(firstFreeSlot(full.slice(0, 1), { from: '12:00', minutes: 90 }, null)).toBe('15:00');
  });
  it('skips a gap that is too short', () => {
    const gap = [
      { start: '12:00', minutes: 60 },
      { start: '13:30', minutes: 240 },
    ];
    expect(firstFreeSlot(gap, { from: '12:00', minutes: 60 }, null)).toBe('17:30');
    expect(firstFreeSlot(gap, { from: '12:00', minutes: 30 }, null)).toBe('13:00');
  });
  it('looks earlier when the rest of the day is full, but never before now', () => {
    const late = [{ start: '18:00', end: '01:00' }];
    expect(firstFreeSlot(late, { from: '18:00', minutes: 60 }, null)).toBe('08:00');
    expect(firstFreeSlot(late, { from: '18:00', minutes: 60 }, '16:20')).toBe('16:30');
    expect(firstFreeSlot(late, { from: '18:00', minutes: 60 }, '17:30')).toBeNull();
  });
});

it('keeps an unusual length in the list', () => {
  expect(durationsWith(100)).toContain(100);
  expect(durationsWith(60).filter((m) => m === 60)).toHaveLength(1);
});

it('points directions at the real place, else at the typed location', () => {
  expect(activityDirections({ location: 'Sintra', place: { lat: 1.5, lng: -9 } })).toContain(
    '1.5%2C-9',
  );
  expect(activityDirections({ location: 'Sintra' })).toContain('destination=Sintra');
  expect(activityDirections({ location: ' ' })).toBeNull();
});

it('shows a link the way people read it', () => {
  expect(linkText('https://www.museum.pt/')).toBe('museum.pt');
});
