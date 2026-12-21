import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, space, TOUCH } from '../../theme/tokens';
import { Button } from '../Button';
import { CloseIcon } from '../Icons';
import { Text } from '../Text';
import type { WalletCapture } from '../WalletCaptureSetting';

/**
 * Expenses' offer (rules §2 · 05 · Expenses · Google Wallet offer, Android only): while the trip
 * is on and this phone doesn't capture Google Wallet payments, the same short strip on both tabs
 * (under Your balance on Group, at the top of Mine) with an outline action and a × that is
 * Not now. **Turn on** opens the same disclosure as Settings › Payments. When this phone already
 * chose capture but Android's notification access was removed, it says so instead and
 * **Allow access** opens Android's access page directly. Not now hides it on this phone for good.
 */
export function CaptureOffer({
  capture,
  tab = 'mine',
}: {
  capture: WalletCapture;
  /** The tab it sits on: on Group it points to To review on Mine. */
  tab?: 'group' | 'mine';
}) {
  const accessOff = capture.state.status === 'ready' && capture.state.wanted;
  const copy = accessOff
    ? {
        title: "Google Wallet payments aren't being added",
        meta: 'Notification access is off for Nislope.',
        action: 'Allow access',
        onPress: () => void capture.allowAccess(),
      }
    : {
        title:
          tab === 'group'
            ? 'Add Google Wallet payments automatically'
            : 'Add Google Wallet payments here automatically',
        meta:
          tab === 'group'
            ? 'They wait in To review on Mine. Only you see them.'
            : 'Each one waits here for one tap. Only you see them.',
        action: 'Turn on',
        onPress: capture.disclose,
      };
  return (
    <View style={styles.offer} testID="capture-offer">
      <View style={styles.body}>
        <View style={{ gap: 2 }}>
          <Text variant="strong">{copy.title}</Text>
          <Text variant="meta" color={colors.inkSecondary}>
            {copy.meta}
          </Text>
        </View>
        <Button
          variant="secondary"
          label={copy.action}
          testID="capture-offer-turn-on"
          onPress={copy.onPress}
          style={styles.action}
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
}

const styles = StyleSheet.create({
  // The text full width with the action under it, and the × in the top-right corner.
  offer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.xs,
    padding: space.m,
    paddingRight: space.xs,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.accentTintBorder,
    backgroundColor: colors.accentTint,
  },
  body: { flex: 1, gap: space.s },
  action: { alignSelf: 'flex-start' },
  close: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
