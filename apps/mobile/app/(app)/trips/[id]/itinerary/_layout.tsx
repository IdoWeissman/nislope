import { Stack } from 'expo-router';
import { colors } from '../../../../../src/theme/tokens';

/** A place opened from a link still has the day under it. */
export const unstable_settings = { anchor: 'index' };

/** Itinerary is a stack inside its tab: the day, and a place's details over it. */
export default function ItineraryLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
  );
}
