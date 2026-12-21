import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, space, TOUCH } from '../../theme/tokens';
import { Button } from '../Button';
import { CloseIcon } from '../Icons';
import { Text } from '../Text';
import type { WalletCapture } from '../WalletCaptureSetting';

/**
 * Expenses' one-time offer (rules §2 · 05 · Expenses · Google Wallet offer, Android only): while the
 * trip is on and this phone doesn't capture Google Wallet payments. On Mine, a card at the top;
 * on Group, a short strip under Your balance (the balance stays what Group leads with), whose ×
 * is Not now. **Turn on** opens the same disclosure as Settings › Payments; **Not now** hides it on
 * this phone for good, on both tabs.
 */
export function CaptureOffer({
  capture,
  tab = 'mine',
}: {
  capture: WalletCapture;
  /** The tab it sits on: on Group it's the short strip pointing to To review on Mine. */
  tab?: 'group' | 'mine';
}) {
  if (tab === 'group')
    return (
      <View style={[styles.offer, styles.strip]} testID="capture-offer">
        <View style={styles.stripBody}>
          <View style={{ gap: 2 }}>
            <Text variant="strong">Add Google Wallet payments automatically</Text>
            <Text variant="meta" color={colors.inkSecondary}>
              They wait in To review on Mine. Only you see them.
            </Text>
          </View>
          <Button
            variant="secondary"
            label="Turn on"
            testID="capture-offer-turn-on"
            onPress={capture.disclose}
            style={styles.turnOn}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Not now"
          testID="capture-offer-not-now"
          onPress={() => void capture.dismissOffer()}
          hitSlop={4}
          style={({ pressed }) => [styles.close, pressed && { opacity: 0.7 }]}
        >
          <CloseIcon size={20} color={colors.inkSecondary} />
        </Pressable>
      </View>
    );
  return (
    <View style={styles.offer} testID="capture-offer">
      <View style={{ gap: 2 }}>
        <Text variant="strong">Add Google Wallet payments here automatically</Text>
        <Text variant="meta" color={colors.inkSecondary}>
          Each payment you make with Google Wallet during this trip waits here for one tap. Only you
          see them.
        </Text>
      </View>
      <View style={styles.buttons}>
        <Button
          variant="secondary"
          label="Not now"
          testID="capture-offer-not-now"
          onPress={() => void capture.dismissOffer()}
          style={{ flex: 1 }}
        />
        <Button
          label="Turn on"
          testID="capture-offer-turn-on"
          onPress={capture.disclose}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  offer: {
    gap: space.m - 4,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.accentTintBorder,
    backgroundColor: colors.accentTint,
  },
  // The text full width with Turn on under it, and the × in the top-right corner.
  strip: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs, paddingRight: space.xs },
  stripBody: { flex: 1, gap: space.s },
  turnOn: { alignSelf: 'flex-start' },
  buttons: { flexDirection: 'row', gap: space.s },
  close: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
