import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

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
type Push = (message: string, how?: Tone | { action: ToastAction }) => void;

const SHOW_FOR = 4000;
/** Undo needs longer to read, reach and press. */
const SHOW_ACTION_FOR = 8000;

const ToastContext = createContext<Push>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const layer = useRef<HTMLDivElement>(null);
  const newest = toasts.at(-1)?.id;
  // An open dialog covers everything but the top layer: each new toast goes on top of it again.
  useLayoutEffect(() => {
    if (layer.current?.matches(':popover-open')) layer.current.hidePopover();
    layer.current?.showPopover?.();
  }, [newest]);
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
    },
    [dropLater],
  );

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div
        ref={layer}
        popover="manual"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-auto bottom-24 m-0 w-auto overflow-visible border-0 bg-transparent p-0 z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6"
      >
        {toasts.map((t) => (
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
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
