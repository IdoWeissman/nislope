import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { formatMoney } from './format';

export type Role = 'OWNER' | 'EDITOR' | 'VIEWER';

/** The roles an owner can give or invite with (there is one owner), in the app's language. */
export function roleOptions() {
  const roles = messagesFor().members.roles;
  return [
    { value: 'EDITOR', label: roles.EDITOR },
    { value: 'VIEWER', label: roles.VIEWER },
  ];
}

export type MemberAction =
  { kind: 'none' } | { kind: 'remove' | 'leave' } | { kind: 'settleFirst'; note: string };

/**
 * What a member row offers (rules §2 · 06): owners remove others, everyone but the owner can
 * leave, and an unsettled balance (in whole cents) blocks both, saying why instead.
 */
export function memberAction({
  role,
  isSelf,
  viewerIsOwner,
  balanceCents,
  currency,
}: {
  role: Role;
  isSelf: boolean;
  viewerIsOwner: boolean;
  balanceCents: number;
  currency: string;
}): MemberAction {
  const allowed = isSelf ? role !== 'OWNER' : viewerIsOwner;
  if (!allowed) return { kind: 'none' };
  if (balanceCents !== 0) {
    const amount = formatMoney(Math.abs(balanceCents) / 100, currency);
    const t = messagesFor().members;
    return { kind: 'settleFirst', note: balanceCents < 0 ? t.owes(amount) : t.isOwed(amount) };
  }
  return { kind: isSelf ? 'leave' : 'remove' };
}
