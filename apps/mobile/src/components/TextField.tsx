import { forwardRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { colors, font, radius, text, TOUCH } from '../theme/tokens';
import { Text } from './Text';

/** A labelled field (rules §1.6: every input has a visible label); `password` adds Show/Hide. */
export const TextField = forwardRef<
  ComponentRef<typeof TextInput>,
  TextInputProps & { label: string; error?: string | null; password?: boolean }
>(function TextField({ label, error, password, style, ...props }, ref) {
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text variant="strong" nativeID={`${label}-label`}>
        {label}
      </Text>
      <View>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          aria-labelledby={`${label}-label`}
          aria-invalid={!!error}
          placeholderTextColor={colors.inkMuted}
          secureTextEntry={password && !shown}
          selectionColor={colors.accent}
          {...props}
          style={[
            styles.input,
            password && styles.withButton,
            !!error && { borderColor: colors.negative },
            style,
          ]}
        />
        {password && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? 'Hide password' : 'Show password'}
            accessibilityState={{ selected: shown }}
            onPress={() => setShown((s) => !s)}
            style={styles.toggle}
          >
            <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
              {shown ? 'Hide' : 'Show'}
            </Text>
          </Pressable>
        )}
      </View>
      {!!error && (
        <Text variant="meta" color={colors.negativeInk} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    fontFamily: font.regular,
    fontSize: text.body,
    color: colors.ink,
  },
  withButton: { paddingRight: 72 },
  toggle: {
    position: 'absolute',
    right: 0,
    top: 2,
    height: TOUCH,
    minWidth: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
