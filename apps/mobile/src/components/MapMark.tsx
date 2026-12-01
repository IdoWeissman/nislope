import { StyleSheet, View } from 'react-native';
import type { MapStop } from '../lib/mapStops';
import { colors, font, radius, scale } from '../theme/tokens';
import { Text } from './Text';

/**
 * A map plate (rules §2 Itinerary · Map): state by form, not colour. Stops are solid sign-blue
 * numbers, the stay a sign-blue STAY plate, ideas without a day a dashed Meta Ink IDEA plate. The
 * list uses the same plate, so the list and the map read the same.
 */
export function MapMark({ stop, active = false }: { stop: MapStop; active?: boolean }) {
  const idea = stop.kind === 'idea';
  return (
    <View style={[styles.ring, active && styles.ringOn]}>
      <View style={[styles.plate, idea ? styles.idea : styles.solid]}>
        <Text
          variant="label"
          color={idea ? colors.inkMuted : colors.surface}
          style={{ fontFamily: font.extrabold, fontSize: scale.label }}
        >
          {stop.mark}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The selected pin gets a Plan-blue outline with a gap, like the web's outline-offset.
  ring: { padding: 4, borderRadius: radius.control },
  ringOn: { padding: 2, borderWidth: 2, borderColor: colors.accent },
  plate: {
    minWidth: 44,
    height: 28,
    paddingHorizontal: 6,
    borderRadius: radius.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solid: { backgroundColor: colors.sign },
  idea: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.inkMuted,
  },
});
