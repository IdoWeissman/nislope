import { Stack } from 'expo-router';
import { colors } from '../../../../../src/theme/tokens';

/** Bookings is a stack inside its tab: the list, and a booking's detail over it. */
export default function BookingsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
  );
}
