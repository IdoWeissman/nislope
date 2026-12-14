import { StyleSheet, View } from 'react-native';
import { APP_VERSION, openStore, playStoreUrl } from '../lib/appUpdate';
import { colors, space } from '../theme/tokens';
import { AuthPage } from './AuthPage';
import { Button } from './Button';
import { Text } from './Text';

export function UpdateRequired({
  minimum,
  onRecheck,
  checking,
}: {
  minimum: string;
  onRecheck: () => void;
  checking: boolean;
}) {
  const onPlay = playStoreUrl() !== null;
  return (
    <AuthPage
      title="Update Nislope to continue"
      intro={
        <Text color={colors.inkSecondary}>
          This version ({APP_VERSION}) no longer works with Nislope. Get version {minimum} or later
          {onPlay ? ' from Google Play' : ' from your app store'}. Your trips are all still there.
        </Text>
      }
    >
      <View style={styles.actions} testID="update-required">
        {onPlay && <Button label="Update on Google Play" onPress={openStore} />}
        <Button variant="secondary" label="Check again" busy={checking} onPress={onRecheck} />
      </View>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  actions: { gap: space.s + 4 },
});
