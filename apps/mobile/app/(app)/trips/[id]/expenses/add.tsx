import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ExpenseForm } from '../../../../../src/components/ExpenseForm';
import { ErrorBlock, Skeleton } from '../../../../../src/components/States';
import { Text } from '../../../../../src/components/Text';
import type { Suggestion } from '../../../../../src/lib/capture';
import { placedOn, type CapturedPayment } from '../../../../../src/lib/capturedPayments';
import { useCaptureStore } from '../../../../../src/lib/captureStore';
import { rememberFiling } from '../../../../../src/lib/filing';
import { clearConfirmation } from '../../../../../src/lib/notifications';
import { useTrip } from '../../../../../src/lib/trip';
import { colors, font, radius, space, TOUCH } from '../../../../../src/theme/tokens';

/** Reading `?captured=` from the phone: its payment, none (already filed or dismissed), or failed. */
type Read =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; payment: CapturedPayment | null };

/**
 * What the form starts from: the suggestion, or for a payment the phone couldn't read only the
 * day it was paid (the form's usual defaults otherwise).
 */
const prefillOf = (p: CapturedPayment): Partial<Suggestion> =>
  p.reason === 'unreadable' ? { date: p.suggestion.date } : p.suggestion;

/**
 * Add expense (rules M1–M4 · Add expense): the shared expense form, empty. `?personal=1` (from
 * the Mine tab) starts it on Personal. `?captured={id}` (a To review row) starts it filled in from
 * that captured payment (from To review or the confirmation notification's body), and saving
 * removes the payment from the phone and makes the choice the merchant's last one. A payment
 * from overlapping trips starts as it would be on this trip, and saving it here files it here.
 * While the phone reads the payment it shows placeholders; a failed read says so with Try again,
 * and a payment that no longer waits says it was already added or dismissed.
 */
export default function AddExpenseScreen() {
  const { personal, captured } = useLocalSearchParams<{ personal?: string; captured?: string }>();
  const { trip } = useTrip();
  const store = useCaptureStore();
  const [read, setRead] = useState<Read>(
    captured ? { status: 'loading' } : { status: 'ready', payment: null },
  );
  const load = useCallback(() => {
    if (!captured) return;
    const find = async () => {
      const found = await store.get(captured);
      if (!found?.tripIds) return found?.tripId === trip.id ? found : null;
      // From overlapping trips: saving it here answers "Which trip?" with this one.
      const context = await store.context();
      return context && placedOn(found, { ...context, memory: await store.memory() }, trip.id);
    };
    find().then(
      (payment) => setRead({ status: 'ready', payment }),
      () => setRead({ status: 'error' }),
    );
  }, [store, trip.id, captured]);
  useEffect(load, [load]);

  if (read.status === 'ready' && (read.payment || !captured)) {
    const payment = read.payment;
    return (
      <ExpenseForm
        startPersonal={personal === '1'}
        prefill={payment ? prefillOf(payment) : undefined}
        onSaved={
          payment
            ? async (saved) => {
                await store.remove(payment.id);
                await rememberFiling(store, payment, saved);
                await clearConfirmation(payment.id);
              }
            : undefined
        }
        onSavedFailed="Expense added. It still shows in To review: choose Not a trip expense there."
      />
    );
  }

  const back = () =>
    router.dismissTo({ pathname: '/trips/[id]/expenses', params: { id: trip.id } });
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" onPress={back} style={styles.headBtn}>
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            Back
          </Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
          Add expense
        </Text>
        <View style={styles.headBtn} />
      </View>
      <View style={styles.content}>
        {read.status === 'loading' ? (
          <>
            <Skeleton style={{ height: 96, borderRadius: radius.card }} />
            <Skeleton style={{ height: 240, borderRadius: radius.card }} />
          </>
        ) : read.status === 'error' ? (
          <ErrorBlock
            message="We couldn't read this payment on the phone."
            onRetry={() => {
              setRead({ status: 'loading' });
              load();
            }}
          />
        ) : (
          <Text variant="body" color={colors.inkSecondary}>
            This payment was already added or dismissed, so it’s not in To review.
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.s,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  headBtn: { minWidth: 72, minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.s },
  content: { padding: space.m, gap: space.m },
});
