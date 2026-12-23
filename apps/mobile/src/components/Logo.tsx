import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors, font, radius } from '../theme/tokens';
import { useMessages } from '../lib/language';
import { Text } from './Text';

/** The wordmark: the pin on its yellow plate, the app's name in white on the sign (or sign blue). */
export function Logo({ onSign = true, compact = false }: { onSign?: boolean; compact?: boolean }) {
  const t = useMessages();
  return (
    <View
      accessible
      accessibilityLabel={t.common.appName}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: radius.control,
          backgroundColor: colors.signal,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"
            stroke={colors.sign}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx={12} cy={9.5} r={2.5} stroke={colors.sign} strokeWidth={2.4} />
        </Svg>
      </View>
      {!compact && (
        <Text
          variant="title"
          color={onSign ? colors.surface : colors.sign}
          style={{ fontFamily: font.extrabold, fontSize: 20, letterSpacing: -0.2 }}
        >
          {t.common.appName}
        </Text>
      )}
    </View>
  );
}
