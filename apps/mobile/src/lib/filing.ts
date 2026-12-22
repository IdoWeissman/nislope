import type { ApolloClient } from '@apollo/client';
import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { graphql } from '../gql';
import type { FilingKnownExpenseFragment } from '../gql/graphql';
import { CATEGORIES, guessCategory, isLikelyDuplicate, sameMoney } from './capture';
import { NewExpenseDocument } from './expenseDocuments';
import type { CapturedPayment, CaptureStore } from './capturedPayments';

/**
 * What filing looks up right before it files: who pays and shares a shared expense (me and
 * everyone), and the expenses I paid or have a share in, to tell a likely duplicate.
 */
export const FilingGroupDocument = graphql(`
  query FilingGroup($tripId: ID!) {
    me {
      id
    }
    trip(id: $tripId) {
      id
      currency
      members {
        user {
          id
        }
      }
      expenses {
        ...FilingKnownExpense
      }
      myExpenses {
        ...FilingKnownExpense
      }
    }
  }

  fragment FilingKnownExpense on Expense {
    id
    description
    amount
    currency
    tripAmount
    spentAt
    isSettlement
    paidBy {
      id
      name
    }
    viewerShare
  }
`);

/** What a captured payment is filed as from a button: a shared or a personal expense. */
export type Filing = 'shared' | 'personal';

/** Who a shared expense is paid by and split equally between. */
export interface FilingGroup {
  payerId: string;
  memberIds: readonly string[];
}

/** The part of Apollo filing uses (a fake in the tests). */
export type FilingClient = Pick<ApolloClient, 'mutate' | 'query'>;

/** What filing did: filed it, or found I seem to have added it already and filed nothing. */
export type FilingOutcome = 'filed' | 'duplicate';

/** Deletes an expense filed from a captured payment (auto-confirm's Undo). */
export const UndoCapturedFilingDocument = graphql(`
  mutation UndoCapturedFiling($id: ID!) {
    deleteExpense(id: $id)
  }
`);

/**
 * Files a captured payment in one tap, the same way from every path (To review's buttons and the
 * confirmation notification's): Personal files a personal expense; Shared one paid by me, split
 * equally between all trip members (`group`, else looked up). Described by the merchant, with the
 * suggested category, on the day it was paid, in the currency it was paid in. Once filed, the
 * payment leaves the phone and the choice becomes the merchant's last one.
 *
 * First it checks for a likely duplicate (an expense I paid or have a share in, same amount, same
 * day) and files nothing when there is one: `duplicate`, so the caller can ask "Looks like you
 * already added this" (Skip / Add anyway, which passes `anyway`). Throws (and keeps the payment in
 * To review, remembering nothing) when it can't: offline, refused, or no currency yet.
 */
export async function fileCapturedPayment(
  deps: { client: FilingClient; store: CaptureStore },
  payment: CapturedPayment,
  as: Filing,
  options: { group?: FilingGroup; anyway?: boolean } = {},
): Promise<FilingOutcome> {
  return (await fileCaptured(deps, payment, as, options)).outcome;
}

/** The expense a likely duplicate matched ("Looks like you already added this" names it). */
export type DuplicateMatch = FilingKnownExpenseFragment;

/**
 * What filing did: the expense it seems to duplicate, or the filed expense's id and, for Shared,
 * the split it filed.
 */
export type Filed =
  | { outcome: 'duplicate'; match: DuplicateMatch }
  | { outcome: 'filed'; expenseId: string; split?: FilingGroup };

/** fileCapturedPayment, also telling the filed expense (auto-confirm's Undo and Change). */
export async function fileCaptured(
  { client, store }: { client: FilingClient; store: CaptureStore },
  payment: CapturedPayment,
  as: Filing,
  { group, anyway = false }: { group?: FilingGroup; anyway?: boolean } = {},
): Promise<Filed> {
  const s = payment.suggestion;
  if (!s.currency) throw new Error(messagesFor().wallet.chooseCurrencyFirst);
  if (payment.reason === 'overlappingTrips') throw new Error(messagesFor().wallet.chooseTripFirst);
  const personal = as === 'personal';
  let split: FilingGroup | undefined = group;
  if (!anyway || (!personal && !split)) {
    const { data } = await client.query({
      query: FilingGroupDocument,
      variables: { tripId: payment.tripId },
      fetchPolicy: 'network-only',
    });
    if (!data?.me || !data.trip) throw new Error(messagesFor().wallet.tripGone);
    const known = [...data.trip.expenses, ...data.trip.myExpenses];
    const mine = { viewerId: data.me.id, tripCurrency: data.trip.currency };
    const match = anyway ? null : isLikelyDuplicate(s, known, mine);
    if (match) return { outcome: 'duplicate', match };
    split ??= { payerId: data.me.id, memberIds: data.trip.members.map((m) => m.user.id) };
  }
  const { data: filed } = await client.mutate({
    mutation: NewExpenseDocument,
    variables: {
      input: {
        tripId: payment.tripId,
        description: s.description,
        category: s.category,
        amount: s.amount,
        currency: s.currency,
        // Noon UTC keeps the calendar day the same in every viewer's time zone (as the form).
        spentAt: `${s.date}T12:00:00.000Z`,
        ...(personal || !split
          ? { personal: true }
          : {
              paidById: split.payerId,
              splitMethod: 'EQUAL' as const,
              splits: split.memberIds.map((userId) => ({ userId })),
            }),
      },
    },
  });
  const expenseId = filed?.addExpense.id;
  // Without the expense's id Undo and Change couldn't find it: fail, and it waits in To review.
  if (!expenseId) throw new Error(messagesFor().wallet.notConfirmed);
  await store.remove(payment.id);
  await rememberFiling(store, payment, { personal, category: s.category });
  return { outcome: 'filed', expenseId, ...(!personal && split ? { split } : {}) };
}

