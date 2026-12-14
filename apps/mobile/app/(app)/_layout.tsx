import { Stack } from 'expo-router';
import { UpdateDialog } from '../../src/components/UpdateDialog';
import { colors } from '../../src/theme/tokens';

export default function SignedInLayout() {
  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
      <UpdateDialog />
    </>
  );
}
