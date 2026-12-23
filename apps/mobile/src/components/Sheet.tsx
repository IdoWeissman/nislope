import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { colors, motion, radius, space, TOUCH } from '../theme/tokens';
import { Button } from './Button';
import { Text } from './Text';
import { useMessages } from '../lib/language';

/**
 * The sheet's rise from the bottom edge (rules §1.8 `slide`), apart from the backdrop, which
 * appears in place. It waits below the screen until its height is known, and is simply there when
 * the phone asks for reduced motion.
 */
function useRise(screenHeight: number) {
  const [y] = useState(() => new Animated.Value(screenHeight));
  const started = useRef(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      y.stopAnimation();
    };
  }, [y]);
  const onLayout = (e: LayoutChangeEvent) => {
    if (started.current) return;
    started.current = true;
    const { height } = e.nativeEvent.layout;
    // Asked here rather than with useReduceMotion: a sheet has only just mounted, so the hook's
    // answer wouldn't be in yet.
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!live.current) return;
        if (reduce) {
          y.setValue(0);
          return;
        }
        y.setValue(height);
        Animated.timing(y, {
          toValue: 0,
          duration: motion.slide.duration,
          easing: Easing.bezier(...motion.slide.easing),
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      });
  };
  return { onLayout, style: { transform: [{ translateY: y }] } };
}

/** Whether the keyboard is up. It covers the phone's navigation bar, so nothing needs to clear that. */
function useKeyboardUp() {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const shown = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setUp(true),
    );
    const hidden = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setUp(false),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return up;
}

/**
 * The phone dialog (rules §1.5 Dialog): a sheet from the bottom edge, as tall as its content
 * (up to 90%), with its title and a 44px close button. Tapping outside or Back closes it; with
 * something typed (`dirty`) it asks first.
 */
