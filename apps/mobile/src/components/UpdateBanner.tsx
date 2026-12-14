import { Pressable, StyleSheet, View } from 'react-native';
import {
  APP_VERSION,
  openStore,
  STORE_URL,
  useAppUpdate,
  useDismissedUpdate,
} from '../lib/appUpdate';
import { colors, radius, space, TOUCH } from '../theme/tokens';
import { Button } from './Button';
import { CloseIcon } from './Icons';
import { Text } from './Text';

/**
 * "A new version of Nislope is out" on Your trips (rules M1–M4 · App update), when the server
 * announces a newer release than this app. Closing it hides it until a newer one is announced.
 * Nothing shows while the answer is pending or failed.
 */
export function UpdateBanner() {
  const { state, latest } = useAppUpdate();
  const { dismissed, dismiss } = useDismissedUpdate(latest);
  if (state !== 'available' || !latest || dismissed) return null;
  return (
    <View style={styles.banner} testID="update-banner">
      <View style={styles.top}>
        <View style={styles.copy}>
          <Text variant="strong" color={colors.accentStrong} accessibilityRole="header">
            A new version of Nislope is out
          </Text>
          <Text variant="ui" color={colors.inkSecondary}>
            {STORE_URL
              ? `Version ${latest} is on Google Play. You have ${APP_VERSION}.`
              : `Version ${latest} is out. You have ${APP_VERSION}. Update it from your app store.`}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss the update"
          testID="dismiss-update"
          onPress={dismiss}
          style={styles.close}
        >
          <CloseIcon size={20} color={colors.accentStrong} />
        </Pressable>
      </View>
      {STORE_URL && (
        <Button
          variant="secondary"
          label="Update on Google Play"
          onPress={openStore}
          style={styles.update}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.accentTint,
    borderColor: colors.accentTintBorder,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.m,
    paddingTop: space.s,
    paddingRight: space.s,
    gap: space.s,
  },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s },
  copy: { flex: 1, gap: 2, paddingTop: space.s },
  close: { minHeight: TOUCH, minWidth: TOUCH, alignItems: 'center', justifyContent: 'center' },
  update: { alignSelf: 'flex-start', marginRight: space.s },
});
