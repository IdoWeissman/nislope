import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import { screenReaderChanged, undoTime } from '../lib/undoTime';
import { colors, font, radius, space, TOUCH } from '../theme/tokens';
import { Text } from './Text';

type Kind = 'info' | 'error';

/** One text button on a toast: Undo, View. */
export interface ToastAction {
  label: string;
  onPress: () => void;
}

/** How long a toast shows; one with an action stays as long as its Undo works (undoTime.ts). */
const SHOW_FOR = 4000;

/** Shows a toast; the returned function closes it early, once what it says is no longer true. */
type Show = (message: string, kind?: Kind | { kind?: Kind; action?: ToastAction }) => () => void;
const ToastContext = createContext<Show>(() => () => undefined);

/** "Saved" and "Couldn't save" notes (rules §1.5 Toast), with at most one action. */
export const useToast = () => useContext(ToastContext);

/**
 * Toasts: bottom-centre, sign teal (errors negative-ink) with white text, gone after 4s (5s with an
 * action, 10s with a screen reader on); they sit above the tab bar. Announced to screen readers (polite for info, assertive for
 * errors). An action (Undo, View) is a bold white text button at the end, 44px tall; pressing it
 * closes the toast.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{
    message: string;
    kind: Kind;
    action?: ToastAction;
    id: number;
  } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Undo lasts longer with a screen reader on (undoTime.ts): keep it told.
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled().then(
      (on) => live && screenReaderChanged(on),
      () => undefined,
    );
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', screenReaderChanged);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  const show = useCallback<Show>((message, how = 'info') => {
    const { kind = 'info', action } = typeof how === 'string' ? { kind: how } : how;
    clearTimeout(timer.current);
    const id = Date.now();
    setToast({ message, kind, action, id });
    timer.current = setTimeout(() => setToast(null), action ? undoTime() : SHOW_FOR);
    return () => setToast((now) => (now?.id === id ? null : now));
  }, []);
  const action = toast?.action;
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <View pointerEvents="box-none" style={styles.wrap}>
          <View
            key={toast.id}
            pointerEvents={action ? 'auto' : 'none'}
            accessibilityRole={toast.kind === 'error' ? 'alert' : 'text'}
            accessibilityLiveRegion={toast.kind === 'error' ? 'assertive' : 'polite'}
            style={[
              styles.toast,
              action && styles.withAction,
              { backgroundColor: toast.kind === 'error' ? colors.negativeInk : colors.sign },
            ]}
          >
            <Text
              variant="ui"
              color={colors.surface}
              style={action ? styles.messageWithAction : styles.message}
            >
              {toast.message}
            </Text>
            {action && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  clearTimeout(timer.current);
                  setToast(null);
                  action.onPress();
                }}
                style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
              >
                <Text variant="ui" color={colors.surface} style={styles.actionLabel}>
                  {action.label}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  // clears the tab bar (56px + its bottom padding)
  wrap: { position: 'absolute', left: space.m, right: space.m, bottom: 112, alignItems: 'center' },
  toast: {
    borderRadius: radius.control,
    paddingHorizontal: space.m,
    paddingVertical: space.s + 4,
    maxWidth: 420,
  },
  // the action's 44px target sets the height
  withAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingVertical: 0,
    paddingRight: space.xs,
  },
  message: { textAlign: 'center' },
  messageWithAction: { flexShrink: 1, paddingVertical: space.s + 4 },
  action: {
    minHeight: TOUCH,
    minWidth: TOUCH,
    paddingHorizontal: space.s + 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: { fontFamily: font.bold, textDecorationLine: 'underline' },
});
