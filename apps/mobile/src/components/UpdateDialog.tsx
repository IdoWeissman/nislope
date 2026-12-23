import { useQuery } from '@apollo/client/react';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  APP_VERSION,
  openStore,
  playStoreUrl,
  useAppUpdate,
  useDismissedUpdate,
} from '../lib/appUpdate';
import { checkPlay } from '../lib/playUpdates';
import { TripsDocument } from '../lib/trips';
import { colors, space } from '../theme/tokens';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { useMessages } from '../lib/language';

const SHOWN_CHANGES = 3;

export function UpdateDialog() {
  const u = useMessages().update;
  const { state, latest, updateId, whatsNew, settled } = useAppUpdate();
  const { hidden, dismiss } = useDismissedUpdate(updateId);
  useEffect(() => void checkPlay(), []);
  const trips = useQuery(TripsDocument, { fetchPolicy: 'cache-first' });
  const [closedForSession, setClosedForSession] = useState(false);
  const [storeFailed, setStoreFailed] = useState(false);
  const tripsSettled = !trips.loading || trips.data !== undefined;
  if (
    state !== 'available' ||
    hidden ||
    closedForSession ||
    !settled ||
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
      title={u.available}
      onClose={dismiss}
      footer={
        <View style={styles.actions}>
          <Button
            variant="secondary"
            label={u.notNow}
            testID="dismiss-update"
            onPress={dismiss}
            style={styles.action}
          />
          <Button label={u.update} onPress={() => void update()} style={styles.action} />
        </View>
      }
    >
      <View testID="update-dialog" style={styles.body}>
        <Text>{latest ? u.onPlay(latest) : u.readyOnPlay}</Text>
        {whatsNew.length > 0 && (
          <View style={styles.news}>
            <Text variant="strong" accessibilityRole="header">
              {u.whatsNew}
            </Text>
            {whatsNew.slice(0, SHOWN_CHANGES).map((change) => (
              <View key={change} style={styles.change}>
                <Text color={colors.inkMuted} importantForAccessibility="no">
                  •
                </Text>
                <Text color={colors.inkSecondary} style={styles.changeText}>
                  {change}
                </Text>
              </View>
            ))}
            {more > 0 && (
              <Text variant="meta" color={colors.inkMuted}>
                {u.andMore(more)}
              </Text>
            )}
          </View>
        )}
        <Text variant="meta" color={colors.inkMuted}>
          {u.youHave(APP_VERSION)}
        </Text>
        {storeFailed && (
          <Text
            variant="meta"
            color={colors.negativeInk}
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
          >
            {u.storeFailed}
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
  changeText: { flex: 1 },
  actions: { flexDirection: 'row', gap: space.s },
  action: { flex: 1 },
});
