import { Image, View } from 'react-native';
import icon from '../../assets/logo.png';
import { colors, font, radius } from '../theme/tokens';
import { useMessages } from '../lib/language';
import { Text } from './Text';

/**
 * The wordmark: the app icon (the folder, cropped closer so it reads at 32px) and the app's name,
 * white on the sign or sign teal.
 */
export function Logo({ onSign = true, compact = false }: { onSign?: boolean; compact?: boolean }) {
  const t = useMessages();
  return (
    <View
      accessible
      accessibilityLabel={t.common.appName}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
    >
      <Image source={icon} style={{ width: 32, height: 32, borderRadius: radius.control }} />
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
