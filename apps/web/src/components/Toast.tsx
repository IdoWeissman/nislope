import { createPortal } from 'react-dom';
import { useOpenDialogs } from './dialogStack';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'error';
}

const ToastContext = createContext<(message: string, tone?: Toast['tone']) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((message: string, tone: Toast['tone'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  // The page and every open dialog keep a live region of their own from the start, since a screen
  // reader can miss text that arrives together with its region. The one on top holds the toasts:
  // under a dialog they'd be dimmed, covered and not announced.
  const dialogs = useOpenDialogs();
  const top = dialogs[dialogs.length - 1];
  return (
    <ToastContext.Provider value={push}>
      {children}
      <ToastRegion toasts={top ? [] : toasts} />
      {dialogs.map((d) =>
        createPortal(<ToastRegion toasts={d === top ? toasts : []} />, d, keyOf(d)),
      )}
    </ToastContext.Provider>
  );
}

const keys = new WeakMap<HTMLDialogElement, string>();
let nextKey = 0;
function keyOf(dialog: HTMLDialogElement) {
  const key = keys.get(dialog) ?? String(nextKey++);
  keys.set(dialog, key);
  return key;
}

function ToastRegion({ toasts }: { toasts: Toast[] }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6"
    >
      {toasts.map((t) => (
        <p
          key={t.id}
          role={t.tone === 'error' ? 'alert' : 'status'}
          className={`pointer-events-auto rounded-control px-4 py-3 text-sm font-medium shadow-popover ${
            t.tone === 'error' ? 'bg-negative-ink text-white' : 'bg-sign text-white'
          }`}
        >
          {t.message}
        </p>
      ))}
    </div>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
