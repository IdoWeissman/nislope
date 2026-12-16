import type { ApolloClient } from '@apollo/client';
import { graphql } from '../gql';
import { CATEGORIES, isLikelyDuplicate } from './capture';
import type { CapturedPayment, CaptureStore } from './capturedPayments';

/** Files a captured payment (the same add-expense mutation as the form). */
export const FileCapturedPaymentDocument = graphql(`
  mutation FileCapturedPayment($input: AddExpenseInput!) {
    addExpense(input: $input) {
      id
    }
  }
`);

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
    amount
    currency
    tripAmount
    spentAt
    isSettlement
    paidBy {
      id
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

/** fileCapturedPayment, also telling the filed expense's id (auto-confirm's Undo and Change). */
export async function fileCaptured(
  { client, store }: { client: FilingClient; store: CaptureStore },
  payment: CapturedPayment,
  as: Filing,
  { group, anyway = false }: { group?: FilingGroup; anyway?: boolean } = {},
): Promise<{ outcome: 'duplicate' } | { outcome: 'filed'; expenseId: string }> {
  const s = payment.suggestion;
  if (!s.currency) throw new Error('Choose the currency before adding this payment.');
  if (payment.reason === 'overlappingTrips') throw new Error('Choose the trip first.');
  const personal = as === 'personal';
  let split: FilingGroup | undefined = group;
  if (!anyway || (!personal && !split)) {
    const { data } = await client.query({
      query: FilingGroupDocument,
      variables: { tripId: payment.tripId },
      fetchPolicy: 'network-only',
    });
    if (!data?.me || !data.trip) throw new Error('The trip is not there any more.');
    const known = [...data.trip.expenses, ...data.trip.myExpenses];
    const mine = { viewerId: data.me.id, tripCurrency: data.trip.currency };
    if (!anyway && isLikelyDuplicate(s, known, mine)) return { outcome: 'duplicate' };
    split ??= { payerId: data.me.id, memberIds: data.trip.members.map((m) => m.user.id) };
  }
  const { data: filed } = await client.mutate({
    mutation: FileCapturedPaymentDocument,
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
  await store.remove(payment.id);
  await rememberFiling(store, payment, { personal, category: s.category });
  return { outcome: 'filed', expenseId: filed?.addExpense.id ?? '' };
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
  const category = CATEGORIES.find((c) => c === filed.category) ?? 'Other';
  await store
    .remember(payment.tripId, payment.suggestion.description, {
      personal: filed.personal,
      category,
    })
    .catch(() => undefined);
}
