import { useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { colors, radius, space, TOUCH } from '../theme/tokens';
import { Button } from './Button';
import { Text } from './Text';
import { useMessages } from '../lib/language';

/**
 * The phone dialog (rules §1.5 Dialog): a sheet from the bottom edge, as tall as its content
 * (up to 90%), with its title and a 44px close button. Tapping outside or Back closes it; once
 * something was typed (`dirty`) only × and Back do.
 */
export function Sheet({
  title,
  onClose,
  children,
  footer,
  scrollRef,
  dirty = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Sticks to the bottom, under the scrolling content (e.g. the Save button). */
  footer?: ReactNode;
  /** The sheet's scroll view, e.g. to bring the current choice into view. */
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
  /** Something was typed that closing loses: a tap outside no longer closes it. */
  dirty?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const t = useMessages();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessible={false}
          importantForAccessibility="no"
          onPress={dirty ? undefined : onClose}
        />
        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, space.m), maxHeight: height * 0.9 },
          ]}
          accessibilityViewIsModal
        >
          <View style={styles.head}>
            <Text variant="title" accessibilityRole="header" style={{ flex: 1 }}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.common.close}
              onPress={onClose}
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
          <ScrollView
            ref={scrollRef}
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * A choice from a list (the phone's Select, rules §1.5): 48px rows, the chosen one bold with a
 * check, and scrolled into view when the sheet opens (a time list is 97 rows long).
 */
export function OptionSheet<T extends string>({
  title,
  value,
  options,
  onPick,
  onClose,
  action,
}: {
  title: string;
  value: T | null;
  options: { value: T; label: string; detail?: string; icon?: ReactNode }[];
  onPick: (value: T) => void;
  onClose: () => void;
  /** Under the choices: something other than choosing one ("New category…"). */
  action?: { label: string; onPress: () => void };
}) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  return (
    <Sheet
      title={title}
      onClose={onClose}
      scrollRef={scroll}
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
      <View accessibilityRole="radiogroup" style={{ gap: 2 }}>
        {options.map((o) => {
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
                on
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
                <Text
                  variant={on ? 'strong' : 'body'}
                  color={on ? colors.accentStrong : colors.ink}
                >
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
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(17, 20, 24, 0.4)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: space.m,
    paddingRight: space.xs,
    paddingTop: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  close: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  body: { padding: space.m, gap: space.m },
  footer: { paddingHorizontal: space.m, paddingTop: space.s },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.s + 4,
    borderRadius: radius.control,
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