export function Sheet({
  title,
  onClose,
  children,
  footer,
  top,
  scrollRef,
  dirty = false,
  flush = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Something was typed: closing asks before throwing it away. */
  dirty?: boolean;
  /** The content is rows that run edge to edge and bring their own 16px sides (a list of choices). */
  flush?: boolean;
  /** Sticks to the bottom, under the scrolling content (e.g. the Save button). */
  footer?: ReactNode;
  /** Stays above the scrolling content. */
  top?: ReactNode;
  /** The sheet's scroll view, e.g. to bring the current choice into view. */
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const t = useMessages();
  const [asking, setAsking] = useState(false);
  const rise = useRise(height);
  const bottomInset = useKeyboardUp() ? 0 : insets.bottom;
  const hasFooter = !!footer || (asking && dirty);
  const close = () => (dirty ? setAsking(true) : onClose());
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView
        // The sheet keeps to the space above the keyboard and under the status bar.
        style={[styles.backdrop, { paddingTop: insets.top }]}
        behavior="padding"
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessible={false}
          importantForAccessibility="no"
          onPress={close}
        />
        <Animated.View
          testID="sheet"
          onLayout={rise.onLayout}
          style={[
            styles.sheet,
            // over the phone's own navigation bar, on top of the sheet's own bottom margin
            {
              paddingBottom: bottomInset + (hasFooter ? FOOTER_PAD : 0),
              maxHeight: height * 0.9,
            },
            rise.style,
          ]}
          accessibilityViewIsModal
        >
          <View style={styles.head}>
            <Text variant="title" accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.common.close}
              onPress={close}
              style={styles.close}
            >
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M6 6l12 12M18 6 6 18"
                  stroke={colors.ink}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                />
              </Svg>
            </Pressable>
          </View>
          {top}
          <ScrollView
            ref={scrollRef}
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={flush ? styles.flush : styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {asking && dirty ? (
            <View style={[styles.footer, { gap: space.s }]} accessibilityLiveRegion="assertive">
              <Text variant="strong">{t.common.discardAsk}</Text>
              <View style={{ flexDirection: 'row', gap: space.s }}>
                <Button
                  variant="secondary"
                  label={t.common.keepEditing}
                  onPress={() => setAsking(false)}
                  style={{ flex: 1 }}
                />
                <Button
                  variant="confirmDelete"
                  label={t.common.discard}
                  onPress={onClose}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : footer ? (
            <View style={styles.footer}>{footer}</View>
          ) : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * A choice from a list (the phone's Select, rules §1.5): 48px rows, the chosen one bold with a
 * check, and scrolled into view when the sheet opens (a time list is 97 rows long). `pinned`
 * choices stay in view above the ones that scroll.
 */
export function OptionSheet<T extends string>({
  title,
  value,
  options,
  openAt,
  onPick,
  onClose,
  action,
}: {
  title: string;
  value: T | null;
  /** Opens the list around this option instead of the chosen one (nothing is chosen for you). */
  openAt?: T;
  options: { value: T; label: string; detail?: string; icon?: ReactNode; pinned?: boolean }[];
  onPick: (value: T) => void;
  onClose: () => void;
  /** Under the choices: something other than choosing one ("New category…"). */
  action?: { label: string; onPress: () => void };
}) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const pinned = options.filter((o) => o.pinned);
  const option = (o: (typeof options)[number]) => {
    const on = o.value === value;
    return (
      <Pressable
        key={o.value}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        onPress={() => {
          onPick(o.value);
          onClose();
        }}
        onLayout={
          !o.pinned && o.value === (openAt ?? value)
            ? (e) =>
                scroll.current?.scrollTo({
                  y: Math.max(0, e.nativeEvent.layout.y - 96),
                  animated: false,
                })
            : undefined
        }
        style={({ pressed }) => [
          styles.option,
          pressed && { backgroundColor: colors.surfaceMuted },
        ]}
      >
        {o.icon}
        <View style={{ flex: 1 }}>
          <Text variant={on ? 'strong' : 'body'} color={on ? colors.accentStrong : colors.ink}>
            {o.label}
          </Text>
          {o.detail ? (
            <Text variant="meta" color={colors.inkMuted}>
              {o.detail}
            </Text>
          ) : null}
        </View>
        {on && (
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path
              d="M5 12l5 5 9-10"
              stroke={colors.accentStrong}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        )}
      </Pressable>
    );
  };
  return (
    <Sheet
      title={title}
      onClose={onClose}
      scrollRef={scroll}
      top={
        pinned.length > 0 && (
          <View accessibilityRole="radiogroup" style={styles.pinned}>
            {pinned.map(option)}
          </View>
        )
      }
      flush
      footer={
        action && (
          <Button
            variant="secondary"
            label={action.label}
            onPress={() => {
              onClose();
              action.onPress();
            }}
          />
        )
      }
    >
      <View accessibilityRole="radiogroup">
        {options.filter((o) => !o.pinned).map(option)}
      </View>
    </Sheet>
  );
}

/** Above and below the actions, like the web dialog's footer. */
const FOOTER_PAD = space.m - 4;

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(17, 20, 24, 0.4)' },
  sheet: {
    flexShrink: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: space.m,
    paddingRight: space.xs,
    paddingVertical: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  // Only shows when a long title wraps: one line is shorter than the close button.
  title: { flex: 1, paddingVertical: space.s },
  close: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  body: { padding: space.m, gap: space.m },
  flush: { paddingVertical: space.s },
  // Laid out like the flush list it stays above.
  pinned: { paddingVertical: space.s, borderBottomWidth: 1, borderBottomColor: colors.border },
  footer: {
    paddingHorizontal: space.m,
    paddingTop: FOOTER_PAD,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    paddingHorizontal: space.m,
    paddingVertical: space.xs,
  },
});

/** Destructive actions always ask first (rules §1.5): what goes, for whom, and the red confirm. */
export function ConfirmSheet({
  title,
  body,
  children,
  error,
  confirmLabel,
  busy = false,
  busyLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  body: string;
  /** Under the text, e.g. a choice that goes with it. */
  children?: ReactNode;
  /** Why confirming failed; it stays open. */
  error?: string | null;
  confirmLabel: string;
  busy?: boolean;
  busyLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const t = useMessages();
  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button
            variant="secondary"
            label={t.common.cancel}
            testID="confirm-cancel"
            onPress={onClose}
            style={{ flex: 1 }}
          />
          <Button
            variant="confirmDelete"
            label={busy ? (busyLabel ?? t.shell.deleting) : confirmLabel}
            busy={busy}
            onPress={onConfirm}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      <Text color={colors.inkSecondary}>{body}</Text>
      {children}
      {error ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          color={colors.negativeInk}
        >
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}
