import { describe, expect, it } from 'vitest';
import { holdInvite, takeInvite } from './invite';

describe('held invite', () => {
  it('is taken once', () => {
    expect(takeInvite()).toBeNull();
    holdInvite('abc');
    expect(takeInvite()).toBe('abc');
    expect(takeInvite()).toBeNull();
  });

  it('keeps the latest link', () => {
    holdInvite('first');
    holdInvite('second');
    expect(takeInvite()).toBe('second');
  });
});
