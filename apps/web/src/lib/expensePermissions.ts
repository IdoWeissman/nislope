import { messagesFor } from './i18n/messages';

/**
 * Who may delete, edit or switch an expense, as the API decides it (rules §2 · 05). Shared with
 * the app, so the buttons the two show always match.
 */
export interface GuardedExpense {
  personal?: boolean | null;
  isSettlement: boolean;
  paidBy: { id: string };
}

export interface ExpenseViewer {
  viewerId: string;
  canEdit: boolean;
  isOwner: boolean;
}

/** A personal expense is only ever its payer's; a shared one an editor's who paid, or the owner's. */
export function canDeleteExpense(e: GuardedExpense, v: ExpenseViewer): boolean {
  return e.personal
    ? e.paidBy.id === v.viewerId
    : v.canEdit && (v.isOwner || e.paidBy.id === v.viewerId);
}

/** A recorded payment is deleted and recorded again rather than edited. */
export function canChangeExpense(e: GuardedExpense, v: ExpenseViewer): boolean {
  return canDeleteExpense(e, v) && !e.isSettlement;
}

/**
 * Why an edited expense can't switch between Shared and Personal, or null when it can: only its
 * payer may switch it, and only an editor may share it.
 */
export function switchLockReason(
  e: Omit<GuardedExpense, 'isSettlement'>,
  v: Omit<ExpenseViewer, 'isOwner'> & { payerName: (userId: string) => string | undefined },
): string | null {
  if (e.paidBy.id !== v.viewerId) return messagesFor().expenses.onlyPayer(v.payerName(e.paidBy.id));
  if (e.personal && !v.canEdit) return messagesFor().expenses.onlyEditors;
  return null;
}
