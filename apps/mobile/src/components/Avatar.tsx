import { View } from 'react-native';
import { memberPalette } from '../theme/tokens';
import { Text } from './Text';

/** A member's initial in their palette colour (by join order, same as the web). */
export function Avatar({
  name,
  index,
  size = 32,
  ring,
}: {
  name: string;
  index: number;
  size?: number;
  /** The colour behind a stack, for the 2px ring. */
  ring?: string;
}) {
  const tone = memberPalette[index % memberPalette.length]!;
  return (
    <View
      accessibilityLabel={name}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: tone.bg,
        alignItems: 'center',
        justifyContent: 'center',
        ...(ring ? { borderWidth: 2, borderColor: ring, marginRight: -8 } : null),
      }}
    >
      <Text variant="label" color={tone.ink} style={{ letterSpacing: 0 }}>
        {name.charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}
