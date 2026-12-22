import { describe, expect, it } from 'vitest';
import { asksWho, nameList, notAnswered, withAnswer } from './joining';

const ido = { id: 'ido', name: 'Ido' };
const maya = { id: 'maya', name: 'Maya' };
const noa = { id: 'noa', name: 'Noa' };
const plan = { joining: [maya], notJoining: [ido], viewerJoining: false };

describe('who is joining', () => {
  it('asks on a group trip, but not about where the group sleeps', () => {
    expect(asksWho({ booking: null }, 2)).toBe(true);
    expect(asksWho({ booking: { type: 'EVENT' } }, 2)).toBe(true);
    expect(asksWho({ booking: { type: 'STAY' } }, 2)).toBe(false);
    expect(asksWho({ booking: null }, 1)).toBe(false);
  });

  it('moves the viewer between in, out and no answer, never listing them twice', () => {
    expect(withAnswer(plan, ido, true)).toEqual({
      joining: [maya, ido],
      notJoining: [],
      viewerJoining: true,
    });
    expect(withAnswer(plan, ido, false)).toEqual(plan);
    expect(withAnswer(plan, ido, null)).toEqual({
      joining: [maya],
      notJoining: [],
      viewerJoining: null,
    });
  });

  it('lists who has not said, and puts the viewer first by name', () => {
    expect(
      notAnswered(
        plan,
        [ido, maya, noa].map((user) => ({ user })),
      ),
    ).toEqual([noa]);
    expect(nameList([maya, ido, noa], 'ido', 'You')).toBe('You, Maya, Noa');
    expect(nameList([maya, noa], 'ido', 'You')).toBe('Maya, Noa');
  });
});
