import { useApolloClient, useMutation } from '@apollo/client/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { graphql } from '../../gql';
import type { CapturedPayment } from '../../lib/capturedPayments';
import { useCaptureStore } from '../../lib/captureStore';
import { formatMoney, toNumber } from '../../lib/format';
import { useTrip } from '../../lib/trip';
import { colors, font, radius, space } from '../../theme/tokens';
import { Button } from '../Button';
import { ChevronRightIcon } from '../Icons';
import { ErrorBlock } from '../States';
import { Text } from '../Text';
import { useToast } from '../Toast';

/** Files a captured payment in one tap (the same add-expense mutation as the form). */
export const FileCapturedPaymentDocument = graphql(`
  mutation FileCapturedPayment($input: AddExpenseInput!) {
    addExpense(input: $input) {
      id
    }
  }
`);

/** "Thu 2 May, 13:30" at the destination. */
function whenPaid(postedAt: string, timeZone: string) {
  const options: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  };
  try {
    return new Intl.DateTimeFormat('en-GB', { ...options, timeZone }).format(new Date(postedAt));
  } catch {
    return new Intl.DateTimeFormat('en-GB', options).format(new Date(postedAt));
  }
}

/**
 * To review (rules §2 · 05 · To review, GLOSSARY): payments this phone captured on the trip that
 * aren't expenses yet, at the top of the Mine tab. Each row offers Shared (members who can add
 * shared expenses), Personal and Not a trip expense, and opens Add expense filled in from it.
 * A payment Wallet notified but the phone couldn't read shows only its time and opens an empty
 * form on that day. Nothing shows while none wait; the phone reads them at once, so there's no
 * loading state.
 */
export function ToReview({
  payments,
  failed,
  onRetry,
}: {
  payments: readonly CapturedPayment[];
  failed: boolean;
  onRetry: () => void;
}) {
  const { trip, viewerId, canEdit } = useTrip();
  const store = useCaptureStore();
  const client = useApolloClient();
  const toast = useToast();
  const [file] = useMutation(FileCapturedPaymentDocument);
  const [busy, setBusy] = useState<string | null>(null);

  if (failed)
    return (
      <ErrorBlock
        message="We couldn't read the payments captured on this phone."
        onRetry={onRetry}
      />
    );
  if (payments.length === 0) return null;

  const fileAs = async (p: CapturedPayment, personal: boolean) => {
    const s = p.suggestion;
    if (!s.currency) return;
    setBusy(`${p.id}:${personal ? 'Personal' : 'Shared'}`);
    try {
      await file({
        variables: {
          input: {
            tripId: trip.id,
            description: s.description,
            category: s.category,
            amount: s.amount,
            currency: s.currency,
            // Noon UTC keeps the calendar day the same in every viewer's time zone (as the form).
            spentAt: `${s.date}T12:00:00.000Z`,
            ...(personal
              ? { personal: true }
              : {
                  paidById: viewerId,
                  splitMethod: 'EQUAL' as const,
                  splits: trip.members.map((m) => ({ userId: m.user.id })),
                }),
          },
        },
      });
      await store.remove(p.id);
      toast(`Added ${s.description} as ${personal ? 'personal' : 'shared'}.`);
      void client.refetchQueries({ include: 'active' });
    } catch {
      toast(`Couldn't add ${s.description}. It stays in To review; try again.`, 'error');
    } finally {
      setBusy(null);
    }
  };

  const open = (p: CapturedPayment) =>
    router.push({
      pathname: '/trips/[id]/expenses/add',
      params: { id: trip.id, captured: p.id },
    });

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          To review
        </Text>
        <Text variant="meta" color={colors.inkMuted}>
          Paid with Google Wallet on this phone. Only you see these until you add them.
        </Text>
      </View>
      {payments.map((p) => {
        const s = p.suggestion;
        const unread = p.reason === 'unreadable';
        const name = unread ? "A payment we couldn't read" : s.description;
        const amount = s.currency ? formatMoney(toNumber(s.amount), s.currency) : s.amount;
        const when = whenPaid(p.postedAt, trip.timeZone);
        const choices = s.currency
          ? [
              { personal: true, label: 'Personal' },
              ...(canEdit ? [{ personal: false, label: 'Shared' }] : []),
            ].sort((a, b) => Number(b.personal === s.personal) - Number(a.personal === s.personal))
          : [];
        return (
          <View key={p.id} style={styles.item}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                [name, amount, when].filter(Boolean).join(', ') + '. Opens Add expense'
              }
              onPress={() => open(p)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="strong" numberOfLines={2}>
                  {name}
                </Text>
                <Text variant="meta" color={colors.inkMuted}>
                  {when}
                </Text>
                {unread ? (
                  <Text variant="meta" color={colors.attentionInk}>
                    Open it to fill in the amount and where you paid.
                  </Text>
                ) : (
                  !s.currency && (
                    <Text variant="meta" color={colors.attentionInk}>
                      Which currency? Open it to choose before adding.
                    </Text>
                  )
                )}
              </View>
              {amount ? (
                <Text variant="strong" style={styles.amount}>
                  {amount}
                </Text>
              ) : null}
              <ChevronRightIcon size={18} color={colors.inkMuted} />
            </Pressable>
            <View style={styles.actions}>
              {choices.map((c) => (
                <Button
                  key={c.label}
                  variant="secondary"
                  label={c.label}
                  busy={busy === `${p.id}:${c.label}`}
                  disabled={busy !== null}
                  onPress={() => void fileAs(p, c.personal)}
                  style={styles.action}
                />
              ))}
              <Button
                variant="destructive"
                label="Not a trip expense"
                disabled={busy !== null}
                onPress={() => void store.remove(p.id)}
                style={styles.action}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.s,
    paddingVertical: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  head: { gap: 2, paddingHorizontal: space.m },
  item: {
    gap: space.s,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.s },
  pressed: { backgroundColor: colors.surfaceMuted },
  amount: { fontFamily: font.bold, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  action: { paddingHorizontal: space.m },
});
