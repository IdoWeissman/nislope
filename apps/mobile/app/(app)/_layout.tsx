import { Stack } from 'expo-router';
import { onGround } from '../../src/components/Ground';
import { UpdateDialog } from '../../src/components/UpdateDialog';
import { useKeepCaptureContext } from '../../src/lib/captureContext';
import { useConfirmationResponses } from '../../src/lib/notifications';
import { useTidyToReview } from '../../src/lib/toReviewReminders';
import { colors } from '../../src/theme/tokens';

export default function SignedInLayout() {
  useKeepCaptureContext();
  // A captured payment's confirmation: its body opens the prefilled form, its buttons file it.
  useConfirmationResponses();
  // To review after the trip: one reminder when it ends, deleted 7 days later.
  useTidyToReview();
  return (
    <>
      <Stack
        screenLayout={onGround}
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
      />
      <UpdateDialog />
    </>
  );
}
