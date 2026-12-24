import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { PickerOption } from '../lib/pickers';
import { colors, radius, space, TOUCH } from '../theme/tokens';
import { ChevronDownIcon } from './Icons';
import { OptionSheet } from './Sheet';
import { Text } from './Text';
import { useMessages } from '../lib/language';

/**
 * The phone's select (rules §1.5 Select): a labelled 48px field showing the choice and a chevron;
 * pressing it opens an option sheet. `invalid` gives it the error look, with `hint` under it.
 */
export function PickerField({
  label,
  value,
  options,
  onChange,
  aside,
  invalid = false,
  hint,
  sheetTitle,
  action,
  openAt,
  placeholder,
  startOpen = false,
}: {
  label: string;
  value: string;
  options: PickerOption[];
  onChange: (value: string) => void;
  aside?: ReactNode;
  invalid?: boolean;
  hint?: string;
  sheetTitle?: string;
  /** Under the sheet's choices, e.g. "New category…". */
  action?: { label: string; onPress: () => void };
  /** Where the list opens while nothing is chosen. */
  openAt?: string;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  /** Its sheet is open from the start: the choice is what the form was opened for. */
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const sh = useMessages().shell;
  const chosen = options.find((o) => o.value === value);
  const shown = chosen?.label ?? (value || (placeholder ?? sh.notSet));
  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <Text variant="strong">{label}</Text>
        {aside}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={sh.changeField(label, shown)}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.field,
          invalid && styles.invalid,
          pressed && { borderColor: colors.accent },
        ]}
      >
        {chosen?.icon}
        <Text numberOfLines={1} style={{ flex: 1 }}>
          {shown}
        </Text>
        <ChevronDownIcon size={18} color={colors.inkSecondary} />
      </Pressable>
      {hint && (
        <Text variant="meta" color={invalid ? colors.attentionInk : colors.inkMuted}>
          {hint}
        </Text>
      )}
      {open && (
        <OptionSheet
          title={sheetTitle ?? label}
          value={value}
          options={options}
          openAt={openAt}
          onPick={onChange}
          action={action}
          onClose={() => setOpen(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.s,
  },
  field: {
    minHeight: 48,
    minWidth: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingLeft: 14,
    paddingRight: 10,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  invalid: { borderColor: colors.negative, backgroundColor: colors.tintOrange },
});
