import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ExpenseForm } from '../../../../../src/components/ExpenseForm';
import type { CapturedPayment } from '../../../../../src/lib/capturedPayments';
import { useCaptureStore } from '../../../../../src/lib/captureStore';
import { useTrip } from '../../../../../src/lib/trip';

/**
 * Add expense (rules M1–M4 · Add expense): the shared expense form, empty. `?personal=1` (from
 * the Mine tab) starts it on Personal. `?captured={id}` (a To review row) starts it filled in from
 * that captured payment, and saving removes the payment from the phone.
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
    store.list(trip.id).then(
      (list) => setPayment(list.find((p) => p.id === captured) ?? null),
      () => setPayment(null),
    );
  }, [store, trip.id, captured]);
  // Read from the phone in an instant: nothing to show meanwhile.
  if (payment === undefined) return null;
  return (
    <ExpenseForm
      startPersonal={personal === '1'}
      prefill={payment?.suggestion}
      onSaved={payment ? () => store.remove(payment.id) : undefined}
    />
  );
}
