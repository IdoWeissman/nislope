import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, space } from '../theme/tokens';
import { Text } from './Text';

type Kind = 'info' | 'error';
const ToastContext = createContext<(message: string, kind?: Kind) => void>(() => undefined);

/** "Saved" and "Couldn't save" notes (rules §1.5 Toast). */
export const useToast = () => useContext(ToastContext);

/**
 * Toasts: bottom-centre, sign blue (errors negative-ink) with white text, gone after 4s; they sit
 * above the tab bar. Announced to screen readers (polite for info, assertive for errors).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; kind: Kind; id: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((message: string, kind: Kind = 'info') => {
    clearTimeout(timer.current);
    setToast({ message, kind, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), 4000);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <View pointerEvents="none" style={styles.wrap}>
          <View
            key={toast.id}
            accessibilityRole={toast.kind === 'error' ? 'alert' : 'text'}
            accessibilityLiveRegion={toast.kind === 'error' ? 'assertive' : 'polite'}
            style={[
              styles.toast,
              { backgroundColor: toast.kind === 'error' ? colors.negativeInk : colors.sign },
            ]}
          >
            <Text variant="ui" color={colors.surface} style={{ textAlign: 'center' }}>
              {toast.message}
            </Text>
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
});
