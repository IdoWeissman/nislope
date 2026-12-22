import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useOpenDialogs } from './dialogStack';

type Tone = 'info' | 'error';
/** "Undo" and the like: one thing the toast can do. */
interface ToastAction {
  label: string;
  onAction: () => void;
}
interface Toast {
  id: number;
  message: string;
  tone: Tone;
  action?: ToastAction;
}
/** Shows a toast; the returned function closes it early, once what it says is no longer true. */
type Push = (message: string, how?: Tone | { action: ToastAction }) => () => void;

const SHOW_FOR = 4000;
/** Undo needs longer to read, reach and press. */
const SHOW_ACTION_FOR = 8000;

const ToastContext = createContext<Push>(() => () => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const drop = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);
  const hold = useCallback((id: number) => clearTimeout(timers.current.get(id)), []);
  const dropLater = useCallback(
    (id: number, ms: number) => {
      clearTimeout(timers.current.get(id));
      timers.current.set(
        id,
        setTimeout(() => drop(id), ms),
      );
    },
    [drop],
  );
  const push = useCallback<Push>(
    (message, how = 'info') => {
      const id = Date.now() + Math.random();
      const { tone, action } =
        typeof how === 'string'
          ? { tone: how, action: undefined }
          : { tone: 'info' as const, ...how };
      // One at a time, so they never pile up over the page: the newest is what just happened, and
      // its Undo the one that can still be meant. An error stays until it has been read.
      setToasts((t) => [...t.filter((x) => x.tone === 'error'), { id, message, tone, action }]);
      dropLater(id, action ? SHOW_ACTION_FOR : SHOW_FOR);
      return () => drop(id);
    },
    [drop, dropLater],
  );

  // The page and every open dialog keep a live region of their own from the start, since a screen
  // reader can miss text that arrives together with its region. The one on top holds the toasts:
  // under a dialog they'd be dimmed, covered and not announced.
  const dialogs = useOpenDialogs();
  const top = dialogs[dialogs.length - 1];
  const region = (shown: Toast[]) => (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6"
    >
      {shown.map((t) => (
        <div
          key={t.id}
          // Reading or reaching for Undo stops the clock.
          onPointerEnter={() => t.action && hold(t.id)}
          onPointerLeave={() => t.action && dropLater(t.id, SHOW_FOR)}
          onFocus={() => t.action && hold(t.id)}
          onBlur={() => t.action && dropLater(t.id, SHOW_FOR)}
          className={`pointer-events-auto flex items-center gap-2 rounded-control ps-4 text-sm font-medium shadow-popover ${
            t.action ? 'pe-1' : 'pe-4'
          } ${t.tone === 'error' ? 'bg-negative-ink text-white' : 'bg-sign text-white'}`}
        >
          <p role={t.tone === 'error' ? 'alert' : 'status'} className="min-w-0 py-3">
            {t.message}
          </p>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                drop(t.id);
                t.action?.onAction();
              }}
              className="min-h-11 min-w-11 shrink-0 rounded-control px-3 font-bold underline underline-offset-2 hover:bg-sign-raised focus-visible:outline-white"
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
  return (
    <ToastContext.Provider value={push}>
      {children}
      {region(top ? [] : toasts)}
      {dialogs.map((d) => createPortal(region(d === top ? toasts : []), d, keyOf(d)))}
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

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
