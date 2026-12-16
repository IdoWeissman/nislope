import { Stack } from 'expo-router';
import { UpdateDialog } from '../../src/components/UpdateDialog';
import { useKeepCaptureContext } from '../../src/lib/captureContext';
import { colors } from '../../src/theme/tokens';

export default function SignedInLayout() {
  useKeepCaptureContext();
  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
      <UpdateDialog />
    </>
  );
}
