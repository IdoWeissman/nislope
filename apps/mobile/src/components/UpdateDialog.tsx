import { View } from 'react-native';
import {
  APP_VERSION,
  openStore,
  playStoreUrl,
  useAppUpdate,
  useDismissedUpdate,
} from '../lib/appUpdate';
import { colors, space } from '../theme/tokens';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { Text } from './Text';

export function UpdateDialog() {
  const { state, latest } = useAppUpdate();
  const { hidden, dismiss } = useDismissedUpdate(latest);
  if (state !== 'available' || !latest || hidden || !playStoreUrl()) return null;
  return (
    <Sheet
      title="A new version of Nislope is available"
      onClose={dismiss}
      footer={
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button
            variant="secondary"
            label="Not now"
            testID="dismiss-update"
            onPress={dismiss}
            style={{ flex: 1 }}
          />
          <Button label="Update" onPress={openStore} style={{ flex: 1 }} />
        </View>
      }
    >
      <View testID="update-dialog">
        <Text color={colors.inkSecondary}>
          Version {latest} is on Google Play. You have {APP_VERSION}.
        </Text>
      </View>
    </Sheet>
  );
}
