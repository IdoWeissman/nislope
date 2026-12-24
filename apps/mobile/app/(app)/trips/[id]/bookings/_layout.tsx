import { Stack } from 'expo-router';
import { onGround } from '../../../../../src/components/Ground';
import { colors } from '../../../../../src/theme/tokens';

/** A booking opened from another tab (Outside the trip) still has the list under it. */
export const unstable_settings = { anchor: 'index' };

/** Bookings is a stack inside its tab: the list, and a booking's detail over it. */
export default function BookingsLayout() {
  return (
    <Stack
      screenLayout={onGround}
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
    />
  );
}
