import { Stack } from 'expo-router';
import { UpdateDialog } from '../../src/components/UpdateDialog';
import { useKeepCaptureContext } from '../../src/lib/captureContext';
import { useConfirmationResponses } from '../../src/lib/notifications';
import { colors } from '../../src/theme/tokens';

export default function SignedInLayout() {
  useKeepCaptureContext();
  // A captured payment's confirmation: its body opens the prefilled form, its buttons file it.
  useConfirmationResponses();
  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
      <UpdateDialog />
    </>
  );
}
