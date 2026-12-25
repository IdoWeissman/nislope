import { Stack } from 'expo-router';
import { onGround } from '../../../../../src/components/Ground';
import { colors } from '../../../../../src/theme/tokens';

/** Expenses is a stack inside its tab: the list, and Add expense over it. */
export default function ExpensesLayout() {
  return (
    <Stack
      screenLayout={onGround}
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
    />
  );
}
