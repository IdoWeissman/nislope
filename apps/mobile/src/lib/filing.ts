import type { ApolloClient } from '@apollo/client';
import { graphql } from '../gql';
import { CATEGORIES } from './capture';
import type { CapturedPayment, CaptureStore } from './capturedPayments';

/** Files a captured payment (the same add-expense mutation as the form). */
export const FileCapturedPaymentDocument = graphql(`
  mutation FileCapturedPayment($input: AddExpenseInput!) {
    addExpense(input: $input) {
      id
    }
  }
`);

/** Who pays and who shares a shared expense filed from a notification button: me and everyone. */
export const FilingGroupDocument = graphql(`
  query FilingGroup($tripId: ID!) {
    me {
      id
    }
    trip(id: $tripId) {
      id
      members {
        user {
          id
        }
      }
    }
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

/**
 * Files a captured payment in one tap, the same way from every path (To review's buttons and the
 * confirmation notification's): Personal files a personal expense; Shared one paid by me, split
 * equally between all trip members (`group`, else looked up). Described by the merchant, with the
 * suggested category, on the day it was paid, in the currency it was paid in. Once filed, the
 * payment leaves the phone and the choice becomes the merchant's last one. Throws (and keeps the
 * payment in To review, remembering nothing) when it can't: offline, refused, or no currency yet.
 */
export async function fileCapturedPayment(
  { client, store }: { client: FilingClient; store: CaptureStore },
  payment: CapturedPayment,
  as: Filing,
  group?: FilingGroup,
): Promise<void> {
  const s = payment.suggestion;
  if (!s.currency) throw new Error('Choose the currency before adding this payment.');
  const personal = as === 'personal';
  let split: FilingGroup | undefined = group;
  if (!personal && !split) {
    const { data } = await client.query({
      query: FilingGroupDocument,
      variables: { tripId: payment.tripId },
      fetchPolicy: 'network-only',
    });
    if (!data?.me || !data.trip) throw new Error('The trip is not there any more.');
    split = { payerId: data.me.id, memberIds: data.trip.members.map((m) => m.user.id) };
  }
  await client.mutate({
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
