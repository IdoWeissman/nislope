import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  APP_VERSION,
  openStore,
  playStoreUrl,
  useAppUpdate,
  useDismissedUpdate,
} from '../lib/appUpdate';
import { isLargeText } from '../lib/textScale';
import { colors, space, TOUCH } from '../theme/tokens';
import { Button } from './Button';
import { CloseIcon } from './Icons';
import { Text } from './Text';

export function UpdateBanner() {
  const { state, latest } = useAppUpdate();
  const { hidden, dismiss } = useDismissedUpdate(latest);
  const { fontScale } = useWindowDimensions();
  if (state !== 'available' || !latest || hidden || !playStoreUrl()) return null;
  const stacked = isLargeText(fontScale);
  const update = (
    <Button
      variant="onSign"
      label="Update"
      accessibilityLabel="Update on Google Play"
      onPress={openStore}
      style={[styles.update, stacked && styles.updateStacked]}
    />
  );
  return (
    <View style={styles.strip} testID="update-banner">
      <View style={styles.row}>
        <View style={styles.copy}>
          <Text variant="strong" color={colors.surface} accessibilityRole="header">
            Nislope {latest} is on Google Play
          </Text>
          <Text variant="meta" color={colors.signInkSoft}>
            You have {APP_VERSION}
          </Text>
        </View>
        {!stacked && update}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss the update"
          testID="dismiss-update"
          onPress={dismiss}
          style={styles.close}
        >
          <CloseIcon size={20} color={colors.signInkSoft} />
        </Pressable>
      </View>
      {stacked && update}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    backgroundColor: colors.sign,
    borderTopWidth: 1,
    borderTopColor: colors.signRaised,
    paddingLeft: space.m,
    paddingRight: space.xs,
    paddingVertical: space.s,
    gap: space.s,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  copy: { flex: 1, gap: 2 },
  update: { minHeight: TOUCH, paddingHorizontal: space.m },
  updateStacked: { alignSelf: 'flex-start', marginBottom: space.xs },
  close: { minHeight: TOUCH, minWidth: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
