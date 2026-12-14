import { describe, expect, it } from 'vitest';
import { canChangeExpense, canDeleteExpense, switchLockReason } from './expensePermissions';

const me = 'u1';
const noa = 'u2';
const editor = { viewerId: me, canEdit: true, isOwner: false };
const viewer = { viewerId: me, canEdit: false, isOwner: false };
const owner = { viewerId: me, canEdit: true, isOwner: true };
const shared = (payer: string, isSettlement = false) => ({
  personal: false,
  isSettlement,
  paidBy: { id: payer },
});
const personal = (payer: string) => ({
  personal: true,
  isSettlement: false,
  paidBy: { id: payer },
});

describe('who may delete or change an expense', () => {
  it('lets an editor change what they paid, and the owner anything shared', () => {
    expect(canDeleteExpense(shared(me), editor)).toBe(true);
    expect(canDeleteExpense(shared(noa), editor)).toBe(false);
    expect(canDeleteExpense(shared(noa), owner)).toBe(true);
    expect(canDeleteExpense(shared(me), viewer)).toBe(false);
  });

  it('keeps a personal expense its payer’s alone, at any role', () => {
    expect(canDeleteExpense(personal(me), viewer)).toBe(true);
    expect(canDeleteExpense(personal(noa), owner)).toBe(false);
    expect(canChangeExpense(personal(me), viewer)).toBe(true);
  });

  it('deletes a recorded payment but never edits it', () => {
    expect(canDeleteExpense(shared(me, true), editor)).toBe(true);
    expect(canChangeExpense(shared(me, true), editor)).toBe(false);
  });
});

describe('switchLockReason', () => {
  const payerName = (id: string) => (id === noa ? 'Noa' : undefined);

  it('lets the payer switch, and an editor share', () => {
    expect(switchLockReason(shared(me), { ...editor, payerName })).toBeNull();
    expect(switchLockReason(personal(me), { ...editor, payerName })).toBeNull();
  });

  it('says who may switch when it is someone else’s', () => {
    expect(switchLockReason(shared(noa), { ...owner, payerName })).toBe(
      'Only Noa, who paid, can make this personal.',
    );
    expect(switchLockReason(shared('gone'), { ...owner, payerName })).toBe(
      'Only the payer, who paid, can make this personal.',
    );
  });

  it('keeps a viewer from sharing their personal expense', () => {
    expect(switchLockReason(personal(me), { ...viewer, payerName })).toBe(
      'Only editors can share an expense.',
    );
  });
});
