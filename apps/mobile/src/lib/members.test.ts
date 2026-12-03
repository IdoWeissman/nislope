import { describe, expect, it } from 'vitest';
import { memberAction } from './members';

const base = { currency: 'EUR', balanceCents: 0 };

describe('memberAction', () => {
  it('lets the owner remove others but not leave', () => {
    expect(memberAction({ ...base, role: 'EDITOR', isSelf: false, viewerIsOwner: true }).kind).toBe(
      'remove',
    );
    expect(memberAction({ ...base, role: 'OWNER', isSelf: true, viewerIsOwner: true }).kind).toBe(
      'none',
    );
  });

  it('lets others leave but not remove anyone', () => {
    expect(memberAction({ ...base, role: 'VIEWER', isSelf: true, viewerIsOwner: false }).kind).toBe(
      'leave',
    );
    expect(
      memberAction({ ...base, role: 'EDITOR', isSelf: false, viewerIsOwner: false }).kind,
    ).toBe('none');
  });

  it('says to settle first when there is a balance', () => {
    expect(
      memberAction({
        role: 'EDITOR',
        isSelf: false,
        viewerIsOwner: true,
        balanceCents: -9629,
        currency: 'EUR',
      }),
    ).toEqual({ kind: 'settleFirst', note: 'Owes €96.29 · settle first' });
    expect(
      memberAction({
        role: 'VIEWER',
        isSelf: true,
        viewerIsOwner: false,
        balanceCents: 1250,
        currency: 'EUR',
      }),
    ).toEqual({ kind: 'settleFirst', note: 'Is owed €12.50 · settle first' });
  });
});
