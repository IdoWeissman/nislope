import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ExpenseForm } from '../../../../../src/components/ExpenseForm';
import type { CapturedPayment } from '../../../../../src/lib/capturedPayments';
import { useCaptureStore } from '../../../../../src/lib/captureStore';
import { rememberFiling } from '../../../../../src/lib/filing';
import { clearConfirmation } from '../../../../../src/lib/notifications';
import { useTrip } from '../../../../../src/lib/trip';

/**
 * Add expense (rules M1–M4 · Add expense): the shared expense form, empty. `?personal=1` (from
 * the Mine tab) starts it on Personal. `?captured={id}` (a To review row) starts it filled in from
 * that captured payment (from To review or the confirmation notification's body), and saving
 * removes the payment from the phone and makes the choice the merchant's last one.
 */
export default function AddExpenseScreen() {
  const { personal, captured } = useLocalSearchParams<{ personal?: string; captured?: string }>();
  const { trip } = useTrip();
  const store = useCaptureStore();
  /** undefined while the phone reads it; null when there's none (already filed elsewhere). */
  const [payment, setPayment] = useState<CapturedPayment | null | undefined>(
    captured ? undefined : null,
  );
  useEffect(() => {
    if (!captured) return;
    store.get(captured).then(
      (found) => setPayment(found?.tripId === trip.id ? found : null),
      () => setPayment(null),
    );
  }, [store, trip.id, captured]);
  // Read from the phone in an instant: nothing to show meanwhile.
  if (payment === undefined) return null;
  return (
    <ExpenseForm
      startPersonal={personal === '1'}
      prefill={payment?.suggestion}
      onSaved={
        payment
          ? async (saved) => {
              await store.remove(payment.id);
              await rememberFiling(store, payment, saved);
              await clearConfirmation(payment.id);
            }
          : undefined
      }
    />
  );
}
