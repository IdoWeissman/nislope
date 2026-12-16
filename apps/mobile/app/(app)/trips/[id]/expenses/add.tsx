import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ExpenseForm } from '../../../../../src/components/ExpenseForm';
import { placedOn, type CapturedPayment } from '../../../../../src/lib/capturedPayments';
import { useCaptureStore } from '../../../../../src/lib/captureStore';
import { rememberFiling } from '../../../../../src/lib/filing';
import { clearConfirmation } from '../../../../../src/lib/notifications';
import { useTrip } from '../../../../../src/lib/trip';

/**
 * Add expense (rules M1–M4 · Add expense): the shared expense form, empty. `?personal=1` (from
 * the Mine tab) starts it on Personal. `?captured={id}` (a To review row) starts it filled in from
 * that captured payment (from To review or the confirmation notification's body), and saving
 * removes the payment from the phone and makes the choice the merchant's last one. A payment
 * from overlapping trips starts as it would be on this trip, and saving it here files it here.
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
    const read = async () => {
      const found = await store.get(captured);
      if (!found?.tripIds) return found?.tripId === trip.id ? found : null;
      // From overlapping trips: saving it here answers "Which trip?" with this one.
      const context = await store.context();
      return context && placedOn(found, { ...context, memory: await store.memory() }, trip.id);
    };
    read().then(setPayment, () => setPayment(null));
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
