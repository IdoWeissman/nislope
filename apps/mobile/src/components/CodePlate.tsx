import { StyleSheet, View } from 'react-native';
import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { colors, radius, scale, space, text, TOUCH } from '../theme/tokens';
import { Text } from './Text';

/**
 * A confirmation code as people show it at a counter (rules §2 · 08): monospaced, `sign` on `bg`,
 * and selectable, so a long press copies it. Screen readers spell it out letter by letter.
 */
export function CodePlate({
  code,
  muted = false,
  large = false,
}: {
  code: string;
  muted?: boolean;
  large?: boolean;
}) {
  return (
    <View
      style={styles.plate}
      accessible
      accessibilityLabel={messagesFor().common.confirmationCode(code.split('').join(' '))}
    >
      <Text
        selectable
        style={[
          styles.code,
          large && (code.length > 10 ? styles.long : styles.large),
          { color: muted ? colors.inkMuted : colors.sign },
        ]}
      >
        {code}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  plate: {
    alignSelf: 'flex-start',
    minHeight: TOUCH,
    justifyContent: 'center',
    paddingHorizontal: space.m - 4,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  // 15px with 0.1em tracking on the list; the detail's plate is the big one.
  code: { fontFamily: 'monospace', fontSize: text.body, fontWeight: '800', letterSpacing: 1.5 },
  large: { fontSize: text.timetable, letterSpacing: 2.2 },
  long: { fontSize: scale.title, letterSpacing: 0.7 },
});
