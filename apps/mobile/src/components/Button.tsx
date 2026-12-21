import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from 'react-native';
import { colors, radius, space } from '../theme/tokens';
import { CheckIcon } from './Icons';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'onSign' | 'destructive' | 'confirmDelete';

/**
 * Buttons (rules §1.5): primary = sign blue, white, 48px on phones; secondary = white with a
 * 1.5px border; `onSign` = the white button that sits on a sign-blue panel; `destructive` =
 * `negative-ink` text on no fill (Delete booking); `confirmDelete` = the solid one that confirms it.
 * `icon` sits before the label (Continue with Google's mark); the spinner takes its place while busy.
 * `selected` marks a secondary button as the suggested choice of two (To review's Personal |
 * Shared): accent-tint fill, accent border and a check before the label.
 */
export function Button({
  label,
  variant = 'primary',
  busy = false,
  disabled,
  style,
  icon,
  selected,
  ...props
}: Omit<PressableProps, 'children'> & {
  label: string;
  variant?: Variant;
  busy?: boolean;
  icon?: ReactNode;
  selected?: boolean;
}) {
  const off = disabled || busy;
  const lead = selected ? <CheckIcon size={18} color={colors.accentStrong} /> : icon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy, ...(selected !== undefined && { selected }) }}
      disabled={off}
      {...props}
      style={(state) => [
        styles.base,
        styles[variant],
        selected && styles.selected,
        state.pressed && pressed[variant],
        off && variant === 'primary' && styles.primaryOff,
        disabled && !busy && variant === 'confirmDelete' && styles.confirmDeleteOff,
        typeof style === 'function' ? style(state) : style,
      ]}
    >
      {busy && (
        <ActivityIndicator
          color={
            variant === 'primary' || variant === 'confirmDelete'
              ? colors.surface
              : colors.accentDeep
          }
        />
      )}
      {!busy && lead}
      <Text
        variant="strong"
        color={
          disabled && !busy && variant === 'confirmDelete'
            ? colors.attentionInk
            : off && variant === 'primary'
              ? colors.accentDeep
              : variant === 'primary' || variant === 'confirmDelete'
                ? colors.surface
                : variant === 'destructive'
                  ? colors.negativeInk
                  : colors.ink
        }
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: radius.control,
    paddingHorizontal: space.l - 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
  },
  primary: { backgroundColor: colors.sign },
  primaryOff: { backgroundColor: colors.accentTintBorder },
  secondary: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border },
  selected: { backgroundColor: colors.accentTint, borderColor: colors.accent },
  onSign: { backgroundColor: colors.surface },
  destructive: { backgroundColor: 'transparent' },
  confirmDelete: { backgroundColor: colors.negativeInk },
  confirmDeleteOff: { backgroundColor: colors.attention },
});

const pressed = StyleSheet.create({
  primary: { backgroundColor: colors.signRaised },
  secondary: { borderColor: colors.borderInput },
  onSign: { backgroundColor: colors.surfaceMuted },
  destructive: { backgroundColor: colors.attention },
  confirmDelete: { backgroundColor: colors.negative },
});
