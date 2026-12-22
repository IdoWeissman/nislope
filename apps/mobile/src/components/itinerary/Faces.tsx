import { useWindowDimensions, View } from 'react-native';
import { faceSize } from '../../lib/textScale';
import { useTrip } from '../../lib/trip';
import { colors } from '../../theme/tokens';
import { Avatar } from '../Avatar';
import { Text } from '../Text';

/** Stacked member faces, "+N" past the first few. Decorative: the names are read next to it. */
export function Faces({
  people,
  size = 24,
  max = 3,
  ring = colors.surface,
}: {
  people: { id: string; name: string }[];
  size?: number;
  max?: number;
  /** The colour behind the stack. */
  ring?: string;
}) {
  const { trip } = useTrip();
  const side = faceSize(size, useWindowDimensions().fontScale);
  const indexOf = (id: string) =>
    Math.max(
      0,
      trip.members.findIndex((m) => m.user.id === id),
    );
  // "+1" would take the room of the next face
  const shown = people.slice(0, people.length === max + 1 ? max + 1 : max);
  const more = people.length - shown.length;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: 'row', paddingEnd: 8 }}
    >
      {shown.map((p) => (
        <Avatar key={p.id} name={p.name} index={indexOf(p.id)} size={size} ring={ring} />
      ))}
      {more > 0 && (
        <View
          style={{
            minWidth: side,
            height: side,
            borderRadius: 999,
            backgroundColor: colors.surfaceMuted,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text variant="label" color={colors.inkSecondary} style={{ letterSpacing: 0 }}>
            +{more}
          </Text>
        </View>
      )}
    </View>
  );
}
