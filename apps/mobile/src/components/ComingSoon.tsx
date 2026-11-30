import * as Linking from 'expo-linking';
import { ScrollView, StyleSheet } from 'react-native';
import { API_URL } from '../lib/config';
import { useTrip } from '../lib/trip';
import { colors, space } from '../theme/tokens';
import { EmptyBlock } from './States';
import { Text } from './Text';

/**
 * A section that hasn't come to the phone yet (see the mobile plan's milestones). It says so and
 * opens the same section on the web, so nothing is out of reach meanwhile.
 */
export function ComingSoon({ title, path, what }: { title: string; path: string; what: string }) {
  const { trip } = useTrip();
  return (
    <ScrollView contentContainerStyle={styles.pad}>
      <Text variant="headline" accessibilityRole="header">
        {title}
      </Text>
      <Text color={colors.inkSecondary}>{what}</Text>
      <EmptyBlock
        message={`${title} is coming to the app soon. Until then, it's on Nislope for the web.`}
        action={{
          label: `Open ${title} on the web`,
          onPress: () => void Linking.openURL(`${API_URL}/trips/${trip.id}/${path}`),
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ pad: { padding: space.m, paddingTop: space.l, gap: space.m } });