/**
 * Makes a filing the merchant's last choice on the trip (every filing path, the form's included,
 * whose category may be one typed there). Memory is a nicety: failing to keep it never fails a
 * filing.
 */
export async function rememberFiling(
  store: CaptureStore,
  payment: CapturedPayment,
  filed: { personal: boolean; category: string },
): Promise<void> {
  // A payment the phone couldn't read has no merchant to remember the choice by.
  if (payment.reason === 'unreadable' || !payment.suggestion.description) return;
  const merchant = payment.suggestion.description;
  // A trip's own category can be renamed or deleted, so the merchant's keywords choose next time.
  const category = CATEGORIES.find((c) => c === filed.category) ?? guessCategory(merchant);
  await store
    .remember(payment.tripId, merchant, {
      personal: filed.personal,
      category,
    })
    .catch(() => undefined);
}

/** The trip's expenses as Undo checks them: is the one auto-confirm filed still as it was filed? */
export const FiledExpenseCheckDocument = graphql(`
  query FiledExpenseCheck($tripId: ID!) {
    trip(id: $tripId) {
      id
      expenses {
        ...FiledExpense
      }
      myExpenses {
        ...FiledExpense
      }
    }
  }

  fragment FiledExpense on Expense {
    id
    description
    amount
    currency
    personal
    splitMethod
    paidBy {
      id
    }
    splits {
      user {
        id
      }
    }
  }
`);

/** What a captured payment was filed as: its suggestion, Shared or Personal, and Shared's split. */
export interface FiledAs {
  payment: Pick<CapturedPayment, 'tripId' | 'suggestion'>;
  as: Filing;
  split?: FilingGroup;
}

/**
 * Whether an expense filed from a captured payment is still as it was filed: Undo deletes it only
 * then. `gone` when it's not on the trip any more, `changed` when its amount, currency,
 * description, kind or split changed since (Change, or on the web).
 */
export async function filedExpenseState(
  client: FilingClient,
  expenseId: string,
  { payment, as, split }: FiledAs,
): Promise<'unchanged' | 'changed' | 'gone'> {
  const { data } = await client.query({
    query: FiledExpenseCheckDocument,
    variables: { tripId: payment.tripId },
    fetchPolicy: 'network-only',
  });
  if (!data?.trip) return 'gone';
  const expense = [...data.trip.expenses, ...data.trip.myExpenses].find((e) => e.id === expenseId);
  if (!expense) return 'gone';
  const s = payment.suggestion;
  const personal = as === 'personal';
  const sameSplit =
    personal ||
    !split ||
    (expense.paidBy.id === split.payerId &&
      expense.splitMethod === 'EQUAL' &&
      expense.splits.length === split.memberIds.length &&
      expense.splits.every((x) => split.memberIds.includes(x.user.id)));
  const same =
    sameMoney(expense.amount, s.amount) &&
    expense.currency === s.currency &&
    expense.description === s.description &&
    expense.personal === personal &&
    sameSplit;
  return same ? 'unchanged' : 'changed';
}

/** What undoing a filing did: deleted it and put the payment back, left it (changed), or failed. */
export type UndoOutcome = 'undone' | 'changed' | 'failed';

/**
 * Undo of a filing (auto-confirm's "Added …" notice, To review's "Add all as suggested"): while the
 * filed expense is unchanged, deletes it and puts the payment back in To review, as it waited. One
 * changed since (Change, or on the web) is left alone (`changed`); one that can't be deleted
 * (deleted already, offline) puts nothing back (`failed`).
 */
export async function undoFiling(
  { client, store }: { client: FilingClient; store: CaptureStore },
  expenseId: string,
  { payment, as, split }: FiledAs & { payment: Omit<CapturedPayment, 'id'> },
): Promise<UndoOutcome> {
  try {
    const state = await filedExpenseState(client, expenseId, { payment, as, split });
    if (state === 'changed') return 'changed';
    if (state === 'gone') return 'failed';
    await client.mutate({ mutation: UndoCapturedFilingDocument, variables: { id: expenseId } });
  } catch {
    return 'failed';
  }
  const { id: _id, ...waiting } = payment as CapturedPayment;
  await store.add(waiting);
  return 'undone';
}
