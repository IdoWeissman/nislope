import { StyleSheet, View } from 'react-native';
import { colors, radius, space } from '../../theme/tokens';
import { Button } from '../Button';
import { Text } from '../Text';
import type { WalletCapture } from '../WalletCaptureSetting';

/**
 * The Mine tab's one-time offer (rules §2 · 05 · Mine tab, Android only): while the trip is on and
 * this phone doesn't capture Google Wallet payments, a strip at the top of Mine. **Turn on** opens
 * the same disclosure as Settings › Payments; **Not now** hides it on this phone for good.
 */
export function CaptureOffer({ capture }: { capture: WalletCapture }) {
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
  buttons: { flexDirection: 'row', gap: space.s },
});
