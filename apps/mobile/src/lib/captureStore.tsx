import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { deviceCaptureStore } from './captureDevice';
import type { CapturedPayment, CaptureStore } from './capturedPayments';
import { isRemoving, subscribeRemovals } from './removeLater';

const CaptureStoreContext = createContext<CaptureStore | null>(null);

/** Hands screens a capture store other than this phone's own (the screen tests' fake). */
export function CaptureStoreProvider({
  store,
  children,
}: {
  store: CaptureStore;
  children: ReactNode;
}) {
  return <CaptureStoreContext.Provider value={store}>{children}</CaptureStoreContext.Provider>;
}

/** The store of captured payments: this phone's, unless a provider hands another. */
export function useCaptureStore(): CaptureStore {
  return useContext(CaptureStoreContext) ?? deviceCaptureStore();
}

/**
 * A trip's To review, kept up to date as payments are captured, filed or dismissed (a dismissed
 * one leaves at once, while its Undo toast shows: removeLater.ts). `payments` is null while the
 * phone reads them; `failed` when it couldn't.
 */
export function useToReview(tripId: string) {
  const store = useCaptureStore();
  const [payments, setPayments] = useState<CapturedPayment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    store.list(tripId).then(
      (list) => {
        setPayments(list.filter((p) => !isRemoving(p.id)));
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, [store, tripId]);
  useEffect(() => {
    load();
    const stopStore = store.subscribe(load);
    const stopRemovals = subscribeRemovals(load);
    return () => {
      stopStore();
      stopRemovals();
    };
  }, [store, load]);
  return { payments, failed, reload: load };
}
