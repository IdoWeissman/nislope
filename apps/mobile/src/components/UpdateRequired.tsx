import { StyleSheet, View } from 'react-native';
import { APP_VERSION, openStore, playStoreUrl } from '../lib/appUpdate';
import { colors, space } from '../theme/tokens';
import { AuthPage } from './AuthPage';
import { Button } from './Button';
import { Text } from './Text';
import { useMessages } from '../lib/language';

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
  const u = useMessages().update;
  return (
    <AuthPage
      title={u.requiredTitle}
      intro={
        <Text color={colors.inkSecondary}>{u.requiredBody(APP_VERSION, minimum, onPlay)}</Text>
      }
    >
      <View style={styles.actions} testID="update-required">
        {onPlay && <Button label={u.updateOnPlay} onPress={openStore} />}
        <Button variant="secondary" label={u.checkAgain} busy={checking} onPress={onRecheck} />
      </View>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  actions: { gap: space.s + 4 },
});
