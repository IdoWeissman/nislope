import { formatMoney } from './format';

export type Role = 'OWNER' | 'EDITOR' | 'VIEWER';

export const ROLE_LABEL: Record<Role, string> = {
  OWNER: 'Owner',
  EDITOR: 'Editor',
  VIEWER: 'Viewer',
};

/** The roles an owner can give or invite with (there is one owner). */
export const ROLE_OPTIONS = [
  { value: 'EDITOR', label: ROLE_LABEL.EDITOR },
  { value: 'VIEWER', label: ROLE_LABEL.VIEWER },
];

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
    return {
      kind: 'settleFirst',
      note: `${balanceCents < 0 ? 'Owes' : 'Is owed'} ${amount} · settle first`,
    };
  }
  return { kind: isSelf ? 'leave' : 'remove' };
}
