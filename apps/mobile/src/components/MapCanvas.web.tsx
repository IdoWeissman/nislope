import { StyleSheet, View } from 'react-native';
import { colors, radius, space } from '../theme/tokens';
import type { MapCanvasProps } from './MapCanvas';
import { Text } from './Text';

/**
 * The web preview of the app has no native map (react-native-maps is Android/iOS only). It says so
 * in the map's place; the list under it still has every place. The real web app has its own map.
 */
export function MapCanvas({ height }: MapCanvasProps) {
  return (
    <View style={[styles.box, { height: Math.min(height, 160) }]}>
      <Text color={colors.inkSecondary} style={{ textAlign: 'center' }}>
        The map shows in the phone app. The list below has every place.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.l,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderInput,
  },
});
