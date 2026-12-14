import { useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  APP_VERSION,
  openStore,
  playStoreUrl,
  useAppUpdate,
  useDismissedUpdate,
} from '../lib/appUpdate';
import { scaledWidth } from '../lib/textScale';
import { TripsDocument } from '../lib/trips';
import { colors, lineHeight, space } from '../theme/tokens';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { Text } from './Text';

const SHOWN_CHANGES = 3;
const DOT = 6;

export function UpdateDialog() {
  const { state, latest, whatsNew } = useAppUpdate();
  const { hidden, dismiss } = useDismissedUpdate(latest);
  const trips = useQuery(TripsDocument, { fetchPolicy: 'cache-first' });
  const [closedForSession, setClosedForSession] = useState(false);
  const [storeFailed, setStoreFailed] = useState(false);
  const { fontScale } = useWindowDimensions();
  const tripsSettled = !trips.loading || trips.data !== undefined;
  if (
    state !== 'available' ||
    !latest ||
    hidden ||
    closedForSession ||
    !tripsSettled ||
    !playStoreUrl()
  ) {
    return null;
  }
  const update = async () => {
    const opened = await openStore();
    setStoreFailed(!opened);
    if (opened) setClosedForSession(true);
  };
  const more = whatsNew.length - SHOWN_CHANGES;
  return (
    <Sheet
      title="A new version of Nislope is available"
      onClose={dismiss}
      footer={
        <View style={styles.actions}>
          <Button
            variant="secondary"
            label="Not now"
            testID="dismiss-update"
            onPress={dismiss}
            style={styles.action}
          />
          <Button label="Update" onPress={() => void update()} style={styles.action} />
        </View>
      }
    >
      <View testID="update-dialog" style={styles.body}>
        <Text>Version {latest} is on Google Play.</Text>
        {whatsNew.length > 0 && (
          <View style={styles.news}>
            <Text variant="strong" accessibilityRole="header">
              What&apos;s new
            </Text>
            {whatsNew.slice(0, SHOWN_CHANGES).map((change) => (
              <View key={change} style={styles.change}>
                <View
                  style={[
                    styles.dot,
                    { marginTop: (scaledWidth(lineHeight.body, fontScale) - DOT) / 2 },
                  ]}
                />
                <Text color={colors.inkSecondary} style={styles.changeText}>
                  {change}
                </Text>
              </View>
            ))}
            {more > 0 && (
              <Text variant="meta" color={colors.inkMuted}>
                And {more} more.
              </Text>
            )}
          </View>
        )}
        <Text variant="meta" color={colors.inkMuted}>
          You have {APP_VERSION}.
        </Text>
        {storeFailed && (
          <Text
            variant="meta"
            color={colors.negativeInk}
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
          >
            Couldn&apos;t open Google Play. Open it yourself and search for Nislope.
          </Text>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.m },
  news: { gap: space.s },
  change: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.inkMuted },
  changeText: { flex: 1 },
  actions: { flexDirection: 'row', gap: space.s },
  action: { flex: 1 },
});
